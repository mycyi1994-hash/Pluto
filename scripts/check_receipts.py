"""Verify public Gno direct-call receipts for a single chain and realm version."""
import argparse
from base64 import b64decode
from hashlib import sha256
import json
import re
from urllib.request import urlopen

from release_v11 import TARGETS, FUNNEL, require

OPERATIONS = {'ZapIn', 'ZapInBlocks', 'ZapOut', 'ZapOutMany', 'AddTo', 'Compound', 'Rebalance'}


def fields(data):
    """Read protobuf varint and length-delimited fields of Tx, Any and MsgCall."""
    pos = 0

    def number():
        nonlocal pos
        value = 0
        for shift in range(0, 70, 7):
            require(pos < len(data), 'Truncated integer')
            byte = data[pos]
            pos += 1
            value |= (byte & 127) << shift
            if byte < 128:
                return value
        raise ValueError('Malformed integer')

    while pos < len(data):
        tag = number()
        require(tag >= 8 and tag % 8 in (0, 2), 'Unexpected protobuf field')
        if tag % 8 == 0:
            yield tag >> 3, number()
        else:
            size = number()
            require(size <= len(data) - pos, 'Truncated bytes')
            yield tag >> 3, data[pos:pos+size]
            pos += size


def digest(value):
    if re.fullmatch(r'(?:0x)?[0-9a-fA-F]{64}', value):
        return value.removeprefix('0x').lower()
    raw = b64decode(value, validate=True)
    require(len(raw) == 32, 'Expected SHA-256')
    return raw.hex()


def read_receipt(payload, expected, path):
    tx = b64decode(payload['tx'], validate=True)
    require(digest(payload['hash']) == expected == sha256(tx).hexdigest(), 'Hash mismatch')
    receipt = payload['tx_result']
    base = receipt['ResponseBase']
    height, gas = int(payload['height']), int(receipt['GasUsed'])
    require(height > 0 and gas > 0 and not base.get('Error'), 'Failed or missing receipt')
    calls = []
    for tag, msg in fields(tx):
        if tag != 1:
            continue
        envelope = dict(fields(msg))
        if envelope[1] != b'/vm.m_call':
            continue
        body = list(fields(envelope[2]))
        call = dict(body)
        if call.get(4) == path.encode():
            calls.append((call[5].decode(), [s.decode() for k, s in body if k == 6], call[1].decode()))
    require(len(calls) == 1, 'Expected one direct call to ' + path)
    action, args, caller = calls[0]
    require(action in OPERATIONS, 'Unexpected action')
    output = b64decode(base['Data'], validate=True).decode().strip()
    require(output, 'Missing execution output')
    result = dict(height=height, gas=gas, tx=expected, action=action, caller=caller, output=output)
    if action == 'ZapInBlocks':
        match = re.search(r'\(([1-9]\d*) uint64\)\s+\("nfts:([\d,]+)" string\)(?:\s+\(\d+ int64\)){4}$', output)
        require(match and len(args) == 9, 'Missing strategy result')
        result['strategy'] = match[1]
        result['ids'] = match[2].split(',')
        weights = args[5].split(',')
        require(len(weights) in (3, 5, 9) and sum(int(w) > 0 for w in weights) == len(result['ids']),
                'Funded range count mismatch')
    if action == 'ZapOutMany':
        require(len(args) == 5 and re.search(r'\(\d+ int64\)\s+\(\d+ int64\)$', output), 'Bad exit')
        result['ids'] = args[0].split(',')
        require(len(result['ids']) >= 2, 'Single exit')
    if 'ids' in result:
        ids = result['ids']
        require(1 <= len(ids) <= 9 and len(set(ids)) == len(ids)
                and all(re.fullmatch('[1-9][0-9]*', x) for x in ids), 'Invalid position IDs')
    if action == 'Compound':
        require(re.search(r'\("[1-9]\d*" string\)\s+\(\d+ int64\)\s+\(\d+ int64\)$', output),
                'No liquidity compounded')
    return result


def round_trip(rows):
    for entry in rows:
        if entry['action'] != 'ZapInBlocks':
            continue
        for exit_row in rows:
            if (exit_row['action'] == 'ZapOutMany' and entry['caller'] == exit_row['caller']
                    and entry['height'] < exit_row['height'] and set(entry['ids']) == set(exit_row['ids'])):
                return entry['strategy']
    raise ValueError('Missing a later exit of exactly the same NFTs by the same caller')


def check(options):
    node, chain, _, _ = TARGETS[options.network]
    path = FUNNEL.rsplit('/', 1)[0] + '/' + options.version
    with urlopen(node + '/status', timeout=20) as res:
        require(json.load(res)['result']['node_info']['network'] == chain, 'Wrong chain')
    hashes = [digest(x) for x in options.hash]
    require(len(hashes) == len(set(hashes)), 'Duplicate transaction')
    rows = []
    for h in hashes:
        with urlopen(node + '/tx?hash=0x' + h, timeout=20) as res:
            rows.append(read_receipt(json.load(res)['result'], h, path))
    if options.require_all:
        missing = OPERATIONS - {r['action'] for r in rows}
        require(not missing, 'Missing calls ' + ', '.join(sorted(missing)))
    report = dict(network=chain, path=path, receipts=rows)
    if options.round_trip or options.require_all:
        report['round_trip_strategy'] = round_trip(rows)
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--network', choices=TARGETS, required=True)
    parser.add_argument('--version', choices=['v9', 'v11'], default='v11')
    parser.add_argument('--round-trip', action='store_true')
    parser.add_argument('--require-all', action='store_true')
    parser.add_argument('hash', nargs='+')
    try:
        check(parser.parse_args())
    except (ValueError, AttributeError, TypeError, KeyError, OSError) as err:
        raise SystemExit('Verification stopped: ' + str(err))
