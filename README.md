# Funnel

**Split one token across GnoSwap price ranges. Save the allocation on Gno.land and exit the positions together.**

[Mainnet v11](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · [Strategy #1](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1) · [On-chain source](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11$source) · [Onyx v11](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · [Receipts and costs](docs/V11.md) · [API](docs/API.md) · [Security](SECURITY.md)

The deployment wallet supplied 0.1 wugnot to one GnoSwap pool on **gnoland-1**. Funnel made one swap, minted NFTs #1613, #1614, #1615 and recorded the weights on-chain. The same wallet later withdrew all three positions in one transaction. The owner kept the empty NFTs. The strategy can still be copied at a fresh price.

### Verify Funnel v11 in 90 seconds

1. Open [strategy #1](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1). Compare the original tick range and three NFT IDs with the entry at block [2350665](https://rpc.gno.land/tx?hash=0xa733d41e7928e408dc8063e536e389b510afe8e80f564d3842ddb5da917cb967).
2. Select **Copy to planner**. The [planner](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:blocks?asset=wugnot&amount=100000&range=1000&weights=1,4,1) requotes the original 1 / 4 / 1 allocation using today's price. Viewing a quote needs no wallet. Leave the approval and transaction forms untouched.
3. Inspect the group exit at block [2350677](https://rpc.gno.land/tx?hash=0xe7dc06ab55def2e9bfe8f49484767ac68190741918b3fce082259d3510a47568). It paid 0.099517 wugnot. The original NFT IDs now have zero liquidity. The displayed in-range percentage models the original allocation. It does not track the current balance.

```sh
python3 -B scripts/verify_v11.py --network mainnet
```

Example output from the public RPC check

```text
gnoland-1 strategy 1 opened and closed 1613, 1614, 1615
```

The verifier checks [12 pinned files](scripts/funnel-v11.sha256), the activation hash, signed call arguments, approvals, token transfers and GnoSwap position events. The same check accepts `--network onyx`. It trusts RPC for inclusion and execution. No key is required.

### What to inspect

| Question | Evidence | Scope |
| --- | --- | --- |
| Does the deployed code perform the work? | [Entry and exit](docs/evidence/mainnet-v11.json) · [settlement checks](scripts/verify_v11.py) | Two v11 actions verified with funds. Five other write paths are outside this run |
| Can someone try it? | [Native planner](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:blocks?asset=wugnot&amount=100000&range=1000&weights=1,4,1) and [strategy view](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1) | Reading and copying need no signature. Approvals and execution spend funds |
| What is specific to Gno? | [Strategy record](gno/r/funnel/strategy.gno) · [reader realm example](gno/r/strategyreader/reader.gno) | Another realm can read the stored recipe and request a new plan. The reader example is local |
| Can a reviewer reproduce it? | [Per-NFT amounts and network costs](docs/V11.md) · [API and commands](docs/API.md) | Same source on Onyx and mainnet. The testnet has its own IDs and receipts |

Gno.land restricts mainnet `MsgRun`. Funnel puts swap sizing, minting, refunds and ownership checks into a public realm call. In this run, the entry batched one token approval and one call. The exit batched three NFT approvals and one call. A different wallet may prompt separately. The mainnet entry and exit cost 0.948000 GNOT in fees plus 4.799000 GNOT in net storage deposits. This small test demonstrates execution, with no claim of lower fees or profitable returns. The contracts are unaudited.

### Historical v9 Studio and single-range examples

The [public Studio](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/), [six historical receipts](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#proof) and [98-second film](docs/demo/funnel-judge-tour.mp4) cover v9. Its Blocks mode builds a direct GnoSwap batch. The **v11** transaction evidence above comes from the realm itself. For v11 calls and approval addresses use the [current API guide](docs/API.md). Older addresses and CLI examples below belong to prior releases.

### Verify the release

The deployed [v9 realm source](https://github.com/mycyi1994-hash/Pluto/tree/e15a2ec884d16e3bc03da08ed565560b665ae9d5/gno/r/funnel) and [v3 math package](https://github.com/mycyi1994-hash/Pluto/tree/e15a2ec884d16e3bc03da08ed565560b665ae9d5/gno/p/zapmath) are pinned independently of the development branch. On 17 December 2026, both public nodes returned all eight Gno files byte-for-byte as committed. The two module files per network also matched after accounting for their recorded publisher, height and deposit cap. [See the SHA-256 records](docs/evidence/deployment.txt).

- Run `python3 scripts/check_deployment.py` in a full checkout to repeat the read-only source comparison. In a shallow checkout fetch the pinned revision first using `git fetch origin e15a2ec884d16e3bc03da08ed565560b665ae9d5`.
- Run `cd web && npm ci && npm run test:mainnet` with Node 24 to verify the six historical transactions, simulate a single v9 deposit and a nine-range GnoSwap batch, reconcile token totals and sample pool depth. Neither command requires a key.
- [Review workflow and handoffs](docs/REVIEW.md)

### Native Gno app on v9

Funnel is a Gno realm that makes GnoSwap concentrated liquidity a one-call
affair:

| You have | Call | You get |
| --- | --- | --- |
| One token | `ZapIn` | A position NFT in your wallet, leftovers refunded |
| A position | `ZapOut` | The one token you choose, and the empty NFT back |
| A position that drifted out of range | `Rebalance` | A new position around today's price, earned fees reinvested |
| A position earning fees | `Compound` / `AddTo` | The same position, bigger: its fees (and one more token) added back |

Funnel holds no funds between transactions. Everything works from gnoweb with a
wallet such as Adena (forms on the realm's own pages), or from `gnokey`.

**Try the native app on [mainnet](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9)** · [Onyx testnet](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9) ·
[a quote](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9:quote?in=gno.land%2Fr%2Fgnoland%2Fwugnot.wugnot&other=gno.land%2Fr%2Fgnoswap%2Fgns.GNS&amount=10000000&fee=3000&range=1000) ·
[a wallet](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9:wallet?addr=g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8) ·
[source](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9$source)

![Funnel home page on gnoweb](docs/images/home.png)

**Native demo video:** [`docs/demo/funnel-demo.mp4`](docs/demo/funnel-demo.mp4) (3.5 minutes, narrated, recorded on v9).

Built for the Gnome Tavern hackathon on Gno.land.

## Why

Providing concentrated liquidity on GnoSwap requires several coordinated operations.

| Without Funnel | With Funnel |
| --- | --- |
| Approve the router, swap part of the token, work out how much to swap for the range, convert a % band into ticks on the pool's spacing, approve the pool twice, mint, collect leftovers | `ZapIn` (one call with a sufficient token allowance) |
| Decrease liquidity, collect, approve the router, swap one side back | `ZapOut` (one signature after approving the NFT) |
| All of the above, back to back, when the price leaves your range | `Rebalance` (one signature after approving the NFT) |
| Collect fees, swap them into the range's ratio, approve the pool twice, increase liquidity | `Compound` (one signature after approving the NFT) |

Mainnet restricts `MsgRun` to governance addresses. Funnel lets an ordinary account call the whole sequence through its public realm interface.

Wrapping GNOT is still a separate step: `wugnot.Deposit` asserts an origin
call, so no realm can wrap GNOT on your behalf.

## Use the v9 examples

The realm's pages do the work: each one reads the pool live and renders a form
already filled with the numbers, including the tick you were quoted.

| Page | Path | What it does |
| --- | --- | --- |
| Home | `funnel/v9` | How it works, one-click approval links, forms for every action, live activity |
| Quote | `:quote?in=&other=&amount=&fee=&range=` | ZapIn plan (ticks, swap, kept amount) and a prefilled `ZapIn` form |
| Wallet | `:wallet?addr=` | Every position Funnel minted for a wallet: in range or not, worth now, exit and rebalance links |
| Exit | `:exit?id=&out=` | Single-token payout estimate, NFT approval status, prefilled `ZapOut` form |
| Rebalance | `:rebalance?id=&range=` | New ticks, the one swap needed, prefilled `Rebalance` form |
| Compound | `:compound?id=` | Position state, NFT approval status, prefilled `Compound` and `AddTo` forms |

### Zap in

1. Hold the token. For GNOT, call `gno.land/r/gnoland/wugnot.Deposit` with GNOT attached.
2. Check the token allowance. If needed, use `wugnot.Approve(<funnel address>, <amount>)` or `gns.Approve(...)`. **The v9 gnoweb links prefill a large amount.** Replace it with your exact deposit in base units and confirm the recipient. For 2 wugnot use `2000000`.
3. Open the quote page and review the prefilled form. For the Onyx CLI examples below, set `REF_TICK` to the tick in your latest quote and `POSITION_ID` to an active, unstaked NFT you own. Replace `<key>` with your local account name. Each broadcast may spend funds. Refresh the tick before each call.

```
gnokey maketx call -pkgpath gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9 -func ZapIn \
  -args gno.land/r/gnoland/wugnot.wugnot  `# tokenIn` \
  -args 4000000                           `# amountIn, base units` \
  -args gno.land/r/gnoswap/gns.GNS        `# tokenOther` \
  -args 3000                              `# fee tier (pips)` \
  -args 1000                              `# range: ±10% (0 = full range)` \
  -args "${REF_TICK:?refresh the quote}"                             `# refTick from the quote` \
  -args 100                               `# slippage: 1%` \
  -args 0                                 `# deadline (0 = 5 minutes)` \
  -gas-fee 500000ugnot -gas-wanted 450000000 -broadcast \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>
```

![Quote page with a prefilled ZapIn form](docs/images/quote.png)

### Zap out and rebalance

Approve each NFT with `gno.land/r/gnoswap/gnft.Approve(<funnel address>, <id>)` before the operation. Choose one action per position. Both actions empty the original NFT.

```
gnokey maketx call -pkgpath gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9 -func ZapOut \
  -args "${POSITION_ID:?set an active NFT ID}" -args gno.land/r/gnoswap/gns.GNS -args "${REF_TICK:?refresh the quote}" -args 100 -args 0 \
  -gas-fee 500000ugnot -gas-wanted 450000000 -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>

gnokey maketx call -pkgpath gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9 -func Rebalance \
  -args "${POSITION_ID:?set an active NFT ID}" -args 300 -args "${REF_TICK:?refresh the quote}" -args 100 -args 0 \
  -gas-fee 500000ugnot -gas-wanted 450000000 -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>
```

Arguments: position id, then the token you want back (`ZapOut`) or the new band in
bps (`Rebalance`, 300 = ±3%, 0 = full range), then `refTick`, slippage in bps and
deadline. Only the NFT's owner can call them; a staked position must be unstaked first.

| Wallet | Rebalance | Exit |
| --- | --- | --- |
| ![Wallet page](docs/images/wallet.png) | ![Rebalance page](docs/images/rebalance.png) | ![Exit page](docs/images/exit.png) |

### Compound and add

`Compound` collects a position's swap fees and adds them back into **the same
position** (same NFT, same range). `AddTo` does the same and also zaps one more
token into it. Funnel takes the NFT only inside the call, collects the fees as its
owner, swaps the mix into the range's ratio with the two-token formula, calls
`IncreaseLiquidity`, hands the NFT back and refunds what the range could not take.
Approve the individual NFT before each call. A transfer consumes this approval. For AddTo, also check the allowance for the deposit token.

```
gnokey maketx call -pkgpath gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9 -func Compound \
  -args "${POSITION_ID:?set an active NFT ID}" -args "${REF_TICK:?refresh the quote}" -args 100 -args 0 \
  -gas-fee 500000ugnot -gas-wanted 450000000 -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>

gnokey maketx call -pkgpath gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9 -func AddTo \
  -args "${POSITION_ID:?set an active NFT ID}" -args gno.land/r/gnoland/wugnot.wugnot -args 2000000 -args "${REF_TICK:?refresh the quote}" -args 100 -args 0 \
  -gas-fee 500000ugnot -gas-wanted 450000000 -broadcast -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>
```

![Compound page with prefilled Compound and AddTo forms](docs/images/compound.png)

### From another realm

Every action is a crossing function whose caller is `cur.Previous()`, so another
realm can zap for itself (`funnel.ZapIn(cross(cur), ...)` after approving Funnel),
and the read-only `MakePlan`, `MakeExitPlan`, `MakeRebalancePlan`, `MakeCompoundPlan` and
`PositionsOf` can be called by anyone. The math package `zapmath` has no
dependency on Funnel and can be imported on its own.

## Deployments

| Network | Realm | Math package |
| --- | --- | --- |
| Mainnet (`gnoland-1`) | [v11](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · published [2349714](https://rpc.gno.land/tx?hash=0x9e734ec5f44148b31af930a021098f572a68ce5664b8588a41a7ec84136cb5be) · activated [2350637](https://rpc.gno.land/tx?hash=0xfa1d0668a1d7e8093947b4957c75b3332dc23c52fbe187910cf9fabf789c4bde) | [zapmath/v3](https://gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3) |
| Onyx (`onyx-1`) | [v11](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · [receipts](docs/evidence/onyx-v11.json) | [zapmath/v3](https://onyx.testnets.gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3) |
| Onyx testnet (`onyx-1`) | [`gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9`](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9) | [`gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3`](https://onyx.testnets.gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3) |
| Mainnet (`gnoland-1`) | [`gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9`](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9): deployed (tx `jgap+HLz/7DGhFBZj7khIZZGcm9vzFleGJMB5Lf0QyU=`, height 2324394), passed GPAS review, **live** | [`gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3`](https://gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3): deployed (tx `wSxlcmMpyK1NtewLaaA+7dvvESszPJe7zgfAckz4v2o=`, height 2324393), passed GPAS |

Mainnet v9 uses the same code as Onyx v9 (git commit `e15a2ec`, deployed by `scripts/deploy_mainnet.sh`). Mainnet GPAS sent it to manual
review; it was approved and went live on 2026-12-16.

Funnel v9's Onyx address (approve this one on Onyx): `g1qcha9v2kvszu46qpacmhtm0sxzch00rmflq9dk`.
The default Studio build uses v9 on Onyx and mainnet. Package paths are permanent. v9 adds
`Compound` and `AddTo` to v8. v8 was v7 plus two hardening fixes from a final review: calls that carry native GNOT are rejected (GNOT
sent with a call could otherwise be left in the realm), and error text shown on the planning
pages is rendered as inline code, so a crafted link cannot inject markdown or a fake link.

### Verified on mainnet

Historical v9 transactions on `gnoland-1` against GnoSwap's wugnot/GNS 0.3% pool. After them Funnel's
wugnot and GNS balances were zero and each NFT was returned to the owner. Exits left the NFTs empty.

| Tx | Call | Result | Gas |
| --- | --- | --- | --- |
| `EHNRT2zDf9CrjMt6LedLnkkglYmHKl3wy1C9A6n/B8I=` (height 2327177) | ZapIn 2 wugnot, ±10% | position **#1604** minted to the caller (ticks 13020 → 15060); refund 0 wugnot / 0.000013 GNS | 331M |
| `rNC8bPZPaiHzRDkyAi1oRt/QlAU/dsy88tYoPyHcCXg=` (height 2327182) | ZapOut #1604 → wugnot | **1.990688 wugnot** paid out; exit page estimated 1.990682 | 275M |
| `/xiQmJYyO8EoWSbwUwLU5bf32G8sW5ea/0GlXhKc3qs=` (height 2327359) | ZapIn 3 wugnot, ±10% | position **#1605**, liquidity 60,845,589 | 332M |
| `39RrFwXZx2TYJpaDd3u97qDuRNZ8gkxeKoDZcWWtXGw=` (height 2327368) | AddTo #1605, 1 wugnot | liquidity of #1605 grew by 20,281,862 in place; NFT returned | 301M |
| `HoXY/uYRcd8bnu17U3za10coDVINeXrmKTPqCv0QZUY=` (height 2327370) | Rebalance #1605 → ±3% | new position **#1606** (ticks 13740 → 14400), liquidity 246,477,939, refund 0 / 0 | 367M |
| `+Ive/lxFBjQ8WqJ8sZWq77TD5CKB4txm71X1+YCJLJM=` (height 2327409) | ZapOut #1606 → wugnot | **3.981376 wugnot** paid out; exit page estimated 3.981366 | 247M |
| (reverted, height 2327400) | Compound #1606 | `funnel: position #1606 has no fees to compound yet`: the pool holds 4.5×10¹⁵ liquidity, so a test position's share of 22 wugnot of swaps rounds to zero fees. The guard reverts before anything moves; Compound itself is verified on Onyx below. | 137M |

### Verified on Onyx

Real transactions against the live GnoSwap wugnot/GNS 0.3% pool. After every call
Funnel's own wugnot and GNS balances were zero and every NFT was back with its owner.

**v9 (current):**

| Tx | Call | Result | Gas |
| --- | --- | --- | --- |
| `t2Se+s1ji5px9XDMclQLuLxxbmOT/FkfdR4vEvMa4/Q=` (height 1890921) | ZapIn 10 wugnot, ±10% | position #51, liquidity 190,932,059; refund 0.368338 GNS | 308M |
| `XOTVrehU+qJxl/RFKI9Vl5NvZdO8X2WC4KJmnSeru9c=` (height 1890928) | Compound #51 (after two router swaps through the pool) | fees 0.000088 wugnot + 0.000293 GNS collected and added back: liquidity +3,086, same NFT; refund 0.000002 wugnot | 249M |
| `zUWMRVkXKvzwPSrNDE8lAj84R2APLJssWvhYDYin2D8=` (height 1890933) | AddTo #51, 2 wugnot | liquidity +38,459,661 (now 229,394,806); refund 0.015878 GNS | 250M |
| Compound without approving the NFT | approval guard | reverts with `approve Funnel (g1qcha9v…) for position NFT #51 first` | |

The fees are small because the test position earned them from two of our own swaps; the
point is that collection, the ratio swap and `IncreaseLiquidity` ran in one call on the same NFT.

**v8:**

| Tx | Call | Result | Gas |
| --- | --- | --- | --- |
| `jOimTijWfHM2ulb+5BezgmdGU6jzSyjeDGMlZxhqb38=` (height 1884477) | ZapIn 3 wugnot, ±10% | position #50 minted to the caller | 278M |
| `jf+yhMaJ2RFn12Pbg6ko+xsasyi8Aqs3u6+Lan6Cc48=` (height 1884481) | ZapOut #50 → GNS | **11.638493 GNS** paid out; exit page estimated 11.639206 (0.006% off) | 223M |
| ZapIn with `-send 1ugnot` | native-coin guard | reverts with `funnel: do not send native coins; wrap GNOT into wugnot first` | |

**v7 (same swap, mint and exit code as v8):**

| Tx | Call | Result | Gas |
| --- | --- | --- | --- |
| `DpNSor4kED7yEGkw7KMfHUtc54R4u0kakvc6wkt4m/E=` (height 1884152) | ZapIn 4 wugnot, ±10% | position #48 minted to the caller; swapped 2.099977 wugnot; used 1.900023 wugnot + 8.11657 GNS; refund 0.060265 GNS | 278M |
| `sHKE7AXX/qrh2dGplbJgg6wzOhoFVOrjwuPIp/dCOzA=` (height 1884158) | Rebalance #48 → ±3% | position #49 (ticks 13320 → 13980); one swap of 0.634476 GNS; used 2.057768 wugnot + 7.482093 GNS; refund 0.003767 wugnot, 0 GNS | 312M |
| `5+lPVZNqU3hfk/8H0mHoEp3V9CklD/Y0zLV3Q6sAgpo=` (height 1884159) | ZapOut #47 → GNS | **14.870822 GNS** paid out; exit page estimated 14.871584 (0.005% off) | 233M |

**Earlier versions, same code paths:**

| Tx | Call | Result |
| --- | --- | --- |
| `z0kYMF6H6iOAoOVSPDsRckmWobIooQMmkwsxPA2vkjM=` (1884010, v6) | ZapIn 15 GNS, ±10% (token1 input) | position #46 |
| `R0D5JPBwq3e8eJT4Zb+aw7qHTs4vINCahopaGxAHSTs=` (1884017, v6) | Rebalance #46 → ±3% | position #47; refund 0.003591 wugnot, 0 GNS |
| `FK/rvZxGsyvgrWhOM9eXz+1NaqeZ1T+62jM3LlWaV+E=` (1884023, v6) | ZapOut #43 → wugnot | 4.931295 wugnot; estimated 4.931541 |
| `ZntlBvvtoNSfFInu3LKdEgs+fW+eTDxz66B7odoN4LY=` (1883050, v4) | ZapOut #45 → GNS | 19.28539 GNS; estimated 19.287402 |
| `P6xssbS2JjO92+eigF5HANEbeVzxaCWMNkkqXh6BAJo=` (1883020, v3) | ZapOut #44 → wugnot | 5.93716 wugnot; estimated 5.938031 |
| `bZ8LbqEahXnQXrXt3vS0Td9CXaubJoY26NpLORfPHIw=` (1882856, v2) | ZapIn 5 wugnot, ±5% | position #43 |
| `xnMbCblvpsQNKPmeN77KlLuzkBbH2nD1mfvl+Em0EH0=` (1882807, v1) | ZapIn 10 wugnot, ±10% | position #41, 0.38 GNS refunded |
| `9i2XeV+uNLDgDyRSnJLb/26B62QJxEX+9pE2mJzEWEI=` (1882814, v1) | ZapIn 0.384 GNS, full range | position #42, nothing left over |

Guards, checked on the same pool:

- a call signed against a stale tick reverts with `pool moved from tick 13000 to 13642, beyond 100 bps`;
- a ZapIn above the caller's balance reverts with `insufficient balance`;
- ZapOut or Rebalance of someone else's position reverts with `position #1 is owned by g1semyl…, not the caller`;
- before the NFT approval they revert with `approve Funnel (…) for position NFT #45 first`;
- Rebalance of an emptied position reverts with `position #46 has no liquidity`;
- Compound before the NFT approval reverts with `approve Funnel (…) for position NFT #51 first` (v9);
- any call that carries native GNOT reverts (v8), so GNOT can never be stranded in Funnel;
- a planning page opened with a crafted token key shows the error as inline code, never as a link (v8).

## How it works

```
ZapIn      caller ──approve token──▶ funnel
             ├─ MakePlan: pool tick + sqrtPrice → range ticks → swap share
             ├─ guard: |tick − refTick| ≤ slippage (1 tick = 1 bp)
             ├─ TransferFrom(caller → funnel)
             ├─ router.ExactInSwapRoute(share)        minOut = quote at refTick − slippage
             ├─ position.Mint(..., mintTo = caller)
             └─ refund both tokens, reset allowances

ZapOut /   caller ──gnft.Approve(funnel, id)──▶ funnel
Rebalance    ├─ checks: caller owns the NFT, Funnel is approved, price guard
             ├─ gnft.TransferFrom(caller → funnel)
             ├─ position.DecreaseLiquidity(all)      principal + uncollected fees to funnel
             ├─ gnft.TransferFrom(funnel → caller)   the NFT goes straight back
             ├─ ZapOut:    sell the other side, pay out one token
             └─ Rebalance: SwapAmountPair → one swap → position.Mint(new band) → refund

Compound / caller ──gnft.Approve(funnel, id)──▶ funnel
AddTo        ├─ same checks; AddTo also pulls the extra token from the caller
             ├─ gnft.TransferFrom(caller → funnel)
             ├─ position.CollectFee(id)              fees paid to the owner: funnel
             ├─ SwapAmountPair(fees + extra) → one swap into the range's ratio
             ├─ position.IncreaseLiquidity(id)       same NFT, same range
             ├─ gnft.TransferFrom(funnel → caller)
             └─ refund both tokens, reset allowances
```

The math is in a separate pure package, `zapmath`, so any realm can import it.

- **Range ticks.** A band of ±r around the current price becomes tick offsets with
  `1.0001^d ≥ 1 + r` (upper) and `1.0001^d ≥ 1/(1 − r)` (lower). The offset is found by a
  binary search on GnoSwap's own `TickMathGetSqrtRatioAtTick`, bracketed first with
  `10000·x/(1+x) ≤ d ≤ 10001·x` (x = ratio − 1), then rounded outward to the pool's tick
  spacing. `rangeBps = 0` gives the full range.
- **Swap share, one token.** With the range's token values for one unit of liquidity, v0
  (token0 side, priced in token1) and v1, and the total fee f (pool fee + router fee):
  token0 input X → swap `X·v1 / (v1 + v0·(1−f))`; token1 input Y → swap `Y·v0 / (v0 + v1·(1−f))`.
- **Swap share, two tokens** (`SwapAmountPair`, used by Rebalance, Compound and AddTo). With x the token0
  holding valued in token1 and y the token1 holding: if `v1·x > v0·y`, sell token0 worth
  `(v1·x − v0·y) / (v1 + v0·(1−f))`, otherwise sell token1 `(v0·y − v1·x) / (v0 + v1·(1−f))`.
  With one side zero it reduces to the one-token formula; ranges outside the price sell
  everything of the side the range does not need.
- **Exit estimate.** The principal is priced with GnoSwap's `GetAmountsForLiquidity` at the
  current price and the sale with the same fee-inclusive quote. On the transactions above the
  estimate was within 0.015%.
- **Integer only.** Everything is Q64.96 fixed point on GnoSwap's `uint256`.
- **Protection.** Every action takes the tick the user was quoted and reverts if the pool has
  moved more than the slippage setting; every swap's minimum output is the quote at that tick
  minus the slippage.
- **No custody.** Funnel measures its balances before and after, so it only ever moves the
  caller's own tokens, and it zeroes the router and pool allowances it set. During ZapOut,
  Rebalance, Compound and AddTo it holds the NFT only between two calls in the same transaction.

## Tests

```
cd gno
gno test ./...
```

`zapmath` tests cover tick offsets against a reference full-range search, minimality, tick
spacing rounding (including negative ticks), full and clipped ranges, in-range and
out-of-range swap shares, dust checks (the computed swap leaves under 0.01% unused at a fixed
price, for one-token and lopsided two-token inputs), agreement between `SwapAmountPair` and
`SwapAmount`, quote math and slippage. The realm tests cover the render helpers, amount
formatting, pool-path parsing, position tracking and every route. End-to-end behaviour is
verified with the real transactions above.

## Limits

- Price impact is not modelled in the swap share; the position takes what fits and the rest is
  refunded. On the thin testnet pool that was 0.7% of one side for the v7 ZapIn (0.060265 of
  8.18 GNS) and 0.18% for the Rebalance; deeper mainnet pools leave less.
- GNOT must be wrapped first (see above). GNS staking rewards are not touched: unstake and claim
  before ZapOut or Rebalance.
- Uncollected swap fees are paid out (ZapOut) or reinvested (Rebalance), net of GnoSwap's
  withdrawal fee; the estimates leave them out.
- The six mainnet receipts used 247,131,243 to 367,352,220 gas per transaction. At the reference minimum rate this corresponds to about 0.247–0.367 GNOT, excluding storage deposits. Future costs depend on state and transaction settings.
- Unaudited. Use amounts you can afford to lose.

## A note for Gno builders: GPAS review queue

While building this we found what sends a package to GPAS's "in review queue" instead of an
automatic verdict. A package whose `Render` path runs a function that contains both a deferred
`recover()` and a direct `panic(...)` call waits for manual review (our probes:
`gpasprobe/probeb`, `probeg`, `probeh` on Onyx). The same function present but never run by
`Render`, or a recovering function without its own `panic`, passes in seconds
(`probee`, `probei`). Funnel v5 was queued, v6 (the wallet row rewritten with explicit errors)
passed. If your package is stuck, check `Render` for that pattern.

## Layout

The [v11 source manifest](scripts/funnel-v11.sha256) lists eleven Gno files and one module file. Unit tests are excluded from deployment.

| Path | Responsibility |
| --- | --- |
| `gno/p/zapmath/` | Shared integer tick and quote math |
| `gno/r/funnel/gnomod.toml` | v11 module identity |
| `funnel.gno`, `liquidity.gno` | Single entry, quote, approvals, accounting, liquidity and settlement checks |
| `blocks.gno`, `strategy.gno` | Integer budget splits, aggregate swap, range funding, mint checks and strategy index |
| `zapout.gno`, `rebalance.gno`, `compound.gno` | Single and group exits, replacement, compounding and top-ups |
| `render.gno`, `design.gno`, `pages.gno`, `catalog.gno` | Routing, native UI helpers, forms, strategy lookup and copying |
| `gno/r/strategyreader/` | Local integration example |
| `web/`, `docs/`, `scripts/` | Studio, release evidence and verification tools |

Funnel is independent of Gno.land and GnoSwap.
