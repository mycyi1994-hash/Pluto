import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import release_v11 as v


class ReleaseTests(unittest.TestCase):
    def test_sources(self):
        mainnet = v.sources(v.FUNNEL)
        staging = v.sources(v.TARGETS['onyx'][2])
        self.assertEqual(len(mainnet), 12)
        self.assertFalse(any(name.endswith('_test.gno') for name in mainnet))
        self.assertIn(b'/funnel/v11', staging.pop('gnomod.toml'))
        self.assertIn(b'/funnel/v11', mainnet.pop('gnomod.toml'))
        self.assertEqual(staging, mainnet)
        with self.assertRaises(ValueError):
            v.sources(v.FUNNEL.replace('v11', 'v9'))

    def test_changed_files(self):
        with TemporaryDirectory() as tmp, patch.object(v, 'SOURCES', Path(tmp)):
            for src in (v.ROOT / 'gno/r/funnel').glob('*'):
                (Path(tmp) / src.name).write_bytes(src.read_bytes())
            v.sources(v.FUNNEL)
            extra = Path(tmp) / 'extra.gno'
            extra.write_bytes(b'package funnel')
            with self.assertRaisesRegex(ValueError, 'inventory'):
                v.sources(v.FUNNEL)
            (Path(tmp) / 'blocks.gno').write_bytes(b'package different')
            with self.assertRaisesRegex(ValueError, 'Unreviewed'):
                v.sources(v.FUNNEL)

    def test_native_balance(self):
        for raw in (b'"14312100ugnot"', b'"20foo,14312100ugnot,2zzz"'):
            with patch.object(v, 'query', return_value=raw):
                self.assertEqual(v.native_balance('node'), 14312100)
        for raw in (b'"1234ugnot,5678ugnot"', b'"99ugnotplus"', b'123456'):
            with patch.object(v, 'query', return_value=raw), self.assertRaises(ValueError):
                v.native_balance('node')

    def test_budget_and_path(self):
        v.ready({'status': 'absent'}, v.CAP + v.FEE)
        with self.assertRaises(ValueError):
            v.ready({'status': 'absent'}, v.CAP + v.FEE - 1)
        for status in ('live', 'pending', 'rejected', None):
            with self.assertRaises(ValueError):
                v.ready({'status': status}, 100000000)

    def test_exact_signing_command(self):
        for network, (node, chain, path, _) in v.TARGETS.items():
            for action, flag in [('simulate', 'only'), ('publish', 'test')]:
                args = v.command(network, 'release', 'local', action)
                self.assertEqual(args[-1], v.CREATOR)
                self.assertEqual(args[0:3], ['gnokey', 'maketx', 'addpkg'])
                self.assertNotIn('-send', args)
                self.assertNotIn('-insecure-password-stdin', args)
                for opt, value in [('-pkgpath', path), ('-chainid', chain), ('-remote', node + ':443'),
                                   ('-max-deposit', '15900000ugnot'), ('-gas-fee', '200000ugnot'),
                                   ('-simulate', flag)]:
                    self.assertEqual(args[args.index(opt) + 1], value)
            with self.assertRaises(ValueError):
                v.command(network, '', None, 'check')

    def test_verify_cannot_attest_another_package_or_partial_review(self):
        meta = dict(status='live', height=123, creator=v.CREATOR, max_deposit='15900000ugnot')
        files = {'foo.gno': b'package funnel'}
        raw = {v.FUNNEL: b'foo.gno', v.FUNNEL + '/foo.gno': files['foo.gno'],
               v.FUNNEL + '.Address()': f'("{v.SPENDER}" .uverse.address)'.encode(),
               v.FUNNEL + ':blocks?weights=1,4,1': b'Estimated swap <gno-form exec="ZapInBlocks">'}
        with patch.object(v, 'query', lambda node, endpoint, data: raw[data]):
            v.check_live('node', v.FUNNEL, meta, files)
            for delta in [dict(creator='other'), dict(status='pending'), dict(max_deposit='999ugnot')]:
                with self.assertRaises(ValueError):
                    v.check_live('node', v.FUNNEL, {**meta, **delta}, files)
            for name in raw:
                with patch.dict(raw, {name: b'changed'}), self.assertRaises(ValueError):
                    v.check_live('node', v.FUNNEL, meta, files)

    def test_unexpected_package_charge_stops_release(self):
        with patch.object(v, 'query', side_effect=[b'""', b'"100ugnot"']):
            v.check_charges('node')
        for charge, price in [(b'"10000ugnot"', b'"100ugnot"'), (b'""', b'"150ugnot"')]:
            with patch.object(v, 'query', side_effect=[charge, price]), self.assertRaises(ValueError):
                v.check_charges('node')
