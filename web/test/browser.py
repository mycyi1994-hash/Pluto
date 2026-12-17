"""Run after npm run build (or build:demo with --demo), with Playwright and Chromium."""
from argparse import ArgumentParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import os
import re
import shutil

from playwright.sync_api import expect, sync_playwright


def check_view(p, stage, demo):
    p.evaluate('document.fonts.ready.then(() => true)')
    width = p.viewport_size['width']
    if os.getenv('FUNNEL_CAPTURES') and stage in ('proof', 'compare', 'simulator', 'pool graph', 'portfolio', 'manage'):
        target = '.analysis' if stage in ('simulator', 'compare') else 'main'
        p.locator(target).screenshot(path=str(Path(os.environ['FUNNEL_CAPTURES']) / f'{stage}-{width}.png'))
    actual = p.evaluate('document.documentElement.scrollWidth')
    assert actual == width, f'{stage}: page width {actual}px at {width}px'
    for dialog in p.locator('dialog[open]').all():
        assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth'), f'{stage}: dialog overflow at {width}px'
    if demo:
        assert p.evaluate('window.adenaReads') == 0, f'{stage}: demo accessed Adena'
        blocked = re.compile(r'^(Connect\b|Review in Adena|Review transaction|Sign\b)', re.I)
        expect(p.get_by_role('button', name=blocked)).to_have_count(0)


def watch_only(p, demo):
    expect(p.get_by_label('Network', exact=True)).to_have_value('Onyx')
    mode = 'Read only' if demo else 'Viewing'
    expect(p.locator('.balance .link')).to_contain_text(mode + ' · g1rpcq…8wx8')


def weights(p):
    return p.locator('.column').evaluate_all("els => els.map(el => el.getAttribute('aria-valuenow'))")


def strategy(p, url, demo):
    # Copy the actual drag result, then restore it from local storage after a fresh start.
    p.get_by_label('Deposit asset').select_option('1')
    drawn = weights(p)
    assert len(drawn) == 5
    p.locator('.strategy-open').click()
    dialog = p.locator('.strategy-modal')
    dialog.get_by_text('Save', exact=True).click()
    dialog.get_by_text('Saved in this browser.', exact=True).wait_for()
    dialog.get_by_text('Copy link', exact=True).click()
    dialog.get_by_text('Strategy link copied.', exact=True).wait_for()
    link = p.evaluate('window.copiedLink')
    assert link == url + '#strategy=1.1000.' + '-'.join(drawn), link
    check_view(p, 'save and share', demo)
    p.reload()
    p.locator('#amount').fill('3.25')
    assert weights(p) != drawn
    p.locator('.strategy-open').click()
    dialog.get_by_text('Load', exact=True).click()
    expect(dialog).to_have_count(0)
    assert weights(p) == drawn
    expect(p.get_by_label('Deposit asset')).to_have_value('1')
    expect(p.locator('#amount')).to_have_value('3.25')
    p.locator('.strategy-open').click()
    dialog.get_by_label('Delete saved strategy 1').click()
    expect(dialog.locator('.strategy-entry')).to_have_count(0)
    p.keyboard.press('Escape')
    check_view(p, 'restore', demo)
    return link, drawn


def shared_links(p, url, link, drawn, demo):
    # A navigation changing only the fragment would reuse the current document.
    for target, valid in [(link, True), (url + '#strategy=1.1000.101-1-1&network=Mainnet', False)]:
        p.goto('about:blank')
        p.goto(target)
        p.locator('.column').first.wait_for()
        if valid:
            watch_only(p, demo)
            assert weights(p) == drawn
            expect(p.get_by_label('Deposit asset')).to_have_value('1')
            expect(p.locator('#amount')).to_have_value('2')
            p.get_by_label('Network', exact=True).select_option('Mainnet')
            assert weights(p) == drawn
            expect(p.get_by_label('Deposit asset')).to_have_value('1')
            p.get_by_label('Network', exact=True).select_option('Onyx')
            assert weights(p) == drawn
        else:
            assert len(weights(p)) == 9
            expect(p.get_by_label('Deposit asset')).to_have_value('0')
            if demo:
                watch_only(p, demo)
            else:
                expect(p.get_by_label('Network', exact=True)).to_have_value('Mainnet')
                expect(p.locator('.balance')).to_have_count(0)
        check_view(p, 'shared link' if valid else 'malformed link', demo)


def proof(p, demo):
    p.get_by_text('Proof', exact=True).click()
    history = p.locator('.proofHistory')
    expect(history.locator('[data-check="Recorded"]')).to_have_count(6)
    links = history.locator('a[aria-label^="Raw mainnet receipt"]').evaluate_all('els => els.map(el => el.href)')
    assert len(set(links)) == 6 and all(re.fullmatch(r'https://rpc\.gno\.land/tx\?hash=0x[\da-fA-F]{64}', href) for href in links)
    p.get_by_text('+0.000006', exact=True).wait_for()
    p.get_by_text('+0.000010', exact=True).wait_for()
    expect(history.locator('.journey')).to_have_count(2)
    expect(history.locator('.journey').first.locator('li')).to_have_count(2)
    expect(history.locator('.journey').last.locator('li')).to_have_count(4)
    check_view(p, 'proof', demo)
    p.get_by_text('Verify receipts', exact=True).click()
    expect(history.locator('[data-check="Unavailable"]')).to_have_count(6)
    expect(history.get_by_role('status')).to_contain_text('0 of 6 matched')
    check_view(p, 'proof offline', demo)


def exercise(p, url, demo):
    p.goto(url + '?private=discard')
    p.locator('main > .warning').first.wait_for()
    if demo:
        watch_only(p, demo)
        expect(p.locator('.wallet')).to_have_text('View address')
    check_view(p, 'studio', demo)
    if p.viewport_size['width'] <= 390:
        jump = p.locator('.ticket-jump')
        expect(jump).to_be_visible()
        jump.click()
        expect(p.locator('.ticket')).to_be_focused()
        expect(p.locator('.ticket')).to_be_in_viewport()
        expect(jump).not_to_be_in_viewport()
        p.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    p.locator('#amount').fill('')
    expect(p.get_by_role('button', name='Enter an amount')).to_be_disabled()
    p.locator('#amount').fill('2')
    p.get_by_text('Custom', exact=True).click()
    p.get_by_text('to adjust its weight', exact=False).wait_for()
    p.get_by_text('Bid-Ask', exact=True).click()
    p.get_by_text('Mirror', exact=True).click()
    p.locator('.column').first.press('ArrowDown')
    assert weights(p)[0] == weights(p)[-1] == '91'
    p.get_by_label('Block count').select_option('5')
    expect(p.locator('tbody tr')).to_have_count(5)
    r = p.locator('.plot').bounding_box()
    p.mouse.move(r['x'] + 5, r['y'] + 35)
    p.mouse.down()
    p.mouse.move(r['x'] + r['width'] - 3, r['y'] + 60, steps=6)
    p.mouse.up()
    p.locator('#amount').fill('1.012345')
    link, drawn = strategy(p, url, demo)
    p.get_by_text('Simulator', exact=True).click()
    p.get_by_label('Scenario price change').fill('18')
    p.get_by_text('Impermanent loss', exact=True).wait_for()
    check_view(p, 'simulator', demo)
    p.get_by_text('Compare', exact=True).click()
    expect(p.get_by_text('Compare', exact=True)).to_have_attribute('aria-pressed', 'true')
    rows = p.locator('.allocation-compare tbody tr')
    expect(rows).to_have_count(5)
    expect(rows.first).to_contain_text('Your allocation')
    slider = p.locator('#compare-move')
    expect(slider).to_have_value('18')
    before = rows.first.text_content()
    slider.fill('-10')
    expect(rows.first).not_to_have_text(before)
    check_view(p, 'compare', demo)
    p.get_by_role('button', name='Loss vs hold', exact=True).click()
    expect(p.locator('.compare-heading')).to_contain_text('Loss vs hold')
    p.get_by_role('button', name='In range', exact=True).click()
    expect(p.locator('th').filter(has_text='In range vs yours')).to_have_count(1)
    p.locator('.move-presets').get_by_text('Spot', exact=True).click()
    expect(slider).to_have_value('0')
    p.get_by_role('button', name='Single range', exact=True).click()
    p.get_by_text('±2%', exact=True).click()
    expect(rows).to_have_count(1)
    p.get_by_text('Full', exact=True).click()
    expect(rows).to_have_count(1)
    check_view(p, 'single range', demo)
    p.get_by_text('Blocks', exact=True).click()
    p.get_by_text('Zap Out', exact=True).click()
    p.locator('#id').fill('51')
    p.get_by_text('Review position', exact=True).click()
    p.get_by_text('Track a position', exact=True).wait_for()
    check_view(p, 'positions', demo)
    p.get_by_text('Pools', exact=True).click()
    assert ':pools' in p.locator('main a').get_attribute('href')
    check_view(p, 'pools', demo)
    expect(p.get_by_text('Pool data unavailable', exact=True)).to_be_visible()
    proof(p, demo)
    p.get_by_role('navigation',name='Main').get_by_text('Earn',exact=True).click()
    expect(p.locator('#amount')).to_have_count(0)
    p.get_by_text('Zap In', exact=True).click()
    expect(p.locator('#amount')).to_have_value('3.25')
    p.locator('.wallet').click()
    p.get_by_label('Public address').wait_for()
    if demo:
        expect(p.get_by_text('Connect Adena', exact=True)).to_have_count(0)
    else:
        p.get_by_text('Connect Adena', exact=True).click()
        p.get_by_text('Adena was not detected', exact=False).wait_for()
    check_view(p, 'wallet', demo)
    p.keyboard.press('Escape')
    shared_links(p, url, link, drawn, demo)


def portfolio(p, demo):
    # Read-only fixtures let this suite cover populated states without RPC access.
    plan = json.loads((Path(__file__).resolve().parents[1] / 'src/reference.json').read_text())['Onyx']['plan']
    p.evaluate("""plan => {
        const pool = plan.match(/"([^"]+)"/)[1]
        const owner = 'g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8'
        const encode = data => ({result:{response:{ResponseBase:{Data:btoa(data)}}}})
        window.batches = 0
        window.fetch = async (url, init) => {
            if (init.method === 'POST') {
                window.batches++
                return Response.json(JSON.parse(init.body).map(({id,params})=>{
                    const name = atob(params.data)
                    const fields = name.includes('GetInitializedTicks')?'(13260 int32)(13980 int32)':
                        name.includes('GetLiquidity')?'(30000 int64)':name.includes('13260')?'(9000 int64)':'(-1000 int64)'
                    return {id,...encode(fields)}
                }))
            }
            const query = decodeURIComponent(new URL(url).searchParams.get('data').slice(2).replace(/../g,'%$&'))
            if (query.includes('MakePlan'))return Response.json(encode(plan))
            const fields = query.includes('MakeCompoundPlan') ?
              [51,owner,'true',pool,0,0,0,12540,14580,0,13596,'156353024338054913565480534600',100,0]:
              query.includes('GetUnclaimedFee')?[1242,0]:
              query.includes('GetPositionTokenBalances')?[6208194,22130046]:
              query.includes('GetBalances')?[1680853828,3576157715]:null
            if(!fields)throw Error('Offline test')
            return Response.json(encode(fields.map(f=>'("'+f+'" string)').join('')))
        }
    }""", plan)
    p.get_by_text('Pools', exact=True).click()
    expect(p.locator('.pool-overview .depth-plot i')).to_have_count(55)
    expect(p.locator('.pool-stats')).to_contain_text('1,680.853828')
    check_view(p, 'pool graph', demo)
    p.get_by_text('Positions', exact=True).click()
    p.get_by_label('Position ID', exact=True).fill('51')
    p.get_by_role('button', name='Track', exact=True).click()
    manage = p.get_by_role('button', name='Manage', exact=True)
    expect(manage).to_have_attribute('aria-expanded', 'false')
    expect(p.locator('.position-funds')).to_contain_text('6.208194 wugnot')
    check_view(p, 'portfolio', demo)
    manage.click()
    expect(p.locator('.manage-grid')).to_be_visible()
    check_view(p, 'manage', demo)
    manage.click()
    expect(p.locator('.manage-grid')).to_have_count(0)
    p.get_by_text('Pools', exact=True).click()
    expect(p.locator('.pool-overview .depth-plot i')).to_have_count(55)
    assert p.evaluate('window.batches') == 2


parser = ArgumentParser(description=__doc__)
parser.add_argument('--demo', action='store_true')
demo = parser.parse_args().demo
os.chdir(Path(__file__).resolve().parents[1] / ('dist-demo' if demo else 'dist'))
with ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler) as server, sync_playwright() as app:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = app.chromium.launch(executable_path=None if os.getenv('GITHUB_ACTIONS') else shutil.which('chromium'))
    for width in (320, 390, 768, 1024, 1440):
        p = browser.new_page(viewport={'width': width, 'height': 880})
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.set_default_timeout(10000)
        p.add_init_script("""
            window.fetch = async () => { throw Error("Offline test") }
            Object.defineProperty(navigator, 'clipboard', {
                value: { writeText: async text => { window.copiedLink = text } }
            })
        """)
        if demo:
            p.add_init_script("""
                window.adenaReads = 0
                const extension = new Proxy({}, {
                    get() { window.adenaReads++; return () => { throw Error("Demo called Adena") } }
                })
                Object.defineProperty(window, 'adena', {
                    get() { window.adenaReads++; return extension }
                })
            """)
        exercise(p, f'http://127.0.0.1:{server.server_port}/', demo)
        portfolio(p, demo)
        assert not errors, errors
        p.close()
        print('OK', 'demo' if demo else 'standard', width)
    browser.close()
    server.shutdown()
