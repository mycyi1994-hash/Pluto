# Funnel

Suggested title: **Funnel**

Suggested tagline: **Turn one token into a GnoSwap position and manage it with a Gno.land realm.**

## Details

Mainnet deployment link: https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
Mainnet realm or package path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9

**Funnel is a live Gno.land realm for people who hold one token and want to provide liquidity on GnoSwap.** Choose a price band. After token approval, a single ZapIn call calculates the split, swaps the required share, mints the position NFT to the owner and refunds unused tokens. When the price moves, the same realm can rebalance, reinvest fees, add funds or exit to one token.

[Watch the 98-second narrated walkthrough](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/funnel-v9.mp4) · [Try the read-only Studio](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/) · [Verify six mainnet receipts](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#proof)

### Why a Gno realm

Ordinary mainnet accounts cannot use MsgRun to script this sequence. Funnel composes GnoSwap’s router, pool and position calls in a single realm action. Its native gnoweb pages read live state and prefill transaction forms. The reusable [zapmath/v3 package](https://gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3) uses integer Q64.96 math for tick alignment and swap sizing. The realm checks ownership and slippage, returns leftovers and clears its temporary allowances.

### What ran on mainnet

Six successful v9 transactions from the deployment account cover two complete journeys. Position #1604 opened and exited. Position #1605 received more liquidity, rebalanced into #1606 and exited for 3.981376 wugnot against a recorded estimate of 3.981366. All three NFTs are now empty. Select **Verify receipts** in Proof to compare transaction hashes, heights, gas and outputs with gnoland-1. Estimates are historical off-chain records. A separate mainnet Compound attempt reverted because no fees had accrued. Compound succeeded on Onyx #51.

### Try it without a wallet

1. Open Studio on **Mainnet → Single range** with 2 wugnot. Select **Simulate only** and inspect the v9 ZapIn call, gas, unused tokens and simulated NFT. The public app cannot sign or broadcast.
2. In **Positions**, follow the closed mainnet history or explicitly switch to **Try Onyx position #51**. Open Manage to compare ranges or see whether accrued fees cover the cost of reinvesting them.
3. Optional **Blocks** distributes one budget across three, five or nine ranges. The v9 MakePlan query supplies the market plan. Execution uses direct GnoSwap messages. The [three-range example](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#strategy=0.1000.20-80-20) opens on Onyx. These unsigned simulations are separate from the six mainnet receipts.

### Verify the code

- [Public repository, instructions and transaction hashes](https://github.com/mycyi1994-hash/Pluto/tree/claude/practical-lamport-gg6elw)
- [Source deployed on both networks](https://github.com/mycyi1994-hash/Pluto/tree/e15a2ec884d16e3bc03da08ed565560b665ae9d5/gno/r/funnel) · [File digests](https://github.com/mycyi1994-hash/Pluto/blob/claude/practical-lamport-gg6elw/docs/evidence/deployment.txt)
- Onyx deployment: https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
- Onyx realm path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
- [Longer narrated gnoweb demo](https://github.com/mycyi1994-hash/Pluto/blob/claude/practical-lamport-gg6elw/docs/demo/funnel-demo.mp4)

Studio supports wugnot/GNS at 0.30%. Wrapping native GNOT and granting approvals may require separate messages. Prices, balances and fees can change. Simulations exclude any guarantee of execution or yield. The contracts are unaudited. Funnel is independent of Gno.land and GnoSwap.
