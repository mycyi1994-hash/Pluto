# Funnel Liquidity Studio

[Mainnet v11 realm](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11) · [Strategy #1](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1) · [Video](public/funnel-v11.mp4) · [Transcript](public/funnel-v11.txt)

![Funnel v11 routes one deposit into three positions and closes them together](public/funnel-v11.png)

A fresh Studio tab opens on Mainnet in Blocks mode. The editor starts with a 16-block curve, 0.1 wugnot and a ±10% band. The receipt shows nine v11 ranges. Open Proof and choose **Copy to Studio** to quote the original three-range 1 ∶ 4 ∶ 1 strategy instead. This action copies the recipe only. The three original NFTs have no liquidity left. Changes to price and liquidity affect the new quote.

The [hosted app](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/) starts disconnected. **Connect Wallet** lets you connect Adena or view a public address. **Try Demo** opens [three sample strategies](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#demo) with local withdrawal previews. The sample balances use a fixed price and reset on reload. **Exit demo** clears the demo session.

In demo mode, Studio uses the public deployment wallet for quotes. Select **Review mainnet quote** to inspect live amounts and the simulation fee budget. The observed 4.564 GNOT storage deposit is specific to the original three-range entry. An account with insufficient funds can still get a quote. **Preview on Onyx** copies the allocation to the testnet. Select **Simulate only** there for an unsigned check. Without RPC access, the chart uses dated reference prices and Proof still shows recorded transactions. Choose **Try Onyx position #51** to preview management on the testnet while it remains open. The normal build starts without a connected wallet.

Run Node 24 from this directory.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. In **Try Demo**, choose **Simulate withdrawal** and review the payout in either asset. You can close a sample strategy, undo all simulated withdrawals with **Reset demo**, or open Studio to adjust your own allocation.

To connect a wallet, select the matching chain in Adena and in Studio. Review the exact token amounts, approvals, slippage limit, gas and NFT recipient in both places. This software is experimental and unaudited. Try Onyx first.

## Onyx v11

The [v11 release guide](../docs/V11.md) describes activation and receipt checks. The preview uses the [live Onyx realm](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11). `npm run build:demo:v11` creates a no-wallet preview under `dist-demo-v11`. Run `npm run test:live:v11` for unsigned Onyx checks. This check stops when the target is absent. The optional local `npm run build:onyx` build includes Adena and restricts signing to Onyx. Keep it private. Both target v11 on Mainnet.

For a v11 strategy, Studio checks the realm quote against the tick boundaries and integer budget, simulates one ZapInBlocks call and separates the strategy ID from the returned NFT IDs. ZapOutMany accepts up to nine selected positions with individual approvals.

## Onyx v10 preview

Run `npm run build:demo:v10` and `npm run preview -- --outDir dist-demo-v10`. This separate read-only build opens the **early** Onyx v10 deployment at height 1902999. The network switch points to v11 on Mainnet. Run `npm run test:live:v10` to simulate against that Onyx deployment without a signer. See the [archived v10 guide](../docs/V10.md).

## Execution paths in v11

- **Single range** calls the live Funnel v11 realm. It can include a native wrap and exact token approval as separate messages before ZapIn. Full range is available here.
- **Blocks** divides a budget among 3, 5 or 9 adjacent tick-aligned CLMM positions. A block's height is a relative capital weight. Prices advance in ticks, so neighboring price intervals can have different widths. Neither fee income nor liquidity units are proportional to bar height. Drag, mirror, or focus a block and use arrow keys, Home or End. Each funded range produces one NFT. The 3-, 5- and 9-block modes map one to one. The 16-block editor combines weights by overlap with nine equal chart intervals, scales the largest aggregate to 100 and rounds to integer weights. Tiny positive overlaps round up to 1. Tick spacing and rounding can change the resulting allocation. Inspect the final budgets in Breakdown. Links keep all 16 editable weights.
- **ZapInBlocks** is a single realm call with optional wrap and approval messages first. The realm makes at most one aggregate swap, mints each funded range, returns unused assets and checks settlement. Exact message counts depend on the account. In the recorded example, the wallet signed entry with token approval, then signed a separate exit with three NFT approvals. Other wallets can prompt separately. A failed transaction can still cost gas.
- Positions can be compounded, increased, rebalanced or exited via v11. Selected positions can be compounded or exited to wugnot in one batch. Each rebalance creates a new centered range. It does not preserve a drawn multi-range shape. Unstake positions first. Claim GNS rewards separately.
- The interactive editor currently targets the wugnot/GNS 0.30% pool, with 6 decimals each and tick spacing 60. Pools displays balances and depth. It links to a 1 wugnot quote on gnoweb with your selected price band.

## How the quote works

Studio reads `MakePlan` and `MakeBlockPlan`, checks the returned tick boundaries, integer budget shares and aggregate swap amounts, and estimates mint liquidity. Each funded range must have at least 100 base units in Studio. Actual mint requirements may be higher. The v11 realm enforces its own price, tick and utilization guards. Extreme moves, tick crossings and thin markets can invalidate an estimate. The UI refuses dust, out-of-tolerance quotes and estimated impact at or above 5%.

The simulator values CLMM reserves against holding the same opening assets at a hypothetical price, excluding trading fees, gas and rewards. The depth chart walks initialized ticks and net liquidity changes within 2,500 ticks of spot, clipped to the selected band. When nonzero liquidity spans a factor of 25 or more, the chart starts on a log scale. Select Linear for proportional bar heights. Hover or use arrow keys to inspect the original amounts. Only chart data is cached for 30 seconds. RPC failure shows a dated reference for layout and scenario exploration. Transactions require fresh queries.

Studio sends the entire message list to the chain's read-only `.app/simulate` query with a blank signature. It uses Gno v1.9 protobuf field numbers. Gas shown before simulation is a historical estimate. The review shows simulated gas at the minimum reference rate, while the wallet sets the final fee. Storage deposits may add cost. A successful simulation is a point-in-time check. State can change before inclusion. Quotes expire after two minutes. The wallet account and chain ID are checked again before signing.

## TypeScript API

Use the source modules in another Vite or modern TypeScript app. Amounts are bigint micro-units and range and slippage use basis points. The SDK exports the primitives for reading and preparing transactions independently from the React components.

```ts
import { Gno, deployer, estimate, depositCalls } from './src/sdk'
import { preset } from './src/math'
import { simulate } from './src/simulate'

const api = new Gno('Onyx')
const wallet = await api.wallet(deployer)
const q = await estimate(api, {
  input: 0, amount: 2_000_000n, range: 1000, slip: 100, weights: preset('Curve', 9)
})
console.log(await simulate(api.network, depositCalls(q, wallet)))
```

`input` 0 selects wugnot, 1 selects GNS. Pass [100] for a v11 single range. Use `api.position(id)`, `api.transition(id, action, param)` and `manageCalls` for existing positions. `receipt` polls for a transaction hash. Only the separate `sign` adapter invokes Adena. Do not treat client-side guards as a security boundary.

## Verification

```sh
npm test
npm run build
python -m pip install playwright
python -m playwright install chromium
python test/browser.py
npm run test:live
npm run test:mainnet -- --demo-policy
```

The offline browser suite covers the editor, navigation, positions, accessibility and offline states. `npm run test:live` exercises all seven actions through unsigned Onyx simulations, including a group exit with two temporary mints. Its public fixtures require open position #51, fees and enough testnet funds. The mainnet check fetches fresh single and three-range quotes, 55 depth samples, strategy #1 and eight receipts. It reports storage rejections explicitly under `--demo-policy`. Run `npm run test:mainnet` without the flag to require both funded simulations.

### Release checks

Run with Node 24, the lockfile dependencies and Playwright Chromium installed. The commands make public queries and never request a key.

- `npm run verify:candidate` runs the unit suite, builds the wallet app and the standalone read-only demo, checks five viewport widths and simulated wallet requests offline and exercises both networks with live RPC in the SDK and Chromium. Only the explicit mainnet storage rejection for the demo account is accepted as a limited result. The Onyx simulation must succeed.
- `npm run verify:release` checks the public network fixtures, requires a clean checkout at GitHub main containing the development branch, rebuilds and compares every file by SHA-256 against the anonymous production URL. Chromium then verifies the deployed version at 390 and 1440 pixels with no wallet calls. The source is checked again at the end. A mismatch or unexpected failure exits nonzero.
- `npm run benchmark:depth` measures cold charts and narrower views against live data. The display cache never supplies prices for orders.
- [Cross-realm tests](../docs/REALM_TEST.md) run with Gno 1.9.0. [Deployment verification](../docs/V11.md) checks the pinned code and historical transactions independently.

For read-only hosting, serve `dist-demo/` at the root of an HTTPS origin. RPC requests go directly to the configured public Gno nodes. The app uses local storage for tracked position IDs and saved strategy allocations. No private keys, seeds or wallet files belong in this directory.

## Share and reproduce

Choose **Strategy** to save up to ten allocations locally or copy a link. The fragment `#strategy=v2.Mainnet.100000.0.1000.20-80-20` preserves the network, budget in integer micro-units, input token, price band in basis points and relative weights. The amount is visible to the recipient. Legacy links such as `#strategy=0.1000.20-80-20` restore the original Onyx strategy with a budget of 2. Opening a shared strategy in a new tab starts disconnected in the regular build. No wallet information, approvals or signatures travel with a link.

**Positions** reads the address’s Funnel history on v11 and v9. It checks v11 strategy records in pages of 12 and groups matching ranges automatically. Use **Load older strategies** for earlier entries. This is a mint history. Transfers to your address and positions opened outside Funnel may require **Find positions** with a strategy or NFT ID. Individual ranges appear under **Details**. A failed read is labelled unavailable.

**Withdraw all** verifies ownership, current liquidity and price again. It requests the necessary approvals and one `ZapOutMany` call in a single wallet transaction. A strategy with just one remaining position uses `ZapOut`. Changed or unverified ranges block group withdrawal. The review shows estimated payout, costs, and individual calls. Confirm only after reviewing the wallet request.

**Hide** removes a standalone position from the local view. **Undo** restores it. Neither action moves funds. The browser remembers last observed amounts, fees and range status, scoped to the network, version, viewer and NFT. Deltas between observations can include deposits or withdrawals.

**Breakdown** opens on the range containing the current tick when one is funded there. Select another bar to inspect its budget and token amounts. **All amounts** lists the funded ranges. With **Single range**, the range and token mix appear directly. Deposit weights describe the share of the original budget. Token percentages describe the value at the pool's spot price.

**Compare** prices the current allocation and supported alternatives from the same starting value. It models a change in the pool price without fees, rewards, impact or transaction costs. **Simulator** uses funded amounts when quoted. The two views answer different questions. Expand the cost comparison to see [recorded Onyx runs](../docs/V11.md) for both input tokens.

Run `npm run benchmark` for four public Onyx simulations. The script stops if the tick changes between samples. It verifies the number of unique mint IDs and derives amounts left over from simulated swap and mint outputs, including proceeds above the minimum. The dated sample in `src/benchmark.json` is separate from the current quote. Gas depends on pool state and existing approvals.

**Pools** shows the current price, pool balances and depth of the supported wugnot / GNS pool. Move across the bars or use the arrow keys to inspect liquidity. The app batches read-only queries and falls back to individual reads on GET-only gateways. Depth plots share results for 30 seconds. Refresh bypasses the chart cache. Quotes and transaction checks never use it.

**Positions** lists principal, fees, range and token composition before loading management estimates. Choose **Manage** to compare the current and proposed ranges on a shared tick scale, check fee value against estimated gas, add funds or see the estimated principal payout. Gas estimates are in GNOT. For the comparison, 1 wugnot represents 1 GNOT. The Studio exit shortcut opens Positions. Individual NFT lookup is also available.

**Proof** shows the two v11 strategy transactions and compares them and the six historical v9 transactions with public mainnet RPC responses. Block height, returned values, transaction hash and gas are checked. The quote values were recorded off-chain. Unavailable responses remain unverified.

Open the address in the header to check balances, copy the address, switch the address being viewed or stop viewing it. Viewing a public address does not authorize transactions.

## Read-only distribution

Run `npm run build:demo` and serve `dist-demo/`. This build starts in Mainnet watch mode, omits the connection and signing paths and checks emitted scripts for wallet and broadcast APIs. Test the artifact using `python test/browser.py --demo` with Playwright and Chromium. The hosted app runs the regular `npm run build` output in `dist/` and includes Adena. Keep these directories separate.
