import unittest

from test_receipts import field
from verify_v11 import (FUNNEL, SPENDER, W, X, Y, CREATOR, activation, costs,
                        package_hash, verify_calls)


def call(path, name, *args):
    body = field(1, CREATOR.encode()) + field(4, path.encode()) + field(5, name.encode())
    return {1: b'/vm.m_call', 2: body + b''.join(field(6, a.encode()) for a in args)}


class VerifyV11Tests(unittest.TestCase):
    def test_package_activation(self):
        content = package_hash()
        self.assertEqual(content, '6570227e0d22fd5b819834a2a7e56ea306880d441b2680210e07145308222445')
        body = field(2, FUNNEL.encode()) + field(3, content.encode()) + bytes([32, 40])
        msg = {1: b'/vm.m_enable_pkg', 2: body}
        event = {'@type': '/tm.StorageDepositEvent', 'pkg_path': FUNNEL,
                 'fee_delta': '15877600ugnot', 'bytes_delta': '158776'}
        self.assertEqual(activation([msg], [event])['approved_height'], 20)
        with self.assertRaises(ValueError):
            activation([msg], [{**event, 'fee_delta': '100ugnot'}])
        with self.assertRaises(ValueError):
            activation([{**msg, 2: body.replace(content.encode(), b'0'*64)}], [event])
        with self.assertRaises(ValueError):
            activation([msg, msg], [event])

    def test_approvals(self):
        entry = call(FUNNEL, 'ZapInBlocks', X, '100000', Y, '3000', '1000', '1,4,1', '1', '100', '9')
        approve = call(W, 'Approve', SPENDER, '100000')
        row = {'action': 'ZapInBlocks'}
        verify_calls([approve, entry], row)
        for messages in [[entry], [approve, approve, entry],
                         [call(W, 'Approve', SPENDER, '100001'), entry]]:
            with self.assertRaises(ValueError):
                verify_calls(messages, row)

    def test_refunds(self):
        refund = {'@type': '/tm.StorageUnlockEvent', 'fee_refund': '10000ugnot'}
        self.assertEqual(costs([refund, {**refund, 'refund_withheld': True}])['refunded_ugnot'], 10000)
        with self.assertRaises(ValueError):
            costs([{**refund, 'fee_refund': '10000other'}])

    def test_settlement_rejects_changed_refunds_and_residual_allowances(self):
        from verify_v11 import check_transfers

        def event(kind, **values):
            return {'pkg_path': 'gno.land/p/nt/grc20/v0', 'type': kind,
                    'attrs': [{'key': k, 'value': v} for k, v in values.items()]}

        def send(sender, receiver, value):
            return event('Transfer', **{'from': sender, 'to': receiver,
                                        'token': X + '.0000000', 'value': value})

        def approval(value):
            return event('Approval', owner=SPENDER, spender='pool',
                         token=X + '.0000000', value=value)

        events = [send(CREATOR, SPENDER, '100'), approval('100'),
                  send(SPENDER, 'pool', '96'), approval('0'), send(SPENDER, CREATOR, '4')]
        check_transfers(events, {X: -96, Y: 0})
        for changed in (events[:-1], events + [approval('1')],
                        events[:-1] + [send(SPENDER, 'other', '4')]):
            with self.assertRaises(ValueError):
                check_transfers(changed, {X: -96, Y: 0})
