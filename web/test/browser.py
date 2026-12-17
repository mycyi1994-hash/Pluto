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


def check_readability(p, stage):
    # Check the rendered text against the solid surfaces used by these controls.
    # #191b18 is deliberately brighter than the two stops on the card gradient.
    failures = p.evaluate("""() => {
        const luminance = rgb => rgb.map(x=>x/255)
          .map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
          .reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0)
        const channels = s => s.match(/[.0-9]+/g).map(Number)
        const checks = document.querySelectorAll(
          '.action-picker button, .value-pair span, .summary-line span, .action-review button, .fee-signal b, '+
          '.safe-action, .action-result p, .range-cap b, .range-endpoints b, .bar-options b, .row-index, '+
          '.band-price, .block-inspector p, .token-allocation dd, .address-string, .account-actions button, '+
          '.address-form label, .account-safety, .balance-list dd, .top .wallet small, .studio-intro p, '+
          '.release-links button, .release-links a, .position-guide h2, .position-guide p, .closed-nft span'
        )
        const errors=[]
        for (const el of checks) {
            if (!el.offsetWidth || el.disabled) continue
            const fg = luminance(channels(getComputedStyle(el).color))
            let bg = [25,27,24]
            for (let n=el;n && n!==document.body;n=n.parentElement) {
                const color=channels(getComputedStyle(n).backgroundColor)
                if (color.length===3) { bg=color; break }
                if (color[3]>0) {bg=bg.map((x,i)=>x*(1-color[3])+color[i]*color[3]); break}
            }
            const l=luminance(bg)
            const ratio=(Math.max(fg,l)+.05)/(Math.min(fg,l)+.05)
            if (ratio<4.5 || el.scrollWidth>el.clientWidth+1)
              errors.push([el.textContent,ratio.toFixed(2),el.scrollWidth,el.clientWidth])
        }
        return errors
    }""")
    assert not failures, (stage, p.viewport_size['width'], failures)
    gaps = p.locator('.release-links').evaluate_all("""links => links.flatMap(link => {
        const rects = [...link.children].map(el => el.getBoundingClientRect()).filter(r => r.width)
        return rects.slice(1).filter((r,i) => Math.abs(rects[i].y-r.y)<3 && r.left-rects[i].right<6)
    })""")
    assert not gaps, (stage, 'crowded Studio links', p.viewport_size['width'])


def check_view(p, stage, demo):
    p.evaluate('document.fonts.ready.then(() => true)')
    width = p.viewport_size['width']
    if stage in ('history', 'header', 'account', 'allocation', 'single', 'switch', 'manage', 'Compound', 'Add funds', 'Zap out'):
        check_readability(p, stage)
    if os.getenv('FUNNEL_CAPTURES'):
        graphs = ('simulator', 'compare', 'allocation', 'single', 'table', 'three')
        pos = ('portfolio','manage','Compound','Add funds','Zap out')
        target = ('.analysis' if stage in graphs else '.position' if stage in pos else
                  'dialog[open]' if stage in ('wallet','account','switch') else
                  'header' if stage == 'header' else 'main' if stage in ('studio','history','proof', 'pool graph') else None)
        if target:
            p.locator(target).screenshot(path=str(Path(os.environ['FUNNEL_CAPTURES']) / f'{stage}-{width}.png'))
    if stage == 'header':
        boxes = p.locator('header .top > *').evaluate_all('els => els.map(el=>el.getBoundingClientRect())')
        for i, a in enumerate(boxes):
            for b in boxes[i+1:]:
                assert (a['right'] <= b['left'] or b['right'] <= a['left'] or a['bottom'] <= b['top'] or b['bottom'] <= a['top']), (stage, width, a, b)
    actual = p.evaluate('document.documentElement.scrollWidth')
    assert actual == width, f'{stage}: page width {actual}px at {width}px'
    for dialog in p.locator('dialog[open]').all():
        assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth'), f'{stage}: dialog overflow at {width}px'
    if demo:
        assert p.evaluate('window.adenaReads') == 0, f'{stage}: demo accessed Adena'
        blocked = re.compile(r'^(Connect\b|Review in Adena|Review transaction|Sign\b)', re.I)
        expect(p.get_by_role('button', name=blocked)).to_have_count(0)


def watch_only(p, network='Mainnet'):
    expect(p.get_by_label('Network', exact=True)).to_have_attribute('value',network)
    expect(p.locator('.wallet')).to_contain_text('Read only')
    expect(p.locator('.wallet')).to_contain_text('g1rpcq…8wx8')


def disconnected(p, network='Mainnet'):
    expect(p.get_by_label('Network', exact=True)).to_have_attribute('value',network)
    expect(p.locator('header .wallet')).to_have_text('Connect Wallet')
    expect(p.locator('header .demo-toggle')).to_have_text('Try Demo')
    expect(p.locator('header .demo-account')).to_have_count(0)
    assert p.evaluate('window.adenaReads') == 0


def choose(p, label, value):
    picker = p.get_by_role('combobox', name=label, exact=True)
    picker.click()
    options = p.get_by_role('listbox')
    expect(options).to_be_visible()
    assert options.evaluate('el => {const b = el.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight}')
    name = {'Deposit asset': 'GNS' if value == '1' else 'wugnot', 'Block count': value + ' blocks'}.get(label, value)
    options.get_by_role('option',name=name,exact=True).click()
    expect(picker).to_have_attribute('value',value)
    expect(options).to_have_count(0)


def weights(p):
    return p.locator('.column').evaluate_all("els => els.map(el => el.getAttribute('aria-valuenow'))")


def strategy(p, url, demo):
    # Copy the actual drag result, then restore it from local storage after a fresh start.
    choose(p, 'Deposit asset', '1')
    drawn = weights(p)
    assert len(drawn) == 5
    p.locator('.strategy-open').click()
    dialog = p.locator('.strategy-modal')
    dialog.get_by_text('Save', exact=True).click()
    dialog.get_by_text('Saved in this browser.', exact=True).wait_for()
    dialog.get_by_text('Copy link', exact=True).click()
    dialog.get_by_text('Strategy link copied.', exact=True).wait_for()
    link = p.evaluate('window.copiedLink')
    assert link == url + '#strategy=v2.Mainnet.1012345.1.1000.' + '-'.join(drawn), link
    check_view(p, 'save and share', demo)
    p.reload()
    p.locator('#amount').fill('3.25')
    assert weights(p) != drawn
    p.locator('.strategy-open').click()
    dialog.get_by_text('Load', exact=True).click()
    expect(dialog).to_have_count(0)
    if not demo:
        disconnected(p)
    assert weights(p) == drawn
    expect(p.get_by_label('Deposit asset')).to_have_attribute('value','1')
    expect(p.locator('#amount')).to_have_value('1.012345')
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
        p.locator('.studio-intro').wait_for()
        if valid:
            p.locator('.column').first.wait_for()
            if demo:
                watch_only(p)
            else:
                disconnected(p)
            assert weights(p) == drawn
            expect(p.get_by_label('Deposit asset')).to_have_attribute('value','1')
            expect(p.locator('#amount')).to_have_value('1.012345')
            choose(p, 'Network', 'Mainnet')
            assert weights(p) == drawn
            expect(p.get_by_label('Deposit asset')).to_have_attribute('value','1')
            choose(p, 'Network', 'Onyx')
            assert weights(p) == drawn
            if not demo:
                disconnected(p, 'Onyx')
        else:
            assert len(weights(p)) == 16
            expect(p.get_by_label('Deposit asset')).to_have_attribute('value','0')
            if demo:
                watch_only(p)
            else:
                disconnected(p)
        check_view(p, 'shared link' if valid else 'malformed link', demo)


def proof(p, demo):
    p.get_by_text('Proof', exact=True).click()
    history = p.locator('.proofHistory')
    expect(history.locator('[data-check="Recorded"]')).to_have_count(8)
    links = history.locator('a[aria-label^="Raw mainnet receipt"]').evaluate_all('els => els.map(el => el.href)')
    assert len(set(links)) == 8 and all(re.fullmatch(r'https://rpc\.gno\.land/tx\?hash=0x[\da-fA-F]{64}', href) for href in links)
    p.get_by_text('+0.000006', exact=True).wait_for()
    p.get_by_text('+0.000010', exact=True).wait_for()
    expect(history.locator('.journey')).to_have_count(2)
    expect(history.locator('.journey').first.locator('li')).to_have_count(2)
    expect(history.locator('.journey').last.locator('li')).to_have_count(4)
    check_view(p, 'proof', demo)
    expect(history.locator('.strategy-txs a').first).to_contain_text('2350665')
    expect(history.locator('.strategy-txs a').last).to_contain_text('2350677')
    expect(history.locator('.route-notes a').last).to_have_attribute('href',re.compile(r'/v11\$source$'))
    expect(history.locator('.accuracy-score')).to_contain_text('6 of 6')
    expect(history.locator('.strategy-accuracy table, .strategy-accuracy [download]')).to_have_count(0)
    expect(history.locator('.fill-values strong')).to_have_text(['0.053466', '0.217491', '0.099517'])
    expect(history.locator('.fill-balances strong')).to_have_text(['0', '0', '0'])
    check_view(p,'amounts',demo)
    p.get_by_role('button', name='Verify receipts', exact=True).click()
    expect(history.locator('[data-check="Unavailable"]')).to_have_count(8)
    expect(history.get_by_role('status')).to_contain_text('0 of 8 matched')
    check_view(p, 'proof offline', demo)


def exercise(p, url, demo):
    p.goto(url + '?private=discard')
    p.locator('main > .warning').first.wait_for()
    if demo:
        watch_only(p)
        expect(p.locator('.wallet')).to_have_attribute('aria-haspopup', 'dialog')
    else:
        disconnected(p)
        p.get_by_role('button', name='Preview in demo mode', exact=True).click()
        expect(p.locator('header .demo-account')).to_contain_text('Read only')
        expect(p.locator('.ticket')).to_be_visible()
        expect(p.locator('.ticket .footnote')).to_contain_text('Read only')
        p.locator('header').get_by_role('button', name='Exit demo', exact=True).click()
        disconnected(p)
    expect(p.get_by_label('Network', exact=True)).to_have_attribute('value','Mainnet')
    expect(p.get_by_role('button', name='Blocks')).to_have_attribute('aria-pressed','true')
    expect(p.locator('.studio-intro')).to_contain_text('Gno.land realm')
    assert len(weights(p)) == 16
    expect(p.locator('.column[data-peak=true]')).to_have_count(2)
    expect(p.locator('.bar-options button[data-peak=true]')).to_have_count(1)
    asset = p.get_by_role('combobox', name='Deposit asset')
    asset.press('Enter')
    asset.press('End')
    asset.press('Escape')
    expect(asset).to_have_attribute('value','0')
    expect(asset).to_be_focused()
    expect(p.get_by_role('listbox')).to_have_count(0)
    expect(p.locator('.distribution-ranges button')).to_have_count(9)
    expect(p.locator('.distribution-head')).to_contain_text('1 LP strategy')
    expect(p.locator('.distribution-head')).to_contain_text('9 price ranges · 1 transaction')
    expect(p.locator('.distribution-head')).not_to_contain_text('NFT')
    expect(p.locator('.block-route')).to_contain_text('16 blocks → 9 ranges')
    p.locator('.column').nth(1).focus()
    expect(p.locator('.distribution-ranges button[data-linked="true"]')).to_have_count(2)
    p.locator('.distribution-hint').click()
    expect(p.locator('.distribution-details')).to_contain_text('0.002857 wugnot')
    expect(p.locator('.column[data-highlight="true"]')).to_have_count(2)
    p.keyboard.press('ArrowRight')
    expect(p.locator('.distribution-details')).to_contain_text('Range 2')
    p.get_by_label('How ranges work').click()
    expect(p.locator('.terms')).to_contain_text('9 price ranges')
    p.get_by_label('How ranges work').click()
    check_view(p, 'sixteen', demo)
    expect(p.locator('.release-links a').first).to_have_attribute('href', re.compile(r'^https://gno.land/r/.+/funnel/v11$'))
    expect(p.locator('.release-links a').last).to_have_attribute('href', re.compile(r'^https://github.com/mycyi1994-hash/Pluto/'))
    p.get_by_text('Watch demo', exact=True).click()
    expect(p.locator('video')).to_have_attribute('src','/funnel-v11.mp4')
    assert Path('funnel-v11.mp4').stat().st_size > 0
    assert Path('funnel-v11.txt').is_file() and Path('funnel-v11.png').is_file()
    expect(p.locator('video')).to_have_attribute('poster','/funnel-v11.png')
    assert not p.locator('video').evaluate('(el) => el.muted')
    expect(p.locator('video track[kind="captions"]')).to_have_attribute('src','/funnel-v11.vtt')
    assert Path('funnel-v11.vtt').read_text().startswith('WEBVTT')
    expect(p.get_by_text('Read transcript',exact=True)).to_have_attribute('href','/funnel-v11.txt')
    check_view(p,'video',demo)
    p.keyboard.press('Escape')
    p.get_by_text('8 receipts', exact=True).click()
    expect(p).to_have_url(re.compile(r'#proof$'))
    p.reload()
    expect(p.locator('.proofHistory [data-check="Recorded"]')).to_have_count(8)
    expect(p.get_by_text('Difference from quote · before gas',exact=True)).to_have_count(2)
    expect(p.locator('.strategy-journey')).to_contain_text('ZapInBlocks')
    expect(p.locator('.strategy-journey')).to_contain_text('ZapOutMany')
    p.get_by_role('button',name='Replay flow').click()
    p.get_by_role('button',name='Copy to Studio').click()
    if not demo:
        disconnected(p)
    expect(p.get_by_label('Network',exact=True)).to_have_attribute('value','Mainnet')
    expect(p.locator('#amount')).to_have_value('0.1')
    assert weights(p)==['20','80','20']
    check_view(p, 'studio', demo)
    p.get_by_text('Blocks', exact=True).click()
    expect(p.locator('.block-route')).to_contain_text('Funnel v11')
    assert weights(p)==['20','80','20']
    choose(p, 'Block count', '9')
    check_view(p, 'header', demo)
    check_view(p, 'allocation', demo)
    expect(p.locator('.bar-options button')).to_have_count(9)
    expect(p.locator('.block-inspector')).to_contain_text('At spot')
    p.locator('.bar-options button').first.press('Enter')
    expect(p.locator('.bar-options button').first).to_be_focused()
    expect(p.locator('.bar-options button[aria-pressed="true"]')).to_have_count(1)
    expect(p.locator('.bar-options button[data-spot="true"]')).to_have_count(1)
    expect(p.locator('.block-inspector')).to_contain_text('Range #1')
    p.get_by_text('All amounts', exact=True).click()
    expect(p.locator('.amount-grid tbody tr')).to_have_count(9)
    check_view(p, 'table', demo)
    p.get_by_role('button', name='Allocation',exact=True).click()
    p.get_by_role('button', name='Single range', exact=True).click()
    expect(p.locator('.single-allocation .token-allocation')).to_be_visible()
    check_view(p, 'single', demo)
    p.get_by_text('Full', exact=True).click()
    expect(p.locator('.single-allocation .range-cap')).to_contain_text('Full range')
    expect(p.locator('.single-allocation .relative-price')).to_have_count(0)
    p.locator('.ranges').get_by_text('±10%', exact=True).click()
    p.get_by_text('Blocks', exact=True).click()
    choose(p, 'Block count', '3')
    expect(p.locator('.bar-options button')).to_have_count(3)
    check_view(p, 'three', demo)
    choose(p, 'Block count', '9')
    p.evaluate('window.scrollTo(0,0)')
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
    p.get_by_text('Drag to shape', exact=False).wait_for()
    p.get_by_text('Bid-Ask', exact=True).click()
    p.get_by_text('Mirror', exact=True).click()
    p.locator('.column').first.press('ArrowDown')
    assert weights(p)[0] == weights(p)[-1] == '91'
    choose(p, 'Block count', '5')
    expect(p.locator('.bar-options button')).to_have_count(5)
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
    expect(p.locator('.withdraw-entry')).to_contain_text('Withdraw liquidity')
    expect(p.locator('#id')).to_be_hidden()
    p.get_by_text('Find by NFT ID', exact=True).click()
    p.locator('#id').fill('51')
    p.get_by_text('Review position', exact=True).click()
    p.get_by_text('Find positions', exact=True).wait_for()
    check_view(p, 'positions', demo)
    p.get_by_text('Pools', exact=True).click()
    pool_link = p.locator('.pools-page a').get_attribute('href')
    assert '/funnel/v11:quote?' in pool_link and 'range=1000' in pool_link and 'amount=1000000' in pool_link
    check_view(p, 'pools', demo)
    expect(p.get_by_text('Pool data unavailable', exact=True)).to_be_visible()
    proof(p, demo)
    p.get_by_role('navigation',name='Main').get_by_text('Studio',exact=True).click()
    expect(p.locator('#amount')).to_have_count(0)
    p.get_by_text('Zap In', exact=True).click()
    expect(p.locator('#amount')).to_have_value('1.012345')
    p.locator('.wallet').click()
    if demo:
        expect(p.locator('dialog')).to_contain_text('Demo account')
        expect(p.get_by_label('Public address')).to_have_count(0)
        p.get_by_label('Copy address').click()
        expect(p.get_by_text('Address copied',exact=True)).to_be_visible()
        assert p.evaluate('window.copiedLink')=='g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8'
        p.get_by_role('button',name='Switch address').click()
    p.get_by_label('Public address').wait_for()
    p.get_by_label('Public address').fill('not-an-address')
    expect(p.get_by_label('Public address')).to_have_attribute('aria-invalid', 'true')
    expect(p.locator('dialog').get_by_role('button',name='View positions',exact=True)).to_be_disabled()
    check_view(p, 'switch', demo)
    p.get_by_label('Public address').fill('')
    if demo:
        expect(p.get_by_text('Connect Adena', exact=True)).to_have_count(0)
    else:
        assert p.evaluate('window.adenaReads') == 0
        p.get_by_text('Connect Adena', exact=True).click()
        p.get_by_text('Adena was not detected', exact=False).wait_for()
        assert p.evaluate('window.adenaReads') == 1
    check_view(p, 'wallet', demo)
    p.keyboard.press('Escape')
    expect(p.locator('.wallet')).to_be_focused()
    if demo:
        p.locator('.wallet').press('Enter')
        expect(p.get_by_text('Balance unavailable. Try refreshing.', exact=True)).to_be_visible()
        p.get_by_role('button', name='Stop viewing').press('Enter')
        expect(p.locator('.wallet')).to_have_text('View address')
        p.locator('.wallet').press('Enter')
        p.get_by_role('button',name='View demo account').press('Enter')
        expect(p.get_by_role('heading', name='Positions.', exact=True)).to_be_visible()
        watch_only(p)
    shared_links(p, url, link, drawn, demo)


def sample_portfolio(p):
    p.locator('header').get_by_role('button', name='Try Demo', exact=True).click()
    expect(p.locator('header .demo-account')).to_contain_text('Read only')
    expect(p.locator('.demo-portfolio')).to_contain_text('Sample data')
    expect(p.locator('.demo-strategy')).to_have_count(3)
    curve = p.locator('.demo-strategy').first
    assert 'NFT' not in curve.inner_text()
    curve.locator('summary').click()
    expect(curve.locator('.demo-breakdown')).to_contain_text('9 NFTs')
    expect(curve.locator('.demo-breakdown tr[data-peak=true]')).to_have_count(1)
    expect(curve.locator('.demo-breakdown tr[data-active=true]')).to_have_count(1)
    check_view(p, 'price bands', False)
    curve.locator('summary').click()
    initial = p.locator('.demo-totals').text_content()
    curve.locator('.demo-withdraw').click()
    preview = p.locator('.demo-preview')
    expect(preview.locator('.range-flow .ray')).to_have_count(9)
    expect(preview.locator('.demo-estimate')).to_contain_text('1,296.83 GNS')
    preview.get_by_role('button', name='wugnot', exact=True).click()
    expect(preview.locator('.demo-estimate')).to_contain_text('324.2075 wugnot')
    check_view(p, 'simulated withdrawal', False)
    preview.get_by_role('button', name='Confirm simulation').click()
    expect(preview.get_by_role('status')).to_contain_text('No funds moved')
    preview.get_by_role('button', name='Done').click()
    expect(curve.locator('.demo-status')).to_have_text('Withdrawn')
    expect(p.locator('.demo-totals')).to_contain_text('1,296.83 GNS')
    p.get_by_role('button', name='Reset demo', exact=True).click()
    expect(p.locator('.demo-totals')).to_have_text(initial)
    check_view(p, 'sample portfolio', False)
    p.locator('header').get_by_role('button', name='Exit demo', exact=True).click()
    disconnected(p)
    expect(p.locator('.demo-portfolio')).to_have_count(0)
    expect(p.locator('.portfolio-welcome')).to_be_visible()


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
            if (/MakeCompoundPlan\\(16(?:0[456]|1[345])\\)/.test(query))
                return Response.json({result:{response:{ResponseBase:{Error:'closed',Log:'no liquidity'}}}})
            if (query.includes('MakePlan'))return Response.json(encode(plan))
            if (url.includes('bank/balances'))return Response.json(encode('49080800ugnot'))
            const gns = 'gno.land/r/gnoswap/gns.GNS'
            const wugnot = 'gno.land/r/gnoland/wugnot.wugnot'
            const fields = query.includes('StrategyCount()')?[url.includes('rpc.gno.land')?1:0]:
              query.includes('GetStrategy(1)')?[1,owner,2350665,pool,wugnot,100000,1000,'1,4,1',14076,13020,15060,'1613,1614,1615']:
              query.includes('GetLiquidity')?['21541642891']:
              query.includes('PositionsOf')?(url.includes('rpc.gno.land')?(query.includes('/v11.')?[1613,1614,1615]:[1604,1605,1606]):[51]):
              query.includes('.Address(')?['g1wmtukq7qfc2pkcwx6n9pny9slevn7pxq0dcvgz']:
              query.includes('BalanceOf')?[query.includes('wugnot')?10439013:33460944]:
              query.includes('Allowance')?[0]:
              query.includes('MakeRebalancePlan')?[51,owner,'false',pool,0,0,0,0,0,0,13596,0,0,0,0,13080,14100,0,423303,'true',0]:
              query.includes('MakeExitPlan')?[51,owner,pool,0,0,0,12540,14580,13596,0,0,0,query.includes(',"'+gns+'"')?gns:wugnot,0,22130046,'false',0,5682944,11891138,0]:
              query.includes('DrySwapRoute')?(query.includes('22130046')?[22130046,5682944]:[423303,1632691]):
              query.includes('MakeCompoundPlan') ?
              [51,owner,'true',pool,0,0,0,12540,14580,0,13596,'156353024338054913565480534600',100,0]:
              query.includes('GetUnclaimedFee')?[1242,0]:
              query.includes('GetPositionTokenBalances')?[6208194,22130046]:
              query.includes('GetBalances')?[1680853828,3576157715]:null
            if(!fields)throw Error('Offline test')
            return Response.json(encode(fields.map(f=>'("'+f+'" string)').join('')))
        }
        window.fixtureFetch = window.fetch
    }""", plan)
    p.get_by_text('Pools', exact=True).click()
    expect(p.locator('.pool-overview .depth-plot i')).to_have_count(55)
    expect(p.locator('.pool-stats')).to_contain_text('1,680.853828')
    log = p.get_by_role('group', name='Liquidity scale').get_by_text('Log',exact=True)
    log.click()
    expect(log).to_have_attribute('aria-pressed','true')
    expect(p.locator('.pool-overview .depth-ticks')).to_be_visible()
    p.get_by_role('group', name='Liquidity scale').get_by_text('Linear',exact=True).click()
    expect(log).to_have_attribute('aria-pressed','false')
    check_view(p, 'pool graph', demo)
    p.get_by_text('Positions', exact=True).click()
    expect(p).to_have_url(re.compile(r'#positions$'))
    if demo:
        p.get_by_label('Refresh positions').click()
        card = p.locator('.strategy-card')
        expect(card).to_have_count(1)
        expect(card).to_contain_text('Strategy #1')
        expect(card.locator('.sc-status')).to_have_text('Closed')
        expect(card.locator('.sc-value')).to_contain_text('0.099517 wugnot')
        expect(card.locator('.sc-withdraw')).to_have_count(0)
        expect(card.locator('.sc-nfts')).to_be_hidden()
        expect(p.locator('.closed-nft')).to_have_count(3)
        expect(p.locator('.closed-nft').filter(has_text='Rebalanced into #1606')).to_have_count(1)
        expect(p.locator('.closed-nft').filter(has_text=re.compile(r'#161[345]'))).to_have_count(0)
        expect(p.locator('.manage-grid')).to_have_count(0)
        check_view(p,'history',demo)
        p.locator('.closed-nft .position-hide').first.click()
        expect(p.locator('.closed-nft')).to_have_count(2)
        p.get_by_role('button', name='Undo', exact=True).click()
        expect(p.locator('.closed-nft')).to_have_count(3)
        card.locator('.sc-details summary').click()
        expect(card.locator('.sc-nfts li')).to_have_count(3)
        for i in range(1613,1616):
            expect(card.locator('.sc-nfts').get_by_text(f'NFT #{i}', exact=True)).to_be_visible()
        check_view(p,'strategy details',demo)
        card.locator('.sc-details summary').click()
        expect(card.locator('.sc-nfts')).to_be_hidden()
        p.get_by_text('Try Onyx position #51',exact=True).click()
        watch_only(p,'Onyx')
        expect(p.locator('.closed-nft')).to_have_count(0)
        expect(p.locator('.position-funds')).to_be_visible()
        p.get_by_text('Back to Mainnet',exact=True).click()
        watch_only(p)
        expect(card.locator('.sc-status')).to_have_text('Closed')
        expect(p.locator('.closed-nft')).to_have_count(3)
        p.get_by_text('Try Onyx position #51',exact=True).click()
        p.locator('.wallet').click()
        expect(p.locator('.balance-list')).to_contain_text('10.439013')
        check_view(p, 'account', demo)
        p.get_by_role('button', name='View positions', exact=True).click()
    else:
        disconnected(p)
        expect(p.locator('.portfolio-welcome')).to_be_visible()
        expect(p.locator('.strategy-card, .position, .closed-nft, .demo-portfolio')).to_have_count(0)
        sample_portfolio(p)
        choose(p, 'Network', 'Onyx')
        disconnected(p, 'Onyx')
    p.get_by_role('button', name='Find positions', exact=True).click()
    lookup = p.get_by_role('group', name='Lookup type')
    lookup.get_by_role('button', name='Strategy', exact=True).click()
    expect(p.get_by_label('Strategy ID', exact=True)).to_be_visible()
    lookup.get_by_role('button', name='NFT', exact=True).click()
    check_view(p,'lookup',demo)
    p.get_by_label('Position ID', exact=True).fill('51')
    p.get_by_role('button', name='View NFT', exact=True).click()
    manage = p.get_by_role('button', name='Manage', exact=True)
    expect(manage).to_have_attribute('aria-expanded', 'false')
    expect(p.locator('.position-funds')).to_contain_text('6.208194 wugnot')
    check_view(p, 'portfolio', demo)
    manage.press('Enter')
    expect(manage).to_have_attribute('aria-expanded', 'true')
    expect(p.locator('.manage-grid')).to_be_visible()
    expect(p.locator('.dual-scale .range-track')).to_have_count(2)
    expect(p.locator('.position-swap')).to_contain_text('1.632691')
    check_view(p, 'manage', demo)
    for action in ('Compound', 'Add funds', 'Zap out'):
        target = p.locator('.action-picker').get_by_role('button', name=action, exact=True)
        target.press('Space')
        expect(target).to_be_focused()
        expect(target).to_have_attribute('aria-pressed', 'true')
        expect(p.locator('.action-picker button[aria-pressed="true"]')).to_have_count(1)
        if action == 'Compound':
            expect(p.locator('.fee-signal')).to_contain_text('Gas exceeds fees by 0.248758 GNOT')
        if action == 'Add funds':
            p.locator('#amount-51').fill('0')
            expect(p.locator('.action-review .primary')).to_be_disabled()
            p.locator('#amount-51').fill('1.25')
        if action == 'Zap out':
            expect(p.locator('.exit-total')).to_contain_text('11.891138')
        check_view(p, action, demo)
    if demo:
        p.evaluate('() => { window.fetch = async () => { throw Error("Offline test") } }')
        p.get_by_role('group', name='Payout token').get_by_role('button', name='GNS').click()
        expect(p.locator('.action-result [role=alert]')).to_be_visible()
        expect(p.locator('.action-review .primary')).to_be_disabled()
        expect(p.locator('.exit-total')).not_to_contain_text('11.891138')
        p.evaluate('() => { window.fetch = window.fixtureFetch }')
    manage.click()
    expect(p.locator('.manage-grid')).to_have_count(0)
    p.get_by_text('Pools', exact=True).click()
    expect(p.locator('.pool-overview .depth-plot i')).to_have_count(55)
    assert p.evaluate('window.batches') == 4


def motion_checks(p, url):
    p.goto(url)
    p.locator('.plot').wait_for()
    expect(p.locator('.field-stream i').first).to_be_attached()
    expect(p.locator('.fiber-pulse')).to_have_count(9)
    assert p.locator('.field-depth canvas').evaluate('el=>el.width>300 && el.height>200')
    assert p.locator('.field-stream i').first.evaluate("""el=>getComputedStyle(el).offsetPath!=='none' &&
        getComputedStyle(el).animationName==='converge'""")
    # Rapid switches must end at the new state. Drag and keyboard input never lag.
    p.evaluate("""() => {
      const tabs=document.querySelectorAll('.shapes button')
      for (const i of [0,2,0,1]) tabs[i].click()
    }""")
    p.locator('.column').first.press('End')
    expect(p.locator('.column').first).to_have_attribute('aria-valuenow','100')
    assert p.locator('.bar').first.evaluate("b=>getComputedStyle(b).transitionDuration") == '0s'
    p.get_by_text('Simulator',exact=True).click()
    p.locator('.move-presets button').first.click()
    p.locator('.move-presets button').last.click()
    p.get_by_label('Scenario price change').press('ArrowLeft')
    expect(p.locator('.scenario-plot input')).to_have_value('19')
    assert p.locator('.move-guide').evaluate("el=>el.style.left==='69%' && !el.getAnimations({subtree:true}).length")
    p.get_by_text('Compare',exact=True).click()
    for metric in ('In range','Loss vs hold','LP value'):
        p.get_by_role('button',name=metric,exact=True).click()
    expect(p.locator('.allocation-compare tbody tr').first).to_contain_text('Your allocation')
    p.get_by_role('button',name='Pause motion').click()
    expect(p.locator('html')).to_have_attribute('data-still','')
    p.get_by_text('Proof',exact=True).click()
    p.get_by_label('Replay flow').click()
    assert not p.evaluate('document.getAnimations().length')
    p.get_by_role('button',name='Resume motion').click()
    p.emulate_media(reduced_motion='reduce')
    p.get_by_label('Replay flow').click()
    p.get_by_role('button',name='Copy to Studio').click()
    p.get_by_text('Simulator',exact=True).click()
    p.locator('.move-presets button').last.click()
    assert not p.evaluate('document.getAnimations().length')
    p.locator('.wallet').click()
    assert not p.evaluate('document.getAnimations().length')
    p.keyboard.press('Escape')
    expect(p.locator('.wallet')).to_be_focused()
    assert p.evaluate('window.adenaReads')==0
    check_view(p,'reduced motion',True)


def offline_page(browser, width, errors, demo):
    p = browser.new_page(viewport={'width': width, 'height': 880})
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
    else:
        # Report the extension as absent, and check that only an explicit request probes it.
        p.add_init_script("""
            window.adenaReads = 0
            Object.defineProperty(window, 'adena', { get() { window.adenaReads++; return undefined } })
        """)
    return p


parser = ArgumentParser(description=__doc__)
parser.add_argument('--demo', action='store_true')
parser.add_argument('--v10', action='store_true')
parser.add_argument('--v11', action='store_true')
parser.add_argument('--widths', nargs='+', type=int, default=[320, 390, 768, 1024, 1440])
options = parser.parse_args()
demo = options.demo or options.v10 or options.v11
os.chdir(Path(__file__).resolve().parents[1] / ('dist-demo-v11' if options.v11 else 'dist-demo-v10' if options.v10 else 'dist-demo' if demo else 'dist'))
with ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler) as server, sync_playwright() as app:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = app.chromium.launch(executable_path=None if os.getenv('GITHUB_ACTIONS') else shutil.which('chromium'))
    for width in options.widths:
        errors = []
        p = offline_page(browser, width, errors, demo)
        url = f'http://127.0.0.1:{server.server_port}/'
        if options.v10 or options.v11:
            p.goto(url)
            watch_only(p, 'Onyx')
            expect(p.locator('.studio-intro')).to_contain_text('Onyx v11' if options.v11 else 'Early v10')
            expect(p.locator('.release-links a').first).to_have_attribute('href', re.compile(r'^https://onyx\.testnets\.gno\.land/r/.+/funnel/' + ('v11:strategies' if options.v11 else 'v10') + '$'))
            check_view(p, 'studio', True)
            choose(p, 'Network', 'Mainnet')
            watch_only(p)
            expect(p.locator('.release-links a').first).to_have_attribute('href', re.compile(r'^https://gno\.land/r/.+/funnel/v11$'))
            expect(p.locator('.studio-intro')).to_contain_text('Mainnet v11')
            proof(p, True)
            expect(p.locator('main')).to_contain_text('Funnel v9')
        else:
            exercise(p, url, demo)
            assert not errors, errors
            # The Studio workflow tracks #51. Exercise onboarding in a fresh browser context.
            p.close()
            p = offline_page(browser, width, errors, demo)
            p.goto(url)
            p.locator('main > .warning').first.wait_for()
            portfolio(p, demo)
            if demo and width in (390,1440):
                motion_checks(p,url)
        assert not errors, errors
        p.close()
        print('OK', 'preview' if options.v10 or options.v11 else 'demo' if demo else 'standard', width)
    browser.close()
    server.shutdown()
