# Funnel

**Split one token across GnoSwap price ranges. Save the allocation on Gno.land and exit the positions together.**

**[Judge's guide (5 min)](JUDGE.md)** · [Mainnet v11](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · [Strategy #1](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1) · [On-chain source](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11$source) · [Onyx v11](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · [Receipts and costs](docs/V11.md) · [API](docs/API.md) · [Security](SECURITY.md)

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

### Liquidity Studio

[Studio](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/) · [Proof](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#proof) · [100-second walkthrough](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/funnel-v11.mp4) · [Verification commands](web/README.md#verification)

Studio opens disconnected on Mainnet. [Try Demo](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#demo) shows three sample strategies. Withdraw a strategy in the local simulation and reset it without a wallet. Open **Studio** in demo mode for unsigned quotes against the public team address. The walkthrough shows the earlier read-only interface.

[Positions](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#positions) groups your Funnel ranges by v11 strategy. **Connect Wallet** uses Adena. A public address is view-only. **Withdraw all** reviews the remaining ranges together and shows each approval in the details. The contracts are unaudited. Approving a Mainnet transaction in Adena spends real funds.

The editor starts at 0.1 wugnot with 16 drawing blocks mapped to nine ranges. Open **Proof** to verify two v11 and six historical v9 transactions against mainnet RPC. **Copy to Studio** restores the three-range example for a fresh quote. The [cross-realm integration test](docs/REALM_TEST.md) exercises both directions in a local VM. The [v9 guide](docs/V9.md) preserves the earlier Studio workflow.

![One token, three ranges, one exit](web/public/funnel-v11.png)

## Why

Providing concentrated liquidity on GnoSwap requires several coordinated operations.

| Without Funnel | With Funnel |
| --- | --- |
| Approve the router, swap part of the token, work out how much to swap for the range, convert a % band into ticks on the pool's spacing, approve the pool twice, mint, collect leftovers | `ZapIn` (one call with a sufficient token allowance) |
| Decrease liquidity, collect, approve the router, swap one side back | `ZapOut` (one signature after approving the NFT) |
| All of the above, back to back, when the price leaves your range | `Rebalance` (one signature after approving the NFT) |
| Collect fees, swap them into the range's ratio, approve the pool twice, increase liquidity | `Compound` (one signature after approving the NFT) |
| Split one deposit across several ranges: one plan, one swap and one mint per range, then remember how it was split | `ZapInBlocks` (one call with a sufficient token allowance). The split is saved as a strategy anyone can read and requote |
| Exit several positions one by one, selling the other token each time | `ZapOutMany` (one call after approving each NFT). The other token is sold once for the whole group |

Mainnet restricts `MsgRun` to governance addresses. Funnel lets an ordinary account call the whole sequence through its public realm interface.

Wrapping GNOT is still a separate step: `wugnot.Deposit` asserts an origin
call, so no realm can wrap GNOT on your behalf.

## Use v11 on mainnet

Start without a wallet. These reads change nothing and cost nothing:

```sh
gnokey query vm/qeval -remote https://rpc.gno.land:443 \
  -data 'gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11.GetStrategy(1)'
gnokey query vm/qeval -remote https://rpc.gno.land:443 \
  -data 'gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11.MakeBlockPlan("gno.land/r/gnoland/wugnot.wugnot",100000,"gno.land/r/gnoswap/gns.GNS",3000,1000,"1,4,1")'
```

The first prints strategy #1 (owner, band, weights, ticks, NFT IDs). The second prices the same 1 / 4 / 1 split at today's pool price. The [planner page](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:blocks?asset=wugnot&amount=100000&range=1000&weights=1,4,1) shows the same plan with filled forms.

To execute, approve the Funnel v11 address `g1wmtukq7qfc2pkcwx6n9pny9slevn7pxq0dcvgz` (also returned by `Address()`) for the exact amount, then call. Each broadcast spends real funds. Set `REF_TICK` to the tick from a fresh plan and `EXPIRY` to a Unix time a few minutes ahead. The gas and deposit limits below are what the [recorded run](docs/V11.md) fitted within (ZapInBlocks used 490M gas and locked 4.56 GNOT of storage; ZapOutMany used 369M gas).

```sh
F=gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11
NET="-chainid gnoland-1 -remote https://rpc.gno.land:443 -broadcast"

# 1. Allow Funnel to take exactly 0.1 wugnot
gnokey maketx call -pkgpath gno.land/r/gnoland/wugnot -func Approve \
  -args g1wmtukq7qfc2pkcwx6n9pny9slevn7pxq0dcvgz -args 100000 \
  -gas-fee 100000ugnot -gas-wanted 50000000 $NET <key>

# 2. Split it 1 / 4 / 1 across ±10% (returns strategy ID, NFT IDs, swap, refunds)
gnokey maketx call -pkgpath $F -func ZapInBlocks \
  -args gno.land/r/gnoland/wugnot.wugnot -args 100000 -args gno.land/r/gnoswap/gns.GNS \
  -args 3000 -args 1000 -args 1,4,1 -args "${REF_TICK:?fresh tick}" -args 100 -args "${EXPIRY:?unix time}" \
  -gas-fee 600000ugnot -gas-wanted 600000000 -max-deposit 5000000ugnot $NET <key>

# 3. Later: approve each NFT, then exit the group into wugnot
for id in ${IDS:?your NFT IDs}; do
  gnokey maketx call -pkgpath gno.land/r/gnoswap/gnft -func Approve \
    -args g1wmtukq7qfc2pkcwx6n9pny9slevn7pxq0dcvgz -args $id \
    -gas-fee 100000ugnot -gas-wanted 50000000 $NET <key>
done
gnokey maketx call -pkgpath $F -func ZapOutMany \
  -args "$(echo $IDS | tr ' ' ,)" -args gno.land/r/gnoland/wugnot.wugnot \
  -args "${REF_TICK:?fresh tick}" -args 100 -args "${EXPIRY:?unix time}" \
  -gas-fee 450000ugnot -gas-wanted 450000000 -max-deposit 1000000ugnot $NET <key>
```

The recorded run sent the approvals and the call as one batch, so it took one signature each way. Separate commands, as above, take one signature each. Arguments, return values and failure conditions for all seven write calls are in [API.md](docs/API.md).

### From another realm

Every action is a crossing function whose caller is `cur.Previous()`. A realm that calls `funnel.ZapInBlocks(cross(cur), ...)` is the caller: it needs its own tokens and approvals, and it receives the NFTs and refunds. Reads need nothing: [strategyreader](gno/r/strategyreader/reader.gno) imports v11, reads a saved strategy and requotes it at the current price. The math package `zapmath` has no dependency on Funnel and can be imported on its own.


## Deployments

| Network | Realm | Math package |
| --- | --- | --- |
| Mainnet (`gnoland-1`) | [v11](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · published [2349714](https://rpc.gno.land/tx?hash=0x9e734ec5f44148b31af930a021098f572a68ce5664b8588a41a7ec84136cb5be) · activated [2350637](https://rpc.gno.land/tx?hash=0xfa1d0668a1d7e8093947b4957c75b3332dc23c52fbe187910cf9fabf789c4bde) | [zapmath/v3](https://gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3) |
| Mainnet (`gnoland-1`) | [`gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9`](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9): deployed (tx `jgap+HLz/7DGhFBZj7khIZZGcm9vzFleGJMB5Lf0QyU=`, height 2324394), passed GPAS review, **live** | [`gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3`](https://gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3): deployed (tx `wSxlcmMpyK1NtewLaaA+7dvvESszPJe7zgfAckz4v2o=`, height 2324393), passed GPAS |
| Onyx (`onyx-1`) | [v11](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · [receipts](docs/evidence/onyx-v11.json) | [zapmath/v3](https://onyx.testnets.gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3) |
| Onyx testnet (`onyx-1`) | [`gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9`](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9) | [`gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3`](https://onyx.testnets.gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3) |

## Earlier releases

Mainnet v9 (`funnel/v9`) stays live and unchanged. Its gnoweb app, `gnokey` examples, pinned-source check and the v1–v9 transaction receipts moved to [docs/V9.md](docs/V9.md).

## How Funnel compares

[docs/COMPARISON.md](docs/COMPARISON.md) has the details and sources. In short:

- **On Gno.land.** The GnoSwap pool, position and router realms that Funnel calls have no single-token entry. `position.Mint` takes both token amounts. Funnel adds that entry without changing GnoSwap.
- **Elsewhere.** Single-token zaps exist on EVM chains (for example KyberSwap Zap). Vault managers such as Arrakis and Gamma hold the position and issue shares. Funnel never holds the position: the NFT is minted to the caller. What is new is where the logic lives. Mainnet restricts `MsgRun`, so the batch has to be a realm. The realm is also the interface (gnoweb forms) and the record (strategies other realms import).
- **The math.** Splitting the token 50:50 before minting left 3.47% of a 2 wugnot deposit unused at the strategy #1 ticks. Funnel's fee-aware split leaves none in the same model. The real v9 mainnet ZapIn refunded 0.000013 GNS.

## Roadmap

Dated plans are in [docs/ROADMAP.md](docs/ROADMAP.md). The next contract version adds a caller-set minimum total payout on exit before any other change.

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
- The six historical v9 mainnet receipts used 247,131,243 to 367,352,220 gas per transaction. At the reference minimum rate this corresponds to about 0.247–0.367 GNOT, excluding storage deposits. Future costs depend on state and transaction settings.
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
