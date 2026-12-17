"""Release gate for a local candidate or the published wallet app in an anonymous session."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import shutil
import subprocess
from threading import Thread
from urllib.request import Request, urlopen
from playwright.sync_api import expect, sync_playwright

WEB = Path(__file__).resolve().parents[1]
DIST = WEB / "dist"
PUBLIC = "https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/"
GITHUB = "https://github.com/mycyi1994-hash/Pluto.git"
BRANCH = "claude/practical-lamport-gg6elw"
V11 = "gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11"

def git(*args):
    return subprocess.check_output(["git", *args], cwd=WEB.parent, text=True).strip()

def verify_source():
    head = git("rev-parse", "HEAD")
    assert not git("status", "--porcelain"), "Uncommitted files in the release checkout"
    refs = dict(line.split()[::-1] for line in git(
        "ls-remote", GITHUB, "refs/heads/main", "refs/heads/" + BRANCH).splitlines())
    assert refs.get("refs/heads/main") == head, "GitHub main differs from HEAD"
    dev = refs["refs/heads/" + BRANCH]
    if dev != head:
        git("merge-base", "--is-ancestor", dev, head)
    print("GitHub main", head, "includes", dev)

def compare_files(base):
    def check(file):
        path = file.relative_to(DIST).as_posix()
        url = base + ("" if path == "index.html" else path)
        with urlopen(Request(url, headers={"Cache-Control": "no-cache"}), timeout=40) as r:
            assert r.status == 200 and r.url == url, url
            if path.endswith(".mp4"):
                assert r.headers.get_content_type() == "video/mp4", path
            actual = sha256(r.read()).hexdigest()
        assert actual == sha256(file.read_bytes()).hexdigest(), "Content mismatch " + path
        if file.suffix == ".js":
            print(path, actual)
    files = sorted(f for f in DIST.rglob("*") if f.is_file())
    assert all((DIST / name).is_file() for name in ("index.html", "funnel-v11.mp4", "funnel-v11.vtt", "funnel-v11.png"))
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(check, files))
    print(len(files), "published files match the clean build")

class QuietHTTP(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

@contextmanager
def candidate():
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHTTP, directory=DIST)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield "http://127.0.0.1:%s/" % server.server_port
        finally:
            server.shutdown()

def features(page,button,check):
    # Everything here runs without a wallet, including a fresh quote on a closed strategy.
    expect(page.locator('.split-mini i')).to_have_count(9)
    button("30s practice").click()
    modal=page.locator("dialog[open]")
    modal.get_by_role("button",name="Bid-Ask").click()
    expect(modal.locator(".lab-bars i")).to_have_count(16)
    check("practice")
    button("Simulate entry").click()
    page.get_by_label("Demo price change").fill("22")
    expect(modal.locator(".range-lights")).to_contain_text("0 / 9")
    check("price stress")
    button("Simulate exit").click()
    expect(modal.locator(".lab-exit")).to_contain_text("9 ranges · 1 exit")
    button("Edit in Studio").click()
    expect(button("Bid-Ask")).to_have_attribute("aria-pressed","true")
    button("Curve").click()
    button("Simulator").click()
    page.get_by_label("Scenario price change").fill("-30")
    mix=page.locator(".sim .asset-split")
    expect(mix).to_contain_text("0 GNS")
    page.get_by_label("Scenario price change").fill("30")
    expect(mix).to_contain_text("0 wugnot")
    check("asset composition")
    button("Pools").click()
    page.locator(".directory summary").click()
    expect(page.locator(".pool-list [data-studio=true]")).to_have_count(1)
    page.get_by_label("Find a pool").fill("wugnot")
    page.locator(".pool-list button:enabled:has([data-studio=false])").first.click()
    expect(page.locator(".depth-bars i")).to_have_count(55)
    check("read-only pool")
    button("Studio").click()
    button("Strategy").click()
    page.locator(".chain-import summary").click()
    button("Load preview").click()
    expect(page.locator(".chain-result")).to_contain_text("0.1 wugnot")
    expect(page.locator(".chain-result .strategy-bars span")).to_have_count(3)
    check("strategy preview")
    button("Edit in Studio").click()
    expect(page.locator(".column")).to_have_count(3)
    expect(page.locator(".footnote")).to_contain_text("Funnel v11 · ZapInBlocks")
    check("import")
    print("PASS",page.viewport_size["width"],"px · practice, moving inventory, live pools and on-chain import")

def exercise(browser, base, width):
    page = browser.new_page(viewport={"width": width, "height": 960})
    page.set_default_timeout(35000)
    expect.set_options(timeout=35000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    def inspect(route):
        url = route.request.url.lower()
        if any(pattern in url for pattern in ("broadcast_tx", "broadcasttx", "/send_transaction")):
            errors.append("Broadcast attempted")
            route.abort()
        else:
            route.continue_()
    page.route("**/*", inspect)
    page.add_init_script("""window.walletAccess=0;
        Object.defineProperty(window,'adena',{get(){window.walletAccess++;throw Error('Wallet requested')}})""")
    def button(label):
        return page.get_by_role("button",name=label,exact=True)
    def check(view):
        assert not errors, errors
        assert page.evaluate("window.walletAccess") == 0
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,view)
        assert not re.search(r"Stack Trace|github.com/gnolang/gno|abciError|InsufficientFundsError|lockStorageDeposit",page.locator("body").inner_text()), view
    page.goto(base)
    expect(page.get_by_label("Network",exact=True)).to_have_attribute('value',"Mainnet")
    expect(page.locator(".release-links a").first).to_have_attribute("href","https://"+V11)
    expect(page.locator("#amount")).to_have_value("0.1")
    expect(page.locator(".footnote")).to_contain_text("Funnel v11 · ZapInBlocks")
    expect(page.locator(".column")).to_have_count(16)
    expect(page.locator(".distribution-ranges button")).to_have_count(9)
    expect(page.locator("header .wallet")).to_have_text("Connect Wallet")
    expect(page.locator("header .demo-toggle")).to_have_text("Try Demo")
    expect(page.locator(".column[data-peak=true]")).to_have_count(2)
    page.locator(".picker.token").click()
    expect(page.get_by_role("option")).to_have_count(2)
    expect(page.get_by_role("option",name="wugnot")).to_have_attribute("aria-selected","true")
    page.keyboard.press("Escape")
    expect(page.get_by_role("listbox")).to_have_count(0)
    check("fresh session")
    page.locator("header .demo-toggle").click()
    expect(page.locator(".demo-strategy")).to_have_count(3)
    curve = page.locator(".demo-strategy").first
    curve.locator("summary").click()
    expect(curve.locator(".demo-breakdown tr[data-peak=true]")).to_have_count(1)
    check("sample ranges")
    curve.locator("summary").click()
    page.locator(".demo-withdraw").first.click()
    button("Confirm simulation").click()
    expect(page.locator(".demo-preview")).to_contain_text("No funds moved")
    button("Done").click()
    button("Reset demo").click()
    check("sample portfolio")
    button("Studio").click()
    expect(button("Review mainnet quote")).to_be_enabled()
    assert page.locator(".editor").evaluate("""el => {
        const rect = sel => el.querySelector(sel).getBoundingClientRect()
        return rect('.bandline').top - rect('.guidance').bottom < 25
    }""")
    # The preview remains mounted on refresh. No stale order can be reviewed.
    page.locator(".footnote button").click()
    expect(page.locator(".estimate-view")).to_be_visible()
    expect(button("Review mainnet quote")).to_be_disabled()
    expect(page.locator(".ticket")).not_to_contain_text("This address")
    button("Review mainnet quote").click()
    dialog=page.locator("dialog[open]")
    expect(dialog).to_contain_text("Funnel v11")
    expect(dialog.locator(".review-flow")).to_contain_text("9 ranges · 1 transaction")
    assert "NFT" not in dialog.inner_text()
    transaction = dialog.locator(".review-folds > details").first
    transaction.locator("summary").first.click()
    expect(transaction).to_contain_text("9 new NFTs")
    transaction.locator("summary").first.click()
    expect(dialog).to_contain_text(re.compile("Simulation passed|cannot cover the network storage deposit|GNOT short for simulation"))
    dialog.locator(".review-folds > details").last.locator("summary").click()
    expect(dialog.locator(".review-folds")).to_contain_text("14,33,60,88,100,88,60,33,14")
    dialog.locator(".review-folds > details").last.locator("summary").click()
    print(width,"Mainnet",dialog.locator("[role=alert],[role=status]").all_inner_texts())
    check("mainnet review")
    dialog.get_by_role("button",name="Preview on Onyx",exact=True).click()
    expect(page.get_by_label("Network",exact=True)).to_have_attribute('value',"Onyx")
    expect(page.locator("#amount")).to_have_value("0.1")
    expect(page.locator(".column")).to_have_count(16)
    button("Simulate only").click()
    expect(dialog).to_contain_text("Simulation passed")
    expect(dialog.locator(".review-flow")).to_contain_text("9 ranges · 1 transaction")
    expect(dialog.locator(".cost-total")).to_contain_text("GNOT")
    check("Onyx simulation")
    button("Close").click()
    button("Proof").click()
    button("Verify receipts").click()
    expect(page.locator(".proofHistory [role=status]")).to_contain_text("8 of 8 matched")
    expect(page.locator(".accuracy-score")).to_contain_text("6 of 6")
    expect(page.locator(".strategy-accuracy table, .strategy-accuracy [download]")).to_have_count(0)
    expect(page.locator(".fill-values strong")).to_have_text(["0.053466", "0.217491", "0.099517"])
    expect(page.locator(".fill-balances strong")).to_have_text(["0","0","0"])
    check("Proof")
    button("Copy to Studio").click()
    expect(page.get_by_label("Network",exact=True)).to_have_attribute('value',"Mainnet")
    expect(page.locator("#amount")).to_have_value("0.1")
    expect(page.locator(".column")).to_have_count(3)
    button("Review mainnet quote").click()
    expect(dialog.locator(".review-flow")).to_contain_text("3 ranges · 1 transaction")
    expect(dialog).to_contain_text(re.compile("Simulation passed|cannot cover the network storage deposit|GNOT short for simulation"))
    button("Close").click()
    button("Exit demo").click()
    button("Positions").click()
    expect(page.locator(".portfolio-welcome")).to_be_visible()
    expect(page.locator(".demo-portfolio")).to_have_count(0)
    page.locator("header .wallet").click()
    expect(button("Connect Adena")).to_be_visible()
    page.get_by_label("Public address", exact=True).fill(V11.split("/")[2])
    button("View positions").click()
    expect(page.locator(".sc-status").first).to_have_attribute("data-state","closed")
    expect(page.locator(".demo-portfolio")).to_have_count(0)
    expect(page.locator(".sc-nfts")).not_to_be_visible()
    page.locator(".sc-details > summary").first.click()
    expect(page.locator(".sc-nfts li")).to_have_count(3)
    expect(page.locator(".closed-nft")).to_have_count(3)
    expect(page.locator("header .wallet")).to_contain_text("Read only")
    check("Strategy #1")
    page.goto(base+"#demo")
    page.reload()
    expect(page.locator(".demo-strategy")).to_have_count(3)
    check("direct demo")
    button("Exit demo").click()
    expect(page.locator(".portfolio-welcome")).to_be_visible()
    page.goto(base+"#strategy=0.1000.20-80-20")
    expect(page.get_by_label("Network",exact=True)).to_have_attribute('value',"Onyx")
    expect(page.locator("#amount")).to_have_value("2")
    expect(page.locator(".column")).to_have_count(3)
    check("legacy strategy")
    page.goto(base+"#strategy=v2.Mainnet.123456.0.1000.20-80-20")
    expect(page.get_by_label("Network",exact=True)).to_have_attribute('value',"Mainnet")
    expect(page.locator("#amount")).to_have_value("0.123456")
    check("shared strategy")
    page.goto(base+"#proof")
    expect(button("Copy to Studio")).to_be_visible()
    check("direct proof")
    button("Studio").click()
    page.goto(base)
    page.reload()
    features(page,button,check)
    page.close()
    print("PASS",width,"px · live quotes, Onyx simulation, 8 receipts, tracking, shared links, zero wallet calls")

def run(base):
    compare_files(base)
    opts={}
    if os.getenv("HTTPS_PROXY"):
        opts["proxy"]={"server":os.environ["HTTPS_PROXY"],"bypass":"localhost,127.0.0.1"}
    with sync_playwright() as app:
        browser=app.chromium.launch(executable_path=None if os.getenv("GITHUB_ACTIONS") else shutil.which("chromium"),**opts)
        for width in (390,1440):
            exercise(browser,base,width)
        browser.close()

if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Assertions must be enabled")
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--published", action="store_true")
    args=parser.parse_args()
    if args.published:
        verify_source()
        subprocess.run(["npm","run","build"],check=True,cwd=WEB)
        run(PUBLIC)
        verify_source()
    else:
        with candidate() as root:
            run(root)
