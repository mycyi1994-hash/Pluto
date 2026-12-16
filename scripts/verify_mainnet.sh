#!/bin/bash
# After funnel/v9 is live on gnoland-1: wrap GNOT, approve, ZapIn, then ZapOut, printing tx hashes.
# Usage: verify_mainnet.sh <wrap ugnot, e.g. 2000000>
set -e
export PATH=$PATH:/root/go/bin
S=$(cd $(dirname $0) && pwd)
ROOT=$(cd $(dirname $0)/.. && pwd); K=${KEYS:-$ROOT/.keys}; ME=g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8; R=https://rpc.gno.land
G="-chainid gnoland-1 -remote $R:443 -insecure-password-stdin -home $K/gnohome"
VER=${VER:-v9}; F=gno.land/r/$ME/funnel/$VER; W=gno.land/r/gnoland/wugnot.wugnot; GNS=gno.land/r/gnoswap/gns.GNS
AMT=${1:-2000000}
FA=$(python3 $S/ev.py $R $F 'Address()' | grep -o 'g1[a-z0-9]*'); echo funnel $FA
tx() { cat $K/passphrase.txt | gnokey maketx call "$@" -broadcast $G hackathon 2>&1 | grep -E "^OK|HASH|HEIGHT|GAS USED|Data:" | head -5; }
tx -pkgpath gno.land/r/gnoland/wugnot -func Deposit -send ${AMT}ugnot -gas-fee 30000ugnot -gas-wanted 30000000
tx -pkgpath gno.land/r/gnoland/wugnot -func Approve -args $FA -args 1000000000000 -gas-fee 30000ugnot -gas-wanted 30000000
tx -pkgpath gno.land/r/gnoswap/gns -func Approve -args $FA -args 1000000000000 -gas-fee 30000ugnot -gas-wanted 30000000
T=$(python3 $S/ev.py $R $F "MakePlan(\"$W\", $AMT, \"$GNS\", 3000, 1000).CurrentTick" | grep -o '[0-9-]*' | head -1); echo tick $T
tx -pkgpath $F -func ZapIn -args $W -args $AMT -args $GNS -args 3000 -args 1000 -args $T -args 100 -args 0 -gas-fee 500000ugnot -gas-wanted 450000000
python3 $S/ev.py $R $F "PositionsOf(\"$ME\")"
