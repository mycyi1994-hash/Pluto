#!/bin/bash
# Deploy zapmath/v3 and funnel/v8 to gnoland-1 with the hackathon key: same paths and code as Onyx.
# Mainnet GPAS enables a passed package about 1 hour after the deploy.
# The code comes from git commit $REF (default: the funnel/v8 code verified on Onyx), not the
# working tree, so unfinished work on the branch never reaches mainnet.
# Usage: deploy_mainnet.sh            -> zapmath/v3 + funnel/v8 from 8b82268
#        REF=<commit> VER=v9 deploy_mainnet.sh   -> a later verified version
set -e
export PATH=$PATH:/root/go/bin
ROOT=$(cd $(dirname $0)/.. && pwd); K=${KEYS:-$ROOT/.keys}; REF=${REF:-8b82268}; VER=${VER:-v8}
SRC=$(mktemp -d); git -C $ROOT archive $REF gno | tar -x -C $SRC; echo "deploying funnel/$VER from $REF"; ME=g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8
G="-chainid gnoland-1 -remote https://rpc.gno.land:443 -insecure-password-stdin -home $K/gnohome"
gnokey query bank/balances/$ME -remote https://rpc.gno.land:443 | tail -1
cd $SRC/gno/p/zapmath
grep -q 'zapmath/v3"' gnomod.toml
cat $K/passphrase.txt | gnokey maketx addpkg -pkgdir . -pkgpath gno.land/p/$ME/zapmath/v3 -gas-fee 100000ugnot -gas-wanted 50000000 -broadcast $G hackathon 2>&1 | grep -E "^OK|HASH|HEIGHT|GAS USED|Error|Data"
cd $SRC/gno/r/funnel
grep -q "funnel/$VER\"" gnomod.toml
cat $K/passphrase.txt | gnokey maketx addpkg -pkgdir . -pkgpath gno.land/r/$ME/funnel/$VER -gas-fee 100000ugnot -gas-wanted 90000000 -broadcast $G hackathon 2>&1 | grep -E "^OK|HASH|HEIGHT|GAS USED|Error|Data"
gnokey query bank/balances/$ME -remote https://rpc.gno.land:443 | tail -1
for p in p/$ME/zapmath/v3 r/$ME/funnel/$VER; do gnokey query vm/qpkgmeta_json -data gno.land/$p -remote https://rpc.gno.land:443 | tail -1; done
