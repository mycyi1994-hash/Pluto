import unittest
from unittest.mock import patch

import check_deployment as deployed


class Provenance(unittest.TestCase):
    def setUp(self):
        self.code = b"package fixture\n"
        self.module = b'module = "fixture"\n'
        self.received = {
            "fixture": b"fixture.gno\ngnomod.toml",
            "fixture/fixture.gno": self.code,
            "fixture/gnomod.toml": deployed.expected_module(self.module, 42),
        }

    def check(self):
        def source(command, *args):
            if command == "ls-tree":
                return b"fixture.gno\ngnomod.toml\n"
            return self.module if args[0].endswith("toml") else self.code
        with patch.object(deployed, "git", source), patch.object(
            deployed, "query", lambda _, name: self.received[name]
        ):
            return deployed.verify("test", "fixture", "fixture", 42)

    def test_match(self):
        self.assertEqual(sorted(self.check()), ["fixture.gno", "gnomod.toml"])

    def test_changed_manifest_and_files(self):
        for path in self.received:
            with self.subTest(path=path), patch.dict(self.received, {path: self.received[path] + b"x"}):
                with self.assertRaises(ValueError):
                    self.check()

    def test_different_deployment_height(self):
        self.received["fixture/gnomod.toml"] = deployed.expected_module(self.module, 43)
        with self.assertRaises(ValueError):
            self.check()
