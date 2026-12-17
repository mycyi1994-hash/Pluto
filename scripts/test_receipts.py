"""Synthetic decoder fixtures. They are never published as on-chain evidence."""
import unittest
from base64 import b64encode
from hashlib import sha256

from check_receipts import FUNNEL, read_receipt, round_trip, fields


def field(n, value):
    length = len(value)
    assert length < 16384
    size = [length] if length < 128 else [length % 128 + 128, length // 128]
    return bytes([n * 8 + 2, *size]) + value


def sample(action='ZapInBlocks', ids='1,2,3', path=FUNNEL, caller='abc', height=10):
    entry = action == 'ZapInBlocks'
    args = ['token', '1200', 'other', '3000', '1000', '1,4,1', '0', '100', '0'] if entry else [ids, 'token', '0', '100', '0']
    value = field(1, caller.encode()) + field(4, path.encode()) + field(5, action.encode())
    value += b''.join(field(6, arg.encode()) for arg in args)
    tx = field(1, field(1, b'/vm.m_call') + field(2, value))
    h = sha256(tx).hexdigest()
    data = f'(9 uint64)\n("nfts:{ids}" string)\n(500 int64)\n(1200 int64)\n(0 int64)\n(1 int64)' if entry else '(99 int64)\n(0 int64)'
    return dict(tx=b64encode(tx), hash=h, height=str(height), tx_result={
        'GasUsed': '220', 'ResponseBase': {'Data': b64encode(data.encode())}})


def parse(tx):
    return read_receipt(tx, tx['hash'], FUNNEL)


class ReceiptTests(unittest.TestCase):
    def test_pair(self):
        entry = parse(sample())
        self.assertEqual(round_trip([entry, parse(sample('ZapOutMany', '2,3,1', height=11))]), '9')
        for args in [dict(ids='1,2'), dict(caller='xyz'), dict(height=9)]:
            with self.assertRaisesRegex(ValueError, 'Missing'):
                round_trip([entry, parse(sample('ZapOutMany', **{'height': 12, **args}))])

    def test_reject_false_receipts(self):
        for tx in [sample(path=FUNNEL[:-2]+'9'), sample(ids='1,2,2'), sample(ids='1,2'), sample(action='Mint')]:
            with self.assertRaises(ValueError):
                parse(tx)
        tx = sample()
        with self.assertRaisesRegex(ValueError, 'Hash'):
            read_receipt(tx, '0'*64, FUNNEL)
        tx['tx_result']['ResponseBase']['Error'] = 'reverted'
        with self.assertRaisesRegex(ValueError, 'Failed'):
            parse(tx)

    def test_truncation(self):
        for bad in (b'\x0a\x7fx', b'\x80', b'\x80'*12, b'\x00'):
            with self.assertRaises(ValueError):
                list(fields(bad))
