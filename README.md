# Funnel

**One token in, one GnoSwap position out.**

Funnel is a Gno realm that zaps a single GRC20 token into a GnoSwap
concentrated-liquidity position in one transaction. It pulls your token, swaps
exactly the share your price range needs, mints the position NFT **to your
wallet**, and refunds whatever the position does not take. Funnel holds no
funds between transactions.

Built for the Gnome Tavern hackathon on Gno.land.

## Why

GnoSwap is where people actually use Gno.land mainnet: its staker, router,
GNS and wugnot realms carry most of the chain's user transactions. Providing
liquidity there from one token is a chore:

| Without Funnel | With Funnel |
| --- | --- |
| Approve the router, swap part of the token | Approve Funnel once per token |
| Work out how much to swap for your range | `ZapIn` (one signature) |
| Convert a price band to ticks aligned to the pool's spacing | |
| Approve the pool for token0, approve it for token1 | |
| Mint the position, collect the leftovers yourself | |

Mainnet only lets three governance addresses use `MsgRun`, so ordinary users
cannot script these steps into one transaction themselves. A realm can.

Wrapping GNOT is still a separate step: `wugnot.Deposit` asserts an origin
call, so no realm can wrap GNOT on your behalf. If you already hold wugnot or
GNS, a zap is one signature.

## Use it

Everything works from gnoweb with a wallet such as Adena, or with `gnokey`.

1. **Hold the token.** For GNOT, call `gno.land/r/gnoland/wugnot.Deposit` with GNOT attached.
2. **Approve Funnel** for that token, once: `wugnot.Approve(<funnel address>, <amount>)` or
   `gns.Approve(...)`. The home page shows Funnel's address and one-click links.
3. **Quote and zap.** Open the realm's quote page, enter the token, amount, fee tier and
   range. It reads the pool now and shows a ZapIn form filled with the quote, including
   the tick you were quoted (`refTick`). Submit it.

```
gnokey maketx call -pkgpath gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v2 -func ZapIn \
  -args gno.land/r/gnoland/wugnot.wugnot  `# tokenIn` \
  -args 10000000                          `# amountIn, base units` \
  -args gno.land/r/gnoswap/gns.GNS        `# tokenOther` \
  -args 3000                              `# fee tier (pips)` \
  -args 1000                              `# range: ±10% (0 = full range)` \
  -args 13656                             `# refTick from the quote` \
  -args 100                               `# slippage: 1%` \
  -args 0                                 `# deadline (0 = 5 minutes)` \
  -gas-fee 500000ugnot -gas-wanted 400000000 -broadcast \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>
```

`ZapIn` returns the position id, its liquidity and the two refunds, and emits a
`ZapIn` event with every amount.

## Deployments

| Network | Realm | Math package |
| --- | --- | --- |
| Onyx testnet (`onyx-1`) | [`gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v2`](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v2) | [`gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v2`](https://onyx.testnets.gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v2) |
| Mainnet (`gnoland-1`) | pending GNOT for the deployment | |

Verified zaps on Onyx against the live GnoSwap wugnot/GNS 0.3% pool:

| Tx | Input | Range | Swapped first | Position | Refund |
| --- | --- | --- | --- | --- | --- |
| `bZ8LbqEahXnQXrXt3vS0Td9CXaubJoY26NpLORfPHIw=` (height 1882856, v2) | 5 wugnot | ±5% (ticks 13080 → 14160) | 2.63 wugnot → GNS | #43, owned by the caller | 0.18 GNS |
| `xnMbCblvpsQNKPmeN77KlLuzkBbH2nD1mfvl+Em0EH0=` (height 1882807, v1) | 10 wugnot | ±10% (ticks 12600 → 14640) | 5.19 wugnot → 20.23 GNS | #41, owned by the caller | 0.38 GNS |
| `9i2XeV+uNLDgDyRSnJLb/26B62QJxEX+9pE2mJzEWEI=` (height 1882814, v1) | 0.384 GNS | full range | 0.193 GNS → wugnot | #42, owned by the caller | none |

After each zap Funnel's own wugnot and GNS balances are zero. Guards checked on the same
pool: a ZapIn signed against a stale tick reverts with `pool moved from tick 13000 to 13642,
beyond 100 bps`, and one above the caller's balance reverts with `insufficient balance`.

v2 brackets the tick search analytically; a ±5% zap used 257M gas against 338M for a ±10%
zap on v1.

## How it works

```
caller ──approve──▶ token
caller ──ZapIn────▶ funnel
                      ├─ MakePlan: read pool tick + sqrtPrice, range ticks, swap share
                      ├─ price guard: |tick − refTick| ≤ slippage (1 tick = 1 bp)
                      ├─ TransferFrom(caller → funnel, amountIn)
                      ├─ router.ExactInSwapRoute(share)   minOut = quote at refTick − slippage
                      ├─ position.Mint(..., mintTo = caller)
                      └─ refund leftovers of both tokens to caller, reset approvals
```

The math is in a separate pure package, `zapmath`, so any realm can import it.

- **Range ticks.** A band of ±r around the current price becomes tick offsets with
  `1.0001^d ≥ 1 + r` (upper) and `1.0001^d ≥ 1/(1 − r)` (lower). The offset is found by a
  binary search on GnoSwap's own `TickMathGetSqrtRatioAtTick`, bracketed first with
  `10000·x/(1+x) ≤ d ≤ 10001·x` (x = ratio − 1), then rounded outward to the pool's tick
  spacing. `rangeBps = 0` gives the full range.
- **Swap share.** With the range's token values for one unit of liquidity, v0 (token0 side,
  priced in token1) and v1, and the total fee f (pool fee + router fee):
  token0 input X → swap `X·v1 / (v1 + v0·(1−f))`;
  token1 input Y → swap `Y·v0 / (v0 + v1·(1−f))`.
  Out-of-range positions need only one token, so the share is 0 or everything.
- **Integer only.** Everything is Q64.96 fixed point on GnoSwap's `uint256`, with
  `MulDiv` rounding stated in the code.
- **Protection.** The caller signs against the tick they were quoted. ZapIn reverts if the
  pool has moved more than the slippage setting, and the swap's minimum output is the quote
  at that tick minus the slippage.
- **No custody.** Funnel measures its balances before and after, so it only ever moves the
  caller's own tokens, and it zeroes the router and pool allowances it set.

## Tests

```
cd gno
gno test ./...
```

`zapmath` tests cover tick offsets against a reference full-range search, minimality, tick
spacing rounding (including negative ticks), full and clipped ranges, in-range and
out-of-range swap shares, a check that the computed swap leaves under 0.01% dust at a fixed
price, quote math and slippage. The realm tests cover the render helpers and routes.
End-to-end behaviour is verified with the real transactions above.

## Limits

- Price impact is not modelled in the swap share; the position takes what fits and the rest is
  refunded. On deep pools the refund is small; on the thin testnet pool it was 1.9% of one side.
- GNOT must be wrapped first (see above).
- Gas: a banded zap uses about 0.26 billion gas units (about 0.26 GNOT at the minimum gas price), most of it inside GnoSwap's swap and mint, plus GnoSwap's storage deposit for the new position.
- Unaudited. Use amounts you can afford to lose.

## Layout

```
gno/p/zapmath   pure math package: ticks, ranges, swap share, quotes
gno/r/funnel    the realm: ZapIn, MakePlan, Render (home + quote page with a ZapIn form)
```

Funnel is an independent project. It is not run or endorsed by Gno.land or GnoSwap.
