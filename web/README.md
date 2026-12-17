# Funnel Liquidity Studio

[Public read-only demo](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/) · [Mainnet v9 realm](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9) · [98-second narrated video](public/funnel-v9.mp4)

A fresh Studio tab starts on Mainnet with Single range. The demo watches the public deployment account with a budget of 2 wugnot. Select **Simulate only** to inspect ZapIn. The three closed demonstration positions are historical. Choose **Try Onyx position #51** in Positions to preview management on the testnet. The normal build starts without a connected wallet.

Run Node 24 from this directory.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. For a no-wallet walkthrough choose **Try a read-only Onyx demo** and then **Simulate only**. The app reads the public deployment wallet. No signing control is available in this mode. Try **Positions** to compare the current and proposed ranges for Onyx #51 while that position remains active.

To connect a wallet, select the matching chain in Adena and in Studio. Review the exact token amounts, approvals, slippage limit, gas and NFT recipient in both places. This software is experimental and unaudited. Try Onyx first.

## Onyx v11

The [v11 release guide](../docs/V11.md) describes activation and receipt checks. The preview uses the [live Onyx realm](https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11). `npm run build:demo:v11` creates a no-wallet preview under `dist-demo-v11`. Run `npm run test:live:v11` for unsigned Onyx checks. This check stops when the target is absent. The optional local `npm run build:onyx` build includes Adena and restricts signing to Onyx. Keep it private. Both local builds preserve v9 on mainnet.

For an Onyx v11 strategy, Studio checks the realm quote against the tick boundaries and integer budget, simulates one ZapInBlocks call and separates the strategy ID from the returned NFT IDs. ZapOutMany accepts up to nine selected positions with individual approvals. The public build still uses the two v9 paths below.

## Onyx v10 preview

Run `npm run build:demo:v10` and `npm run preview -- --outDir dist-demo-v10`. This separate read-only build opens the **early** Onyx v10 deployment at height 1902999. The network switch still points to v9 on mainnet. The six receipts and video cover v9. Run `npm run test:live:v10` to simulate against that Onyx deployment without a signer. See the [archived v10 guide](../docs/V10.md).

## Two public v9 execution paths

- **Single range** calls the live Funnel v9 realm. It can include a native wrap and exact token approval as separate messages before ZapIn. Full range is available here.
- **Blocks** divides a budget among 3, 5 or 9 adjacent tick-aligned CLMM positions. A block's height is a relative capital weight. Prices advance in ticks, so neighboring price intervals can have different widths. Neither fee income nor liquidity units are proportional to bar height. Drag, mirror, or focus a block and use arrow keys, Home or End. Each nonempty block produces a separate NFT.
- A block batch uses GnoSwap directly. It contains up to one aggregate swap, limited GRC20 approvals, mint calls and allowance resets. Used router and pool approvals end at zero even if the user previously approved a different amount. Any failed message reverts the batch. A failed transaction can still cost gas. The v9 index cannot discover direct mints. Studio stores confirmed NFT IDs locally by network and account. Track by ID on a second device.
- Positions can be compounded, increased, rebalanced or exited via v9. Selected positions can be compounded or exited to wugnot in one batch. Each rebalance creates a new centered range. It does not preserve a drawn multi-range shape. Unstake positions first. Claim GNS rewards separately.
- The interactive editor currently targets the wugnot/GNS 0.30% pool, with 6 decimals each and tick spacing 60. Pools displays balances and depth. It links to a 1 wugnot quote on gnoweb with your selected price band.

## How the quote works

The client reads MakePlan and current liquidity. It splits integer micro-units by largest remainder. For block batches it iterates the aggregate swap share using an estimate of the new square-root price at active liquidity. The router's DrySwapRoute supplies the output estimate including swap fees. Each mint spends a share of the minimum routed proceeds. Unused tokens stay with the caller. Extreme moves, tick crossings and thin markets can invalidate an estimate. The UI refuses dust, out-of-tolerance quotes and estimated impact at or above 5%.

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

`input` 0 selects wugnot, 1 selects GNS. Pass [100] for a v9 single range. Use `api.position(id)`, `api.transition(id, action, param)` and `manageCalls` for existing positions. `receipt` polls for a transaction hash. Only the separate `sign` adapter invokes Adena. Do not treat client-side guards as a security boundary.

## Verification

```sh
npm test
npm run build
python -m pip install playwright
python -m playwright install chromium
python test/browser.py
npm run test:live
npm run test:mainnet
```

The browser suite checks offline and mobile workflows. Live scripts only issue read-only queries. They use a public fixture whose balances, NFTs and fees can change. The Onyx script needs active position #51, claimable fees and the deployment wallet's original asset mix. The mainnet script reconciles a simulated v9 ZapIn and a nine-mint direct batch, checks 55 depth samples and verifies six historical receipts. Neither script takes a key. CI builds the static files as an artifact and runs the offline browser, TypeScript and Gno tests.

For read-only hosting, serve `dist-demo/` at the root of an HTTPS origin. RPC requests go directly to the configured public Gno nodes. The app uses local storage for tracked position IDs and saved strategy allocations. No private keys, seeds or wallet files belong in this directory.

## Share and reproduce

Choose **Strategy** to save up to ten allocations in this browser or copy a link. The fragment contains a token index, a range in basis points and relative weights. For example, `#strategy=0.1000.20-80-20` opens a 3-block wugnot strategy in Onyx watch mode. Shared links reset the budget to 2 and fetch fresh prices. No address, amount, spender, signature or transaction data travels in the link.

**Breakdown** opens on the block containing the current tick when one is funded there. Select another bar to inspect its budget and token amounts. **All amounts** shows every block side by side. With **Single range**, the range and token mix appear directly. Deposit weights describe the share of the original budget. Token percentages describe the value at the pool's spot price.

**Compare** prices the current allocation and supported alternatives from the same starting value. It models a change in the pool price without fees, rewards, impact or transaction costs. **Simulator** uses funded amounts when quoted. The two views answer different questions. Expand the cost comparison to see an independent control using 2 wugnot and a 1% tolerance.

Run `npm run benchmark` for four public Onyx simulations. The script stops if the tick changes between samples. It verifies the number of unique mint IDs and derives amounts left over from simulated swap and mint outputs, including proceeds above the minimum. The dated sample in `src/benchmark.json` is separate from the current quote. Gas depends on pool state and existing approvals.

**Pools** shows the current price, pool balances and depth of the supported wugnot / GNS pool. Move across the bars or use the arrow keys to inspect liquidity. The app batches read-only queries and falls back to individual reads on GET-only gateways. Depth plots share results for 30 seconds. Refresh bypasses the chart cache. Quotes and transaction checks never use it.

**Positions** lists principal, fees, range and token composition before loading management estimates. Choose **Manage** to compare the current and proposed ranges on a shared tick scale, check fee value against estimated gas, add funds or see the estimated principal payout. Gas estimates are in GNOT. For the comparison, 1 wugnot represents 1 GNOT. The Studio exit shortcut opens the exit controls directly.

**Proof** groups the two exit histories and compares all six historical v9 transactions with public mainnet RPC responses. Block height, returned values, transaction hash and gas are checked. The quote values were recorded off-chain. Unavailable responses remain unverified.

Open the address in the header to check balances, copy the address, switch the address being viewed or stop viewing it. Viewing a public address does not authorize transactions.

## Read-only distribution

Run `npm run build:demo` and serve `dist-demo/`. This build starts in Mainnet watch mode, omits the connection and signing paths and checks emitted scripts for wallet and broadcast APIs. Test the artifact using `python test/browser.py --demo` with Playwright and Chromium. The ordinary `npm run build` output in `dist/` is for local use and includes Adena. Keep these directories separate.
