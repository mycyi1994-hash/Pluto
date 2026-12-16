"""Compare public vm/qfile responses byte for byte with the deployed Git revision."""
from base64 import b64decode
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
REVISION = "e15a2ec884d16e3bc03da08ed565560b665ae9d5"
DEPLOYER = "g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8"
PACKAGES = {
    "gno/r/funnel": f"gno.land/r/{DEPLOYER}/funnel/v9",
    "gno/p/zapmath": f"gno.land/p/{DEPLOYER}/zapmath/v3",
}
NODES = {"Mainnet": "https://rpc.gno.land", "Onyx": "https://rpc.onyx.testnets.gno.land"}


# Gno records the publisher and deployment terms after the checked-in module file.
HEIGHTS = {
    "Mainnet": {"gno/r/funnel": 2324394, "gno/p/zapmath": 2324393},
    "Onyx": {"gno/r/funnel": 1890899, "gno/p/zapmath": 1883189},
}


def expected_module(source, height):
    return source + (
        f'\n[addpkg]\n  creator = "{DEPLOYER}"\n  height = {height}\n'
        '  max_deposit = "100000000ugnot"\n'
    ).encode()


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def query(node, path):
    url = node + "/abci_query?path=%22vm/qfile%22&data=0x" + path.encode().hex()
    with urlopen(url, timeout=30) as response:
        base = json.load(response)["result"]["response"]["ResponseBase"]
    if base.get("Error") or not base.get("Data"):
        raise ValueError(f"Missing RPC result for {path}")
    return b64decode(base["Data"], validate=True)


def verify(node, directory, path, height):
    ref = f"{REVISION}:{directory}"
    files = sorted(git("ls-tree", "--name-only", ref).decode().splitlines())
    if sorted(query(node, path).decode().splitlines()) != files:
        raise ValueError(f"File list differs for {path} on {node}")

    def check(name):
        expected = git("show", ref + "/" + name)
        actual = query(node, path + "/" + name)
        if name == "gnomod.toml":
            expected = expected_module(expected, height)
        if expected != actual:
            raise ValueError(f"{node} {path}/{name} differs from {REVISION}")
        return name, sha256(actual).hexdigest()

    with ThreadPoolExecutor(max_workers=4) as workers:
        return dict(workers.map(check, files))


if __name__ == "__main__":
    if subprocess.run(["git", "cat-file", "-e", REVISION], cwd=ROOT, capture_output=True).returncode:
        raise SystemExit("Fetch the pinned revision first with git fetch origin " + REVISION)
    print("Checking Git revision", REVISION)
    for network, rpc in NODES.items():
        for folder, package in PACKAGES.items():
            digests = verify(rpc, folder, package, HEIGHTS[network][folder])
            print(network, package, len(digests), "files matched")
            for name, digest in digests.items():
                print(" ", digest, name)
