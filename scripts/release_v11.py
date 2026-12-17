"""Check, simulate, publish or verify one pinned Funnel package using Gno 1.9.0."""
import argparse
from base64 import b64decode
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ROOT / 'gno/r/funnel'
MANIFEST = ROOT / 'scripts/funnel-v11.sha256'
CREATOR = 'g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8'
SPENDER = 'g1wmtukq7qfc2pkcwx6n9pny9slevn7pxq0dcvgz'
FUNNEL = f'gno.land/r/{CREATOR}/funnel/v11'
MATH = f'gno.land/p/{CREATOR}/zapmath/v3'
MATH_SHA = '24fa144d0368f1da3fa795345c9f9689547615eed7af522ce708814c556f07b5'
# Onyx /funnel/v10 is already live at 1902999. Never overwrite or attest it as this release.
TARGETS = {
    'mainnet': ('https://rpc.gno.land', 'gnoland-1', FUNNEL, 2324393),
    'onyx': ('https://rpc.onyx.testnets.gno.land', 'onyx-1', FUNNEL, 1883189),
}
CAP, FEE, GAS = 15_900_000, 200_000, 190_000_000


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sources(path):
    require(path in {v[2] for v in TARGETS.values()}, 'Unknown release path')
    files = {}
    for line in MANIFEST.read_text().splitlines():
        digest, name = line.split('  ')
        require(re.fullmatch(r'[a-z]+\.gno|gnomod\.toml', name) and name not in files,
                'Unexpected or duplicate source file')
        src = SOURCES / name
        require(not src.is_symlink(), 'Refusing symlink')
        raw = src.read_bytes()
        require(sha256(raw).hexdigest() == digest, f'Unreviewed change in {name}')
        files[name] = raw
    available = {p.name for p in SOURCES.glob('*.gno') if not p.name.endswith('_test.gno')}
    require(set(files) == available | {'gnomod.toml'}, 'Source inventory changed')
    module = files['gnomod.toml']
    require(module.startswith(f'module = "{FUNNEL}"\n'.encode()), 'Wrong module path')

    return files


def query(node, endpoint, data=''):
    url = node + '/abci_query?path=%22' + endpoint + '%22&data=0x' + data.encode().hex()
    with urlopen(url, timeout=25) as res:
        body = json.load(res)['result']['response']['ResponseBase']
    require(not body.get('Error') and body.get('Data'), 'Query failed: ' + endpoint)
    return b64decode(body['Data'], validate=True)


def metadata(node, path):
    info = json.loads(query(node, 'vm/qpkgmeta_json', path))
    require(info['path'] == path, 'Unexpected path from node')
    return info


def check_dependency(node, height):
    info = metadata(node, MATH)
    require(info['status'] == 'live' and info['creator'] == CREATOR and info['height'] == height,
            'Published zapmath/v3 metadata differs')
    require(sha256(query(node, 'vm/qfile', MATH + '/zapmath.gno')).hexdigest() == MATH_SHA,
            'Unexpected zapmath/v3 code')


def check_live(node, path, info, files):
    require(info['status'] == 'live' and info['creator'] == CREATOR and info['height'] > 0
            and info['max_deposit'] == f'{CAP}ugnot', 'Unexpected deployment metadata')
    require(sorted(query(node, 'vm/qfile', path).decode().splitlines()) == sorted(files),
            'Published inventory differs')

    def compare(name):
        data = files[name]
        if name == 'gnomod.toml':
            data += (f'\n[addpkg]\n  creator = "{CREATOR}"\n  height = {info["height"]}\n'
                     f'  max_deposit = "{CAP}ugnot"\n').encode()
        require(data == query(node, 'vm/qfile', path + '/' + name), 'Source mismatch: ' + name)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(compare, files))
    address = query(node, 'vm/qeval', path + '.Address()').decode()
    require(f'"{SPENDER}"' in address, 'Spender mismatch')
    plan = query(node, 'vm/qrender', path + ':blocks?weights=1,4,1')
    require(b'Estimated swap' in plan and b'exec="ZapInBlocks"' in plan, 'Planner smoke test failed')
    print('Live code, creator and planner verified at height', info['height'], address.strip())


def native_balance(node):
    funds = json.loads(query(node, 'bank/balances/' + CREATOR))
    require(isinstance(funds, str), 'Invalid balance response')
    matches = re.findall(r'(?:^|,)([0-9]+)ugnot(?=,|$)', funds)
    require(len(matches) == 1, 'Missing or duplicate GNOT balance')
    return int(matches[0])


def check_charges(node):
    # A governance charge on an inert package is independent of MaxDeposit.
    charge = json.loads(query(node, "params/vm:p:inert_submission_charge"))
    price = json.loads(query(node, "params/vm:p:storage_price"))
    require(charge == "", "Additional package charge detected. Review costs before signing.")
    require(price == "100ugnot", "Storage rate changed. Review costs before signing.")
    print("No inert submission charge. Rate per stored byte:", price)


def ready(info, balance):
    require(info.get('status') == 'absent', 'Path occupied or pending. Do not resubmit.')
    require(balance >= CAP + FEE, 'Insufficient GNOT for deposit ceiling plus fee')


def command(network, directory, home, action):
    require(action in ('simulate', 'publish'), 'Expected an explicit signing action')
    node, chain, path, _ = TARGETS[network]
    # gnokey 1.9 only invokes the simulator with -broadcast=true. -simulate only
    # explicitly selects BroadcastHandler.DryRun. No password is passed here.
    args = ['gnokey', 'maketx', 'addpkg', '-pkgdir', str(directory), '-pkgpath', path,
            '-chainid', chain, '-remote', node + ':443', '-gas-fee', f'{FEE}ugnot',
            '-gas-wanted', str(GAS), '-max-deposit', f'{CAP}ugnot', '-broadcast=true',
            '-simulate', 'only' if action == 'simulate' else 'test']
    if home:
        args += ['-home', str(home)]
    return args + [CREATOR]


def run(network, action, home):
    node, chain, path, height = TARGETS[network]
    files = sources(path)
    print(chain, path, len(files), 'files,', sum(map(len, files.values())), 'bytes', flush=True)
    with urlopen(node + '/status', timeout=25) as res:
        reported = json.load(res)['result']['node_info']['network']
    require(reported == chain, 'Unexpected chain ID')
    check_dependency(node, height)
    info = metadata(node, path)
    print('zapmath/v3 matched. Target status:', info['status'])
    if action == 'verify':
        check_live(node, path, info, files)
        return
    balance = native_balance(node)
    print('Creator:', CREATOR, 'Balance:', balance, 'ugnot')
    print(f'Deposit ceiling {CAP}ugnot, gas fee {FEE}ugnot. No token sends or approvals.')
    if action == 'check' and info['status'] != 'absent':
        print('Do not submit. Use verify after activation.')
        return
    check_charges(node)
    ready(info, balance)
    if action == 'check':
        print('Read-only checks passed. Signed simulation and activation still required.')
        return
    version = subprocess.check_output(['gnokey', 'version'], text=True).strip()
    require(version == 'gnokey version: v1.9.0', 'Use the reviewed gnokey v1.9.0 CLI')
    if action == 'publish' and network == 'mainnet':
        test_node, _, test_path, _ = TARGETS['onyx']
        check_live(test_node, test_path, metadata(test_node, test_path), files)
    if action == 'publish':
        confirm = input(f'To publish one package, type "{chain} {path}": ')
        require(confirm == f'{chain} {path}', 'Cancelled before signing')
        ready(metadata(node, path), native_balance(node))
    check_charges(node)
    with TemporaryDirectory(prefix='funnel-release-') as directory:
        for name, data in files.items():
            (Path(directory) / name).write_bytes(data)
        subprocess.run(command(network, directory, home, action), check=True)
    if action == 'publish':
        print('Status after submission:', metadata(node, path)['status'])
        print('Wait for GPAS activation and run verify before changing any client.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['check', 'simulate', 'publish', 'verify'], nargs='?', default='check')
    parser.add_argument('--network', choices=TARGETS, default='mainnet')
    parser.add_argument('--home', type=Path, help='Local encrypted gnokey keyring directory')
    opts = parser.parse_args()
    try:
        run(opts.network, opts.action, opts.home)
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as exc:
        raise SystemExit(f'Release stopped: {exc}')
