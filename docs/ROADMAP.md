# Roadmap

Planned work after the Gnome Tavern hackathon (submissions closed 18 December 2026). Each item names what ships and how it will be checked. Package paths are permanent, so contract changes ship as a new version beside v11. v11 stays live.

| By | What ships | Done when |
| --- | --- | --- |
| 31 January 2027 | **Funnel v12: exit protection first.** `ZapOut` and `ZapOutMany` take a caller-set minimum total payout. Per-token `DecreaseLiquidity` minima are computed from the guarded tick instead of zero. Error messages carry the position ID and the values that failed. Functions over 60 lines are split | Onyx receipts for every write call, including a payout-floor revert, then mainnet. Same verifier as [verify_v11.py](../scripts/verify_v11.py) |
| 31 March 2027 | **More pools, wallet execution.** `ZapInBlocks` opens to other GnoSwap pools after each passes an Onyx run. Studio signs v11/v12 calls with a wallet instead of a read-only preview. A strategy browser lists saved strategies and copies one into the planner | Mainnet strategy on a second pool. Studio browser test with a signed Onyx call |
| 30 June 2027 | **Composability and review.** A second realm on mainnet that executes a saved strategy for its own funds, not just reads it. An outside review of the exit and settlement paths, with findings published | Mainnet transaction from the second realm. Review report linked from [SECURITY.md](../SECURITY.md) |

Not planned: custody, fees on users, admin keys or an upgradeable proxy.
