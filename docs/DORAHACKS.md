Mainnet deployment link: https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11
Mainnet realm or package path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11

# Funnel

Split one token across GnoSwap price ranges. Save the allocation on Gno.land and exit the positions together.

[Mainnet strategy #1](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1) · [Deployed code](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11$source) · [Onyx testnet](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · [Repository and evidence](https://github.com/mycyi1994-hash/Pluto/tree/main)

## One deposit, three ranges

The deployment wallet supplied 0.1 wugnot to one GnoSwap pool on **gnoland-1**. Funnel made one swap, minted NFTs #1613, #1614, #1615 and recorded the weights on-chain. The same wallet later withdrew all three positions in one transaction. The owner kept the empty NFTs. The strategy can still be copied at a fresh price.

Many LPs start with just one of the two tokens needed for a concentrated-liquidity position. Gno.land restricts mainnet MsgRun. Funnel v11 composes GnoSwap's router and position calls inside a public Gno realm. It computes each range's budget, executes at most one aggregate swap, creates the NFTs, returns unused tokens and checks settlement. The saved strategy is readable by other realms. Copying it requires neither ownership of the original NFTs nor access to the original wallet.

## Verify in 90 seconds

1. Open [strategy #1](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1). Compare the original tick range and three NFT IDs with the entry at block [2350665](https://rpc.gno.land/tx?hash=0xa733d41e7928e408dc8063e536e389b510afe8e80f564d3842ddb5da917cb967).
2. Select **Copy to planner**. The [planner](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:blocks?asset=wugnot&amount=100000&range=1000&weights=1,4,1) requotes the original 1 / 4 / 1 allocation using today's price. Viewing a quote needs no wallet. Leave the approval and transaction forms untouched.
3. Inspect the group exit at block [2350677](https://rpc.gno.land/tx?hash=0xe7dc06ab55def2e9bfe8f49484767ac68190741918b3fce082259d3510a47568). It paid 0.099517 wugnot. The original NFT IDs now have zero liquidity. The displayed in-range percentage models the original allocation. It does not track the current balance.

## Scope and costs

The mainnet entry and exit used two signed transactions from the deployment wallet. The entry included a token approval. The exit included three individual NFT approvals. Other clients may request separate confirmations. The transactions cost 0.948000 GNOT in fees plus 4.799000 GNOT in net storage deposits. The package is unaudited. There is no guarantee of yield.

Funnel v11 supports 3, 5 or 9 weights for the wugnot/GNS 0.30% pool. This run used three. The [verification guide](https://github.com/mycyi1994-hash/Pluto/blob/main/docs/V11.md) separates the mainnet and Onyx transactions. Try the [read-only Studio](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/), [verify two v11 and six historical v9 receipts](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#proof) or [watch the v11 walkthrough](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/funnel-v11.mp4). Mainnet quotes remain available when the demo address lacks storage funds. Choose **Preview on Onyx** to simulate without signing.

## Prior work disclosure

Built from scratch during the Gnome Tavern submission window (Dec 15–18, 2026). No code from earlier projects. Uses GnoSwap's public realms and math packages (`gno.land/p/gnoswap/gnsmath/v1`, `uint256/v1`) as on-chain dependencies.

## Team

Solo builder.
