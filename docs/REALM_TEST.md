# A second realm calls Funnel v11

Run the integration test from the repository root with Gno 1.9.0 and its matching standard library. A fresh Gno module cache may require internet access for dependencies. The test runs in a local VM and needs no account, key or transaction.

```sh
cd gno
gno test -v -run TestRealmRoundTrip ./r/strategyreader
gno test ./...
```

The [test caller](../gno/r/strategyreader/reader_test.gno) starts with a simulated user entering `strategyreader/v1`. The reader approves its own tokens and calls `funnel.ZapInBlocks(cross(rlm), ...)`. The actual [Funnel v11 entry point](../gno/r/funnel/strategy.gno) saves each strategy after settlement. The [reader](../gno/r/strategyreader/reader.gno) uses `StrategyCount`, `GetStrategy` and `MakeBlockPlan` to quote it again. Only test files contain the trading calls. The reader example remains local and read-only.

## Expected local results

Each [round trip](../gno/r/strategyreader/roundtrip_test.gno) deposits 100,000 base units at tick 0, with weights 1, 4 and 1 and a ±10% range. Refunds are ordered wugnot then GNS. Exit pays the original input token. All figures are synthetic base units.

| Input | Strategy | NFT IDs | Sold | Received | Refunds | Exit paid |
| --- | ---: | --- | ---: | ---: | --- | ---: |
| wugnot | 1 | 1, 2, 3 | 55,580 | 55,329 | 3 / 2 | 99,495 |
| GNS | 2 | 4, 5, 6 | 44,565 | 44,364 | 2 / 3 | 99,594 |

- The reader owns the NFTs and receives refunds and exit proceeds. The original user cannot exit the reader’s positions.
- At tick 120 the reader requests a quote for 200,000 units. The test checks the new tick, swap input and output, then restores tick 0 and exits. It can still quote the historical strategy after all three positions close.
- Each exit requires three individual approvals in this test. The first two approvals remain intact when the final approval is missing. A successful exit returns three empty NFTs with approvals cleared. Repeating the exit fails.
- The test checks reader and pool balances, exact input allowance consumption, zero temporary pool and router allowances, and unchanged pre-existing Funnel balances of 17 wugnot and 29 GNS base units.
- Rejections must give the expected reason. Cases cover an unknown strategy, short allowance, expired deadline, excess slippage, stale ticks, a shifted range, an unsupported pool, a tiny deposit, attached native coins and duplicate or noncanonical IDs. The last case deliberately misdirects NFTs and verifies that Funnel aborts before recording another strategy.

## Scope

The [market fixture](../gno/r/strategyreader/exchange_test.gno) registers test implementations through GnoSwap’s pool, position and router proxies. It creates two test tokens using the GRC20 library and registry. Actual GnoSwap GNFT and GRC721 code handles ownership and approvals. The fixture uses fixed prices, integer liquidity math and a fee-adjusted quote. It omits market impact, accrued fees and live exchange state.

Gno 1.9 test `revive` captures cross-realm failures without simulating chain rollback. The misdirected mint runs last for this reason. These checks establish local caller and settlement behavior. See [deployment evidence](V11.md) for separate wallet transactions on mainnet and Onyx.
