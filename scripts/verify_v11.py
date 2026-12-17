"""Check pinned v11 package and round-trip evidence against public Gno RPCs.

No keys, wallet or broadcast. Inclusion and results rely on the selected RPC.
The package deposit happens at activation and is separate from the submit fee.
"""
import argparse
from base64 import b64decode
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import re
from urllib.request import urlopen

from check_receipts import digest, fields, read_receipt, round_trip
from release_v11 import CAP, CREATOR, FEE, FUNNEL, ROOT, SPENDER, TARGETS, metadata, require, run, sources

W = 'gno.land/r/gnoland/wugnot'
X = W + '.wugnot'
Y = 'gno.land/r/gnoswap/gns.GNS'
NFT = 'gno.land/r/gnoswap/gnft'


def ugnot(coin):
    require(re.fullmatch('[0-9]+ugnot', coin), 'Expected a native amount')
    return int(coin[:-5])


def costs(events):
    locked = refunded = 0
    for event in events or []:
        if event['@type'] == '/tm.StorageDepositEvent':
            locked += ugnot(event['fee_delta'])
        elif event['@type'] == '/tm.StorageUnlockEvent' and not event.get('refund_withheld'):
            refunded += ugnot(event['fee_refund'])
    return dict(locked_ugnot=locked, refunded_ugnot=refunded)


def verify_package(messages, cap):
    require(len(messages) == 1 and messages[0][1] == b'/vm.m_addpkg', 'Unexpected deployment batch')
    msg = dict(fields(messages[0][2]))
    require(msg[1] == CREATOR.encode() and not msg.get(3), 'Wrong publisher or native send')
    require(ugnot(msg[4].decode()) == cap, 'Wrong storage ceiling')
    pkg = list(fields(msg[2]))
    require(dict(pkg)[2] == FUNNEL.encode(), 'Wrong path')
    files = [dict(fields(raw)) for k, raw in pkg if k == 3]
    expected = sources(FUNNEL)
    require(len(files) == len(expected) and {f[1].decode(): f[2] for f in files} == expected,
            'Package source mismatch')


def package_hash():
    # Gno 1.9.0 vm.PackageContentHash. The manifest includes our canonical,
    # unstamped gnomod.toml. Length prefixes count UTF-8 bytes.
    h = sha256()
    for name, data in sorted(sources(FUNNEL).items()):
        for part in (name.encode(), data):
            h.update(str(len(part)).encode() + b':' + part)
    return h.hexdigest()


def activation(messages, events):
    matches = [dict(fields(m[2])) for m in messages if m[1] == b'/vm.m_enable_pkg'
               and dict(fields(m[2]))[2] == FUNNEL.encode()]
    require(len(matches) == 1, 'Missing or ambiguous activation')
    msg = matches[0]
    require(msg[3].decode() == package_hash() and msg[4] > 0 and msg[4] % 2 == 0,
            'Activation references a different package')
    charges = [e for e in events if e.get('pkg_path') == FUNNEL
               and e.get('@type') == '/tm.StorageDepositEvent']
    require(len(charges) == 1, 'Expected a single storage charge for Funnel')
    size = int(charges[0]['bytes_delta'])
    locked = ugnot(charges[0]['fee_delta'])
    require(0 < locked == size * 100 <= CAP, 'Unexpected storage deposit')
    return dict(approved_height=msg[4] // 2, content_hash=msg[3].decode(),
                storage_bytes=size, locked_ugnot=locked)


def verify_calls(messages, row):
    calls = []
    for msg in messages:
        require(msg[1] == b'/vm.m_call', 'Unexpected message type')
        items = list(fields(msg[2]))
        call = dict(items)
        require(call[1] == CREATOR.encode() and not call.get(2), 'Unexpected caller or native send')
        calls.append((call[4].decode(), call[5].decode(), [v.decode() for k, v in items if k == 6]))
    path, action, args = calls[-1]
    require(path == FUNNEL and action == row['action'], 'Wrong final call')
    require(args[-2] == '100' and int(args[-1]) > 0, 'Unexpected price guard or deadline')
    if action == 'ZapInBlocks':
        require(args[:6] == [X, '100000', Y, '3000', '1000', '1,4,1'], 'Wrong deposit settings')
        require(calls[:-1] == [(W, 'Approve', [SPENDER, args[1]])], 'Wrong token allowance')
    else:
        require(action == 'ZapOutMany' and args[1] == X, 'Wrong exit')
        require(calls[:-1] == [(NFT, 'Approve', [SPENDER, i]) for i in row['ids']], 'Wrong NFT approval')


def event_rows(events, package, kind):
    for event in events:
        if event.get('pkg_path') == package and event.get('type') == kind:
            attrs = {a['key']: a['value'] for a in event['attrs']}
            require(len(attrs) == len(event['attrs']), 'Ambiguous event attribute')
            yield attrs


def check_transfers(events, wallet_delta):
    # GRC20 event identifiers append an instance number to the registry key.
    grc20 = 'gno.land/p/nt/grc20/v0'
    assets = {key + '.0000000': key for key in (X, Y)}
    ledger = {who: {X: 0, Y: 0} for who in (SPENDER, CREATOR)}
    for e in event_rows(events, grc20, 'Transfer'):
        if e['from'] not in ledger and e['to'] not in ledger:
            continue
        require(e['token'] in assets and e['value'].isdigit(), 'Unexpected transfer')
        key, amount = assets[e['token']], int(e['value'])
        for who, sign in ((e['from'], -1), (e['to'], 1)):
            if who in ledger:
                ledger[who][key] += sign * amount
    require(ledger[SPENDER] == {X: 0, Y: 0}, 'Funnel token balances changed')
    require(ledger[CREATOR] == wallet_delta, 'Wallet delta disagrees with return values')
    latest = {(e['token'], e['spender']): e['value']
              for e in event_rows(events, grc20, 'Approval') if e['owner'] == SPENDER}
    require(latest and all(v == '0' for v in latest.values()), 'Temporary approval not cleared')


def verify_settlement(events, row):
    """Check these two recorded three-range calls against independent GnoSwap events."""
    entry = row['action'] == 'ZapInBlocks'
    ids = row['ids']
    moves = list(event_rows(events, 'gno.land/r/gnoswap/position/v1',
                            'Mint' if entry else 'DecreaseLiquidity'))
    require([m['lpPositionId'] for m in moves] == ids, 'Position events disagree with NFT list')
    for m in moves:
        require(m['prevRealm'] == FUNNEL and m['poolPath'] == X + ':' + Y + ':3000'
                and int(m['liquidityDelta']) > 0, 'Unexpected liquidity change')
        if entry:
            require(m['mintTo'] == CREATOR and m['positionLiquidity'] == m['liquidityDelta'],
                    'Unexpected mint recipient or liquidity')
        else:
            require(m['positionLiquidity'] == '0', 'Incomplete withdrawal')
    transfers = [e for e in event_rows(events, 'gno.land/p/nt/grc721/v0', 'Transfer')
                 if e['token'] == NFT + '.GNFT.0000000']
    for token in ids:
        owners = [e['to'] for e in transfers if e['tokenId'] == token]
        require(owners and owners[-1] == CREATOR, 'NFT did not return to owner')
        if not entry:
            require(owners == [SPENDER, CREATOR], 'Unexpected NFT transfer sequence')
    swaps = list(event_rows(events, 'gno.land/r/gnoswap/router/v2', 'ExactInSwap'))
    require(len(swaps) == 1 and swaps[0]['prevRealm'] == FUNNEL
            and (swaps[0]['input'], swaps[0]['output']) == ((X, Y) if entry else (Y, X)),
            'Expected one aggregate swap')
    amounts = [int(x) for x in re.findall(r'\((\d+) int64\)', row['output'])]
    if entry:
        sold, received, left_x, left_y = amounts
        require((sold, received) == (int(swaps[0]['resultInputAmount']), int(swaps[0]['resultOutputAmount'])),
                'Swap amounts disagree')
        require(sum(int(m['amount0']) for m in moves) + sold + left_x == 100_000
                and sum(int(m['amount1']) for m in moves) + left_y == received, 'Unreconciled mints')
        check_transfers(events, {X: left_x - 100_000, Y: left_y})
    else:
        paid, dust = amounts
        check_transfers(events, {X: paid, Y: dust})


def inspect(payload, txid, kind):
    raw = b64decode(payload['tx'], validate=True)
    require(digest(payload['hash']) == txid == sha256(raw).hexdigest(), 'Wrong transaction hash')
    result = payload['tx_result']
    base = result['ResponseBase']
    require(not base.get('Error') and int(result['GasUsed']) > 0 and int(payload['height']) > 0,
            'Missing or unsuccessful execution')
    tx = list(fields(raw))
    messages = [dict(fields(v)) for k, v in tx if k == 1]
    fee = ugnot(dict(fields(dict(tx)[2]))[2].decode())
    if kind == 'activate':
        # The approver pays this transaction fee. Do not charge it to the creator.
        return dict(height=int(payload['height']), tx=txid, approver_fee_ugnot=fee,
                    **activation(messages, base.get('Events') or []))
    if kind in ('deploy', 'superseded'):
        cap = CAP if kind == 'deploy' else 13_500_000
        verify_package(messages, cap)
        require(fee == FEE, 'Unexpected deployment fee')
        row = dict(height=int(payload['height']), gas=int(result['GasUsed']), tx=txid, cap_ugnot=cap)
    else:
        row = read_receipt(payload, txid, FUNNEL)
        require(row['action'] == kind and row['caller'] == CREATOR, 'Wrong operation')
        verify_calls(messages, row)
        verify_settlement(base.get('Events') or [], row)
    return dict(**row, fee_ugnot=fee, **costs(base.get('Events')))


def verify(network):
    node, chain, path, _ = TARGETS[network]
    evidence = json.loads((ROOT / 'docs/evidence' / (network + '-v11.json')).read_text())
    require(evidence['network'] == chain and evidence['path'] == path, 'Evidence belongs to another chain')
    run(network, 'verify', None)
    expected = evidence['transactions']
    require(set(expected) in ({'deploy', 'activate', 'ZapInBlocks', 'ZapOutMany'},
                              {'superseded', 'deploy', 'activate', 'ZapInBlocks', 'ZapOutMany'}), 'Incomplete evidence')

    def fetch(kind):
        h = expected[kind]['tx']
        require(re.fullmatch('[0-9a-f]{64}', h), 'Invalid hash')
        with urlopen(node + '/tx?hash=0x' + h, timeout=25) as response:
            row = inspect(json.load(response)['result'], h, kind)
        require(row == expected[kind], 'Changed result for ' + kind)
        return row

    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = dict(zip(expected, pool.map(fetch, expected)))
    height = rows['deploy']['height']
    require(metadata(node, path)['height'] == height == rows['activate']['approved_height'],
            'Approval references a different submission')
    require(height < rows['activate']['height'] < rows['ZapInBlocks']['height'], 'Deployment mismatch')
    if 'superseded' in rows:
        require(rows['superseded']['height'] < height, 'Wrong replacement order')
    strategy = round_trip([rows['ZapInBlocks'], rows['ZapOutMany']])
    print(chain, 'strategy', strategy, 'opened and closed', ', '.join(rows['ZapInBlocks']['ids']))
    for kind, row in rows.items():
        print(kind, row['height'], row['tx'], row.get('locked_ugnot', 0), 'ugnot locked')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--network', choices=TARGETS, default='onyx')
    try:
        verify(parser.parse_args().network)
    except (ValueError, KeyError, OSError) as exc:
        raise SystemExit(f'Verification stopped: {exc}')
