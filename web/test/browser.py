"""Run after npm run build, with Playwright and Chromium installed."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import os
import shutil

from playwright.sync_api import sync_playwright

os.chdir(Path(__file__).resolve().parents[1] / 'dist')
server = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as app:
    browser = app.chromium.launch(executable_path=None if os.getenv('GITHUB_ACTIONS') else shutil.which('chromium'))
    for width in (320, 390, 768, 1024, 1440):
        p = browser.new_page(viewport={'width': width, 'height': 880})
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.set_default_timeout(10000)
        p.add_init_script('window.fetch = async () => { throw Error("Offline test") }')
        p.goto('http://127.0.0.1:' + str(server.server_port))
        p.locator('main > .warning').wait_for()
        assert p.evaluate('document.documentElement.scrollWidth') == width
        p.get_by_text('Bid-Ask', exact=True).click()
        p.get_by_text('Mirror', exact=True).click()
        p.locator('.column').first.press('ArrowDown')
        assert p.locator('.column').first.get_attribute('aria-valuenow') == '91'
        assert p.locator('.column').last.get_attribute('aria-valuenow') == '91'
        p.get_by_label('Block count').select_option('5')
        assert p.locator('tbody tr').count() == 5
        r = p.locator('.plot').bounding_box()
        p.mouse.move(r['x'] + 5, r['y'] + 35)
        p.mouse.down()
        p.mouse.move(r['x'] + r['width'] - 3, r['y'] + 60, steps=6)
        p.mouse.up()
        p.locator('#amount').fill('1.012345')
        p.get_by_text('Simulator', exact=True).click()
        p.get_by_label('Scenario price change').fill('18')
        p.get_by_text('Impermanent loss', exact=True).wait_for()
        p.get_by_text('Single range', exact=True).click()
        p.get_by_text('Full', exact=True).click()
        p.get_by_text('Blocks', exact=True).click()
        p.get_by_text('Zap Out', exact=True).click()
        p.locator('#id').fill('51')
        p.get_by_text('Review position', exact=True).click()
        p.get_by_text('Track a position', exact=True).wait_for()
        p.get_by_text('Pools', exact=True).click()
        assert ':pools' in p.locator('main a').get_attribute('href')
        p.locator('.wallet').click()
        p.get_by_text('Connect Adena', exact=True).click()
        p.get_by_text('Adena was not detected', exact=False).wait_for()
        p.keyboard.press('Escape')
        assert not errors, errors
        p.close()
        print('OK', width)
    browser.close()
server.shutdown()
