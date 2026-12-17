# Funnel: a judge's guide

Funnel turns one token into a GnoSwap liquidity strategy. You draw the shape over 16 blocks and Funnel maps it to up to 9 price ranges. One transaction makes one swap and mints every position to your wallet. One more call exits them all.

Nothing below needs a wallet or a key.

## 1. Try it (1 minute)

Open [Studio](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/) and choose demo mode (read-only).

1. Pick **Custom** and drag the 16 blocks into any shape.
2. The strategy card shows how the 16 blocks merge into 9 on-chain ranges ("16 blocks → 9 ranges · 1 transaction"). It also shows the exact swap and each range's token mix.
3. Open **Breakdown**, then **Compare**, and move the price to see how your shape ranks against Spot, Curve and Bid-Ask.

The same plan is also a native gnoweb page: [planner, 1:4:1 over ±10%](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:blocks?asset=wugnot&amount=100000&range=1000&weights=1,4,1).

## 2. See it ran on mainnet (1 minute)

Open [Strategy #1](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1) on gnoland-1.

| Step | Block | Result |
| --- | --- | --- |
| ZapInBlocks | [2350665](https://rpc.gno.land/tx?hash=0xa733d41e7928e408dc8063e536e389b510afe8e80f564d3842ddb5da917cb967) | 0.1 wugnot, weights 1:4:1, ±10%. One swap minted NFTs #1613, #1614 and #1615 to the caller. Refunds were zero. |
| ZapOutMany | [2350677](https://rpc.gno.land/tx?hash=0xe7dc06ab55def2e9bfe8f49484767ac68190741918b3fce082259d3510a47568) | All three positions closed in one call. It paid 0.099517 wugnot, and the owner kept the empty NFTs. |

All six quoted amounts (swap in and out, two refunds, exit payout, exit remainder) matched the receipts exactly. The [Proof page](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#proof) shows this. Press **Verify receipts** to re-check every row against mainnet RPC.

## 3. Verify it yourself (2 minutes)

```sh
python3 -B scripts/verify_v11.py --network mainnet
# gnoland-1 strategy 1 opened and closed 1613, 1614, 1615
```

The verifier checks the following against public RPC:
- the 12 pinned source files and the activation hash
- the signed call arguments and approvals
- the token transfers and the GnoSwap position events

To confirm this repository is the deployed code:

```sh
cd gno/r/funnel && sha256sum -c ../../../scripts/funnel-v11.sha256
```

You can also read the same plan straight from the chain:

```sh
gnokey query vm/qeval -remote https://rpc.gno.land:443 \
  -data 'gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11.MakeBlockPlan("gno.land/r/gnoland/wugnot.wugnot",100000,"gno.land/r/gnoswap/gns.GNS",3000,1000,"1,4,1")'
```

## 4. Where to read the code

| What | Where |
| --- | --- |
| Range ticks and fee-aware swap share, integer Q64.96 | [`zapmath.gno`](gno/p/zapmath/zapmath.gno): `RangeTicks`, `SwapAmount`, `SwapAmountPair` |
| Quote = execution: weights → tick-snapped ranges, every base unit assigned | [`blocks.gno`](gno/r/funnel/blocks.gno): `MakeBlockPlan`, `splitBudget` |
| One swap, proceeds split by cumulative quotients, 95% fill check per range, strategy record | [`strategy.gno`](gno/r/funnel/strategy.gno): `ZapInBlocks`, `fundBlocks`, `sufficientFill` |
| Group exit: validate every NFT first, sell once | [`zapout.gno`](gno/r/funnel/zapout.gno): `ZapOutMany` |
| Single-position calls | `ZapIn` ([`funnel.gno`](gno/r/funnel/funnel.gno)), `ZapOut`, `Rebalance`, `Compound`, `AddTo` |
| Guards: caller's own funds only, allowances reset, no native GNOT, balances reconciled | `assertNoNativeCoins`, `verifyReserves` and [SECURITY.md](SECURITY.md) |
| 16 drawing blocks → 9 ranges | [`web/src/projection.ts`](web/src/projection.ts): `toRanges` |

Tests: `cd gno && gno test ./...` (realm and math) and `cd web && npm test` (Studio, Node 24).

## Why this needs Gno

- **Mainnet restricts `MsgRun`, so only a realm can batch these steps for an ordinary account.** Without Funnel, a user needs a swap, two pool approvals, the tick math and a mint for each range. With Funnel it is one approval and one call.
- **The strategy is an on-chain object, not a front-end setting.** Each strategy records its owner, band, weights, ticks and NFT IDs. Anyone can read it, copy it to the planner or requote it at today's price. Another realm can import Funnel and do the same: [`strategyreader`](gno/r/strategyreader/reader.gno) is a local example, tested in a VM but not deployed.
- **The math is a public package any realm can import:** `zapmath/v3`, independent of Funnel.

## Scope, stated plainly

- **What mainnet shows:** the v11 mainnet record covers `ZapInBlocks` and `ZapOutMany` with 3 ranges. The same flow ran on Onyx (NFTs #55–#57). The 9-range Studio flow is shown as a quote.
- **Single-position calls:** `ZapIn`, `ZapOut`, `AddTo` and `Rebalance` ran on mainnet in v9 (positions #1604–#1606, [receipts](docs/V9.md)). v9 passed GPAS review and is still live. `Compound` was verified on Onyx (#51). In v11 these calls are covered by tests.
- **Limits** (details in the README and SECURITY.md):
  - `ZapInBlocks` supports the wugnot/GNS 0.3% pool.
  - It is gas-heavy: 490M gas on mainnet.
  - Exits have no caller-set minimum total payout yet.
  - The contracts are unaudited.
- **Repository history:** commits before December 15, 2026 belong to earlier, unrelated work in this repository. All Funnel code was written from December 15 onward, during Gnome Tavern.
