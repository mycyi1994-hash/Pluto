"""Run after npm run build. Exercise the wallet build with no network or signer."""
from base64 import b64encode
import json
import os
from pathlib import Path
import re
import shutil
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


DIST = Path(__file__).resolve().parents[1] / 'dist'
ORIGIN = 'http://127.0.0.1:8765/'
OWNER = 'g1qy304ydj5slaur2rd282dlzx32kdhkwxykwp7v'
OTHER = 'g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8'
FUNNEL = f'gno.land/r/{OTHER}/funnel/v11'
SPENDER = 'g1wmtukq7qfc2pkcwx6n9pny9slevn7pxq0dcvgz'
GNFT = 'gno.land/r/gnoswap/gnft'
WUG = 'gno.land/r/gnoland/wugnot.wugnot'
POOL = WUG + ':gno.land/r/gnoswap/gns.GNS:3000'
TICK = 14076

# DoContract stops at the extension boundary. No key, signature, hash or broadcast.
MOCK_ADENA = """
window.submissions = []
Object.defineProperty(window, "adena", {value: Object.freeze({
    AddEstablish: async name => ({status: name === "Funnel" ? "success" : "error"}),
    GetAccount: async () => ({status: "success", data: {address: %s}}),
    GetNetwork: async () => ({status: "success", data: {chainId: "gnoland-1"}}),
    DoContract: async tx => {
        window.submissions.push(structuredClone(tx))
        return {status: "error", message: "Mock wallet stopped before signing."}
    }
})})
""" % json.dumps(OWNER)


def simulation():
    # ResponseDeliverTx with a nested ResponseBase.Data and zigzag GasUsed.
    output = b'(99517 int64) (0 int64)'
    body = bytes([18, len(output)]) + output
    gas = 2 * 360_000_000
    encoded = bytearray([10, len(body)]) + body + bytes([24])
    while gas >= 128:
        encoded.append(128 | (gas & 127))
        gas >>= 7
    encoded.append(gas)
    return {'Value': b64encode(encoded).decode()}


class Fixture:
    def __init__(self, count):
        self.ids = [str(8100 + n) for n in range(count)]
        self.approved = []
        self.reads = []
        self.simulations = []
        self.change = ''

    def query(self, q):
        self.reads.append(q)
        if q == FUNNEL + '.StrategyCount()':
            return [1]
        if q == FUNNEL + '.GetStrategy(1)':
            ids = self.ids if self.change != 'membership' else self.ids[:-1] + ['9999']
            weights = '1,4,1' if len(ids) == 3 else '1,2,3,4,5,4,3,2,1'
            return [1, OWNER, 2350665, POOL, WUG, 100000, 1000, weights, TICK,
                    13020, 15060, ','.join(ids)]
        if q.endswith(f'.PositionsOf("{OWNER}")'):
            return self.ids if q.startswith(FUNNEL + '.') else []
        if q == FUNNEL + '.Address()':
            return [SPENDER]
        if '.BalanceOf(' in q:
            return [10000000]
        if '.Allowance(' in q:
            return [0]
        match = re.fullmatch(re.escape(FUNNEL) + r'\.MakeCompoundPlan\((\d+)\)', q)
        if match:
            nft = match[1]
            if nft == '9999' and self.change == 'membership':
                i = len(self.ids) - 1
            else:
                i = self.ids.index(nft)
            owner = OTHER if self.change == 'owner' and nft == self.ids[-1] else OWNER
            liquidity = 100001 if self.change == 'liquidity' and i == 0 else 100000
            # 34 steps across the same original band, rounded at each boundary.
            def edge(j):
                return 13020 + 60 * round(34 * j / len(self.ids))
            return [nft, owner, str(nft in self.approved).lower(), POOL, 0, 0, 0,
                    edge(i), edge(i + 1), 0, TICK + int(self.change=='price'), '160155466601189517730967562219', liquidity, 0]
        if '.GetUnclaimedFee(' in q:
            return [20, 10]
        if '.GetPositionTokenBalances(' in q:
            return [1234, 9876]
        # Studio chart reads are intentionally unavailable in this portfolio test.
        return None

    def route(self, route):
        request = route.request
        if request.url.startswith(ORIGIN):
            path = (DIST / (urlsplit(request.url).path.lstrip('/') or 'index.html')).resolve()
            if path.is_relative_to(DIST) and path.is_file():
                return route.fulfill(path=str(path))
        url = urlsplit(request.url)
        if url.netloc != 'rpc.gno.land' or url.path != '/abci_query' or request.method != 'GET':
            return route.abort()
        args = parse_qs(url.query)
        path = json.loads(args['path'][0])
        data = bytes.fromhex(args['data'][0][2:])
        if path == '.app/simulate':
            self.simulations.append(data)
            response = simulation() if self.change != 'simulation' else {
                'ResponseBase': {'Error': 'rejected', 'Log': 'Mock simulation rejected.'}}
        else:
            if path == 'bank/balances/' + OWNER:
                raw = '400ugnot' if self.change=='balance' else '49080800ugnot'
            else:
                fields = self.query(data.decode())
                if fields is None:
                    return route.fulfill(status=503)
                raw = ''.join(f'("{v}" string)' for v in fields) or '(nil []uint64)'
            response = {'ResponseBase': {'Data': b64encode(raw.encode()).decode()}}
        route.fulfill(json={'result': {'response': response}})


def connect(page, fixture):
    page.add_init_script(MOCK_ADENA)
    # No request is forwarded, including document, assets, RPC and third parties.
    page.context.route('**/*', fixture.route)
    page.goto(ORIGIN)
    expect(page.locator('.wallet')).to_have_text(re.compile('^Connect Wallet$', re.I))
    page.locator('.wallet').click()
    page.get_by_role('button', name='Connect Adena', exact=True).click()
    expect(page.locator('.wallet')).to_contain_text('Connected')
    page.get_by_role('navigation', name='Main').get_by_role('button', name='Positions').click()
    card = page.locator('article.strategy-card')
    expect(card).to_have_count(1)
    expect(card).to_be_visible()
    expect(card.locator('.sc-status')).to_have_attribute('data-state', 'active')
    expect(page.locator('section.position, .closed-nft, .strategy-result, .position-pending')).to_have_count(0)
    details = card.locator('details.sc-details')
    expect(details).to_have_js_property('open', False)
    summary = page.locator('main').inner_text()
    assert all('#' + nft not in summary for nft in fixture.ids), summary
    details.locator('summary').first.click()
    rows = details.locator('.sc-nfts li')
    expect(rows).to_have_count(len(fixture.ids))
    for row, nft in zip(rows.all(), fixture.ids):
        expect(row).to_be_visible()
        expect(row).to_contain_text('#' + nft)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    details.locator('summary').first.click()
    expect(details).to_have_js_property('open', False)
    expect(card.get_by_role('button', name='Withdraw all')).to_be_enabled()
    return card


def check_review(page, fixture):
    dialog = page.get_by_role('dialog', name='Withdraw strategy')
    expect(dialog).to_be_visible()
    expect(dialog.locator('.review-flow')).to_contain_text('1 strategy')
    expect(dialog.locator('.review-recipient code')).to_have_text(OWNER)
    submit = dialog.get_by_role('button', name='Review in Adena')
    consent = dialog.get_by_role('checkbox')
    expect(submit).to_be_disabled()
    if fixture.change == 'simulation':
        expect(dialog.get_by_role('alert')).to_contain_text('Mock simulation rejected.')
        assert len(fixture.simulations) == 1
        consent.check()
        expect(submit).to_be_disabled()
        assert page.evaluate('window.submissions') == []
        return

    expect(dialog.locator('.review-state')).to_contain_text('Simulation passed')
    expect(dialog.locator('.review-flow')).to_contain_text('0.099517')
    expect(submit).to_be_disabled()
    calls = dialog.locator('.review-folds > details').last
    calls.locator('summary').click()
    messages = calls.locator('.call')
    ids = ','.join(fixture.ids)
    pending = [nft for nft in fixture.ids if nft not in fixture.approved]
    expect(messages).to_have_count(len(pending) + 1)
    for i, nft in enumerate(pending):
        call = messages.nth(i)
        expect(call.locator('b')).to_have_text(f'{i+1}. Approve')
        expect(call.locator('p')).to_have_text(GNFT)
        expect(call.locator('code')).to_have_text(f'{SPENDER} · {nft}')
    expect(messages.last.locator('b')).to_have_text(f'{len(pending)+1}. ZapOutMany')
    expect(messages.last.locator('p')).to_have_text(FUNNEL)
    args = messages.last.locator('code').inner_text().split(' · ')
    assert args[:-1] == [ids, WUG, str(TICK), '100'], args
    now = page.evaluate('Math.floor(Date.now()/1000)')
    assert now < int(args[-1]) <= now + 120
    assert len(fixture.simulations) == 1
    payload = fixture.simulations[0]
    assert payload.count(b'ZapOutMany') == 1 and ids.encode() in payload
    assert payload.count(b'Approve') == len(pending)
    assert page.evaluate('window.submissions') == []
    consent.check()
    expect(submit).to_be_enabled()
    late = fixture.change.startswith('after-')
    if late:
        fixture.change = fixture.change[6:]
        if fixture.change == 'approval':
            fixture.approved = [fixture.ids[0]]
    submit.click()
    if late:
        expect(dialog.get_by_role('alert')).to_contain_text(
            'Mock simulation rejected' if fixture.change=='simulation' else 'changed')
        expect(submit).to_be_disabled()
        assert not page.evaluate('window.submissions')
        return
    assert len(fixture.simulations) <= 2
    expect(dialog.get_by_role('alert')).to_contain_text('Mock wallet stopped before signing.')
    assert len(fixture.simulations) == 2 and fixture.simulations[0] == fixture.simulations[1]
    tx, = page.evaluate('window.submissions')
    assert tx['memo'] == 'Funnel • Mainnet'
    expected = [(GNFT, 'Approve', [SPENDER, nft]) for nft in pending] + [(FUNNEL, 'ZapOutMany', args)]
    assert tx['messages'] == [
        {'type': '/vm.m_call', 'value': {'caller': OWNER, 'send': '', 'pkg_path': path,
                                        'func': fn, 'args': values}}
        for path, fn, values in expected
    ]


def exercise(browser, count, change):
    fixture = Fixture(count)
    page = browser.new_page(service_workers='block', reduced_motion='reduce',
                            viewport={'width': 390 if count == 9 else 1280, 'height': 900})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)
    try:
        card = connect(page, fixture)
        assert FUNNEL + '.StrategyCount()' in fixture.reads
        assert FUNNEL + '.GetStrategy(1)' in fixture.reads
        fixture.reads.clear()
        fixture.change = change
        if count == 9:
            # The fresh check should skip an approval added after the card loaded.
            fixture.approved = [fixture.ids[1]]
        card.get_by_role('button', name='Withdraw all').click()
        if change in ('owner', 'membership', 'liquidity'):
            expect(card.get_by_role('alert')).to_contain_text('strategy or pool price changed')
            expect(page.locator('dialog[open]')).to_have_count(0)
            assert not fixture.simulations and page.evaluate('window.submissions') == []
        else:
            check_review(page, fixture)
        fresh = fixture.ids if change != 'membership' else fixture.ids[:-1] + ['9999']
        assert all(f'{FUNNEL}.MakeCompoundPlan({nft})' in fixture.reads for nft in fresh)
        assert FUNNEL + '.GetStrategy(1)' in fixture.reads
        assert FUNNEL + f'.PositionsOf("{OWNER}")' in fixture.reads
        assert not errors, errors
        print('OK', count, 'NFTs', change or 'group review and mock wallet handoff')
    finally:
        page.close()


if __name__ == '__main__':
    with sync_playwright() as app:
        browser = app.chromium.launch(executable_path=None if os.getenv('GITHUB_ACTIONS') else shutil.which('chromium'))
        try:
            for count, change in ((3, ''), (9, ''), (3, 'owner'), (3, 'membership'),
                                  (3, 'liquidity'), (3, 'simulation'), (3, 'after-owner'),
                                  (3, 'after-approval'), (3, 'after-price'), (3, 'after-balance'),
                                  (3, 'after-liquidity'), (3, 'after-membership'), (3, 'after-simulation')):
                exercise(browser, count, change)
        finally:
            browser.close()
