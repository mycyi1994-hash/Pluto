# Funnel v11 · call reference

[Source on Gno.land](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11$source) · [Transaction evidence](V11.md) · [Security model](../SECURITY.md)

A person with wugnot or GNS can split one deposit across multiple GnoSwap price ranges. The resulting strategy ID identifies a **recipe**. It confers no authority over the position NFTs. The wallet that owns each NFT controls that position.

## Read a strategy without a wallet

From a checkout with Python 3.10 or newer, this first command checks the mainnet package and receipts. The other two query the contract directly. They use only public RPC.

```sh
python3 -B scripts/verify_v11.py --network mainnet
PYTHONPATH=scripts python3 -B - <<'PY'
from release_v11 import FUNNEL, TARGETS, query
rpc = TARGETS['mainnet'][0]
print(query(rpc, 'vm/qeval', FUNNEL + '.GetStrategy(1)').decode())
print(query(rpc, 'vm/qrender', FUNNEL + ':blocks?amount=100000&range=1000&weights=1,4,1').decode())
PY
```

The first read returns the original owner, mint height, band, weights, ticks and NFT IDs. The second returns a fresh plan at the current pool price. The two prices need not match.

## Write interface

Each function takes an implicit crossing realm first. In the table, **guard** expands to the final three arguments in order, `refTick int32`, `slippageBps int64`, `deadline int64`. Use a fresh signed tick, 0–1,000 basis points and a Unix timestamp in seconds. A non-positive deadline becomes five minutes after execution starts. Prefer an explicit expiry. The tick guard limits absolute tick movement. A swap minimum and the mint utilization test protect different quantities.

| Call and ordered arguments before guard | Returns | Check before use |
| --- | --- | --- |
| [ZapIn](../gno/r/funnel/funnel.gno) (tokenIn, amountIn, tokenOther, fee, rangeBps) | Position ID, liquidity string, refunds in pool order | Positive amount, exact token approval, valid range and pool |
| [ZapInBlocks](../gno/r/funnel/strategy.gno) (tokenIn, amountIn, tokenOther, fee, rangeBps, weights) | Strategy ID, tagged NFT list, actual swap input and output, both refunds | wugnot/GNS at 3,000 fee pips. Three, five or nine weights. Outer ticks must match the quote |
| [ZapOut](../gno/r/funnel/zapout.gno) (positionId, tokenOut) | Payout, other-token dust | Own and approve one funded, unstaked NFT. Choose a pool token |
| [ZapOutMany](../gno/r/funnel/zapout.gno) (positionIds, tokenOut) | Aggregate payout, other-token dust | Two to nine distinct NFTs in the same pool. Each needs approval. Repeated IDs, foreign ownership or a closed position abort the group |
| [Rebalance](../gno/r/funnel/rebalance.gno) (positionId, rangeBps) | Replacement ID, new liquidity string, both refunds | Approve the old NFT. Its liquidity moves to a new NFT |
| [Compound](../gno/r/funnel/compound.gno) (positionId) | Added liquidity string, both refunds | Approve the NFT. Check accrued fees against execution costs. A dust return can add no liquidity |
| [AddTo](../gno/r/funnel/compound.gno) (positionId, tokenIn, amountIn) | Added liquidity string, both refunds | Approve the NFT and a positive amount of one token in its pool |

Token identifiers are registry strings. Amounts are integer base units (`int64`). Each of these tokens has six decimals. IDs are `uint64` or a comma-separated decimal string for group exit. Fee is `uint32` in millionths. The band is in basis points. Zero selects the full range. Strategy weights use decimal integers from 0 to 100 with no leading zeros. A zero weight skips a range. At least one must be positive.

## Inspect the arguments

These examples use the mainnet v11 path. They only **print** the argument lists. The transaction [receipts](V11.md) show the approvals, actual amounts and gas for a particular run. If using gnokey, its call arguments follow the same order. A single-call command assumes prior approval. The recorded transactions included approvals in each batch.

```sh
path=gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11
w=gno.land/r/gnoland/wugnot.wugnot
g=gno.land/r/gnoswap/gns.GNS
echo gnokey maketx call -chainid gnoland-1 -remote https://rpc.gno.land:443 \
  -pkgpath "$path" -func ZapInBlocks -args "$w" -args 100000 -args "$g" \
  -args 3000 -args 1000 -args 1,4,1 -args FRESH_TICK -args 100 -args EXPIRY
echo gnokey maketx call -chainid gnoland-1 -remote https://rpc.gno.land:443 \
  -pkgpath "$path" -func ZapOutMany -args OWN_OPEN_IDS -args "$w" \
  -args FRESH_TICK -args 100 -args EXPIRY
```

For actual execution use the native [planner](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:blocks?amount=100000&range=1000&weights=1,4,1). Review the spender returned by `Address()`, use current data and reserve native GNOT for both fees and storage. Exit through an open strategy's **Exit original positions** form. Previously closed demo IDs cannot be reused.

## Query interface

| Read | Interpretation |
| --- | --- |
| `MakePlan(tokenIn, amountIn, tokenOther, fee, rangeBps)` | Pool, ticks, swap size and single-range quote |
| `MakeBlockPlan(tokenIn, amount, other, fee, band, weights)` | Per-range budgets, total sale, spot estimate and dry router output. This quote alone establishes no execution rights |
| `StrategyCount()` and `GetStrategy(id)` | IDs start at 1. An unknown ID fails. Saved allocations keep the original amount, weights, owner, ticks and minted IDs |
| `PositionsOf(user)` | Mint history for this realm. Check the current NFT owner and liquidity separately |
| `MakeExitPlan(positionId, tokenOut)` | Principal estimate, token for sale, quoted output and current approval |
| `MakeRebalancePlan(positionId, rangeBps)` and `MakeCompoundPlan(positionId)` | Proposed range or reinvestment plan for an existing position |
| `Address()` | Contract address to use for approvals on the chosen chain |
| `TotalZaps()`, `TotalExits()`, `TotalRebalances()`, `TotalCompounds()`, `UniqueUsers()` | Activity counters. A block entry increments zaps once. A group exit increments exits once. Compounds include additions. Addresses may include the publisher |
| `Render(path)` | Home, pools, quote, wallet, compound, exit, rebalance, blocks, strategies and strategy views |

For a read-only integration, see [strategyreader](../gno/r/strategyreader/reader.gno). A calling realm that executes a write becomes the immediate caller. It must provide its own funds and approvals and will receive NFTs and refunds itself.
