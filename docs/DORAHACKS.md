# Funnel

Suggested title: **Funnel**

Suggested tagline: **Draw a liquidity strategy, fund it with one token, and simulate every call on Gno.land.**

## Details

Mainnet deployment link: https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9

Mainnet realm or package path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9

[Try Funnel without a wallet](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/) · [Verify six mainnet receipts](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#proof)

**Funnel turns a single token into a GnoSwap liquidity position and helps its owner manage the position over time.** Pick a price range, inspect the swap, and keep the NFT in your wallet. When the price leaves your range, preview a rebalance. Compare accrued fees with the cost of reinvesting them, add funds, or exit to one token.

The live Gno realm handles ZapIn, ZapOut, Rebalance, Compound and AddTo. Each action combines the necessary pool, position and router calls. Tokens left after the action go back to the caller. The reusable zapmath package uses integer Q64.96 math to select ticks and calculate swap shares. The native gnoweb forms work independently of the optional web app.

**What makes the Studio different?** Draw a distribution across three, five or nine price ranges. Each block allocates a share of the same input budget. Move a single bar or mirror edits across the chart. The client estimates the post-swap mix and prepares one GnoSwap batch with separately owned NFTs. The hosted demo simulates the complete batch with signing and transfers disabled. Change the price in Compare to see LP value, impermanent loss and active capital for the same starting budget. Share a strategy with its weights and price range. The link requests a fresh quote on Onyx.

**Try it in 30 seconds**

Open [the demo](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/), select Curve and leave 2 wugnot in the input. Choose Simulate only to inspect 16 calls, nine simulated mints, gas and unused tokens. In Proof, select Verify receipts to compare the six historical v9 transactions with mainnet RPC. The original exit estimates are off-chain records.

**Evidence**

- [Deployed v9 source](https://github.com/mycyi1994-hash/Pluto/tree/e15a2ec884d16e3bc03da08ed565560b665ae9d5/gno/r/funnel) and zapmath/v3 were compared against both networks with read-only vm/qfile queries. The [verification record](https://github.com/mycyi1994-hash/Pluto/blob/claude/practical-lamport-gg6elw/docs/evidence/deployment.txt) includes file digests. Reproduce with `python3 scripts/check_deployment.py` from a full checkout.
- Mainnet transactions created #1604 and #1605. Adding funds to #1605 and rebalancing produced #1606. Its exit returned 3.981376 wugnot against an estimate of 3.981366. The repository lists transaction hashes and block heights.
- Onyx #51 demonstrates fee collection and reinvestment into the same NFT. The 90-second Studio walkthrough uses the public Onyx wallet in read-only mode.
- A nine-range Curve batch simulated successfully on Onyx and mainnet. These are unsigned simulations. The block strategy uses direct GnoSwap calls and the v9 quote. The additional v10 source in the repository has not been deployed.

**Limits**
Studio targets wugnot/GNS at 0.30%. GNOT wrapping and approvals can require additional messages. Balances, ticks, fees and gas can change after simulation. Contracts are unaudited. No custody service, staking rewards or guaranteed returns. Funnel is independent of Gno.land and GnoSwap.

**Links**

- Read-only demo: https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/
- Shared 3-block example: https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#strategy=0.1000.20-80-20

- Onyx deployment: https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
- Onyx realm path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
- Math package: https://gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3
- Source, usage and receipts: https://github.com/mycyi1994-hash/Pluto/tree/claude/practical-lamport-gg6elw
- 90-second walkthrough: https://github.com/mycyi1994-hash/Pluto/blob/claude/practical-lamport-gg6elw/docs/demo/studio.mp4
- Narrated v9 demo: https://github.com/mycyi1994-hash/Pluto/blob/claude/practical-lamport-gg6elw/docs/demo/funnel-demo.mp4
