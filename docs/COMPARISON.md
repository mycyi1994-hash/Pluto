# How Funnel compares

This page answers three questions a reviewer may ask: is this new on Gno.land, how does it differ from similar tools on other chains, and does the swap math matter. Every claim links to its source or to a check you can repeat. Checked on 17 December 2026.

## 1. Prior work on Gno.land

| What we checked | Result |
| --- | --- |
| The GnoSwap realms Funnel calls, as served by mainnet: `r/gnoswap/pool`, `r/gnoswap/position`, `r/gnoswap/router` | No single-token entry. `position.Mint` takes `amount0Desired` and `amount1Desired`, so the caller must already hold both tokens in the right ratio. `IncreaseLiquidity` is the same. Searching these sources for "zap" finds nothing |
| The GnoSwap source repository (`gnoswap-labs/gnoswap`), GitHub code search for "zap" | Six hits, all of them the test helper names `barApprove` and `bazApprove`. No zap feature |
| Gno 1.9.0 example realms (`gnolang/gno`, `examples/`) | No zap or liquidity helper |

**Not checked:** every realm on mainnet (there is no public index to search), and other hackathon entries. So we do not claim that Funnel is the first. We claim only the facts above: the GnoSwap realms Funnel builds on have no single-token entry and no saved multi-range strategy, and Funnel adds both without changing GnoSwap.

Repeat the first check with `cd gno && gno test ./...`. This downloads the mainnet GnoSwap packages into `~/.config/gno/pkg/mod/gno.land/r/gnoswap/`. Then run `grep -ri zap` there.

## 2. Similar tools on other chains

| | Manual Uniswap v3 | Single-token zap (e.g. [KyberSwap Zap](https://docs.kyberswap.com/developer-guide/zap-as-a-service-zaas-api)) | Vault manager (e.g. [Arrakis](https://github.com/ArrakisFinance/vault-v1-core), [Gamma](https://www.theblock.co/research/defi-protocols/a-look-at-gamma-strategies-229305)) | Funnel |
| --- | --- | --- | --- | --- |
| Input | Both tokens ([`MintParams`](https://github.com/Uniswap/v3-periphery/blob/main/contracts/NonfungiblePositionManager.sol) has `amount0Desired`, `amount1Desired`) | One token | One or both tokens | One token |
| Who holds the position | You (NFT) | You (NFT) | The vault. You hold fungible shares | You (NFT, minted straight to the caller) |
| Where the swap size is computed | You | Off-chain API, then a router transaction | Vault manager | On-chain, inside the realm call ([zapmath](../gno/p/zapmath/zapmath.gno)) |
| Several ranges at once | Repeat by hand | One range per zap | Manager's choice | `ZapInBlocks`: 3, 5 or 9 weighted ranges, one swap |
| The allocation afterwards | Not recorded | Not recorded | Inside the vault strategy | Saved as strategy #N. Anyone, or another realm, can read and requote it |
| Exit | Per position | Zap Out per position | Redeem shares | `ZapOutMany`: 2–9 positions, one sale |
| Interface | Separate app | Separate app or widget | Separate app | The realm renders its own pages and forms on gnoweb. The Studio site is optional |

What is specific to Gno.land:

- **The batch has to be a realm.** Mainnet restricts `MsgRun` to governance addresses, so an ordinary account cannot script swap → mint in one transaction. A public realm call is the only way to make it atomic.
- **The contract is the interface.** `Render` serves the planner, quotes, exit estimates and prefilled forms from chain state. No server is involved.
- **The record is importable.** A strategy is a typed value that another realm reads with a plain import ([strategyreader](../gno/r/strategyreader/reader.gno)). It needs no ABI, indexer or event replay.
- **The source on chain is the source you read.** gnoweb `$source` shows the deployed files, and [`funnel-v11.sha256`](../scripts/funnel-v11.sha256) pins them to this repository.

## 3. Does the swap math matter?

To mint a range from one token you must sell part of it first. The naive way sells half. The right share depends on where the price sits inside the range and on the swap fee. Funnel solves for it: for token0 input X it sells `X·v1 / (v1 + v0·(1−f))`, where v0 and v1 are the range's per-liquidity token values and f is the fee ([README › How it works](../README.md#how-it-works)).

Model below: 2 wugnot into the wugnot/GNS 0.3% pool at the strategy #1 snapshot (current tick 14076, range 13020–15060). It assumes no price impact. Mint takes the smaller of the two sides.

| Method | wugnot sold | Left unused after mint | Share of deposit unused |
| --- | --- | --- | --- |
| Sell half | 1.000000 | 0.069318 wugnot | 3.47% |
| Funnel's fee-aware share | 1.035903 | 0 | 0.00% |

Real results, which include price impact:

| Transaction | Deposit | Refunded |
| --- | --- | --- |
| v9 `ZapIn` on mainnet, height 2327177 ([V9.md](V9.md)) | 2 wugnot, ±10% | 0 wugnot, 0.000013 GNS |
| v11 `ZapInBlocks` on mainnet, height 2350665 ([evidence](evidence/mainnet-v11.json)) | 0.1 wugnot, 1 / 4 / 1 over ±10% | 0, 0 |

The 3.47% is not lost: a naive tool would refund it, but it would not earn fees. The gap depends on where the price sits in the range. Same model, same price: 1.92% for the ±3% range of the v9 rebalance (ticks 13740–14400), and 0.15% (the swap fee alone) for a range symmetric in ticks around the price.

## What we do not claim

- Lower fees. One Funnel call can use more gas than the steps it replaces. The v11 runs cost 0.948 GNOT in fees plus 4.799 GNOT of net storage deposit ([V11.md](V11.md)).
- Better returns. Ranges, weights and timing are the caller's choice.
- An audit. See [SECURITY.md](../SECURITY.md).
