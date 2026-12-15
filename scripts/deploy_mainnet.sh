#!/bin/bash
# Deploy zapmath/v3 and funnel/v7 to gnoland-1 with the hackathon key: same paths and code as Onyx.
# Mainnet GPAS enables a passed package about 1 hour after the deploy.
set -e
export PATH=$PATH:/root/go/bin
ROOT=$(cd $(dirname $0)/.. && pwd); K=${KEYS:-$ROOT/.keys}; ME=g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8
G="-chainid gnoland-1 -remote https://rpc.gno.land:443 -insecure-password-stdin -home $K/gnohome"
gnokey query bank/balances/$ME -remote https://rpc.gno.land:443 | tail -1
cd $ROOT/gno/p/zapmath
grep -q 'zapmath/v3"' gnomod.toml
cat $K/passphrase.txt | gnokey maketx addpkg -pkgdir . -pkgpath gno.land/p/$ME/zapmath/v3 -gas-fee 100000ugnot -gas-wanted 50000000 -broadcast $G hackathon 2>&1 | grep -E "^OK|HASH|HEIGHT|GAS USED|Error|Data"
cd $ROOT/gno/r/funnel
grep -q 'funnel/v7"' gnomod.toml
cat $K/passphrase.txt | gnokey maketx addpkg -pkgdir . -pkgpath gno.land/r/$ME/funnel/v7 -gas-fee 100000ugnot -gas-wanted 90000000 -broadcast $G hackathon 2>&1 | grep -E "^OK|HASH|HEIGHT|GAS USED|Error|Data"
gnokey query bank/balances/$ME -remote https://rpc.gno.land:443 | tail -1
for p in p/$ME/zapmath/v3 r/$ME/funnel/v7; do gnokey query vm/qpkgmeta_json -data gno.land/$p -remote https://rpc.gno.land:443 | tail -1; done
