# Funnel security and verification

Funnel is experimental and unaudited. See the [deployed code](https://github.com/mycyi1994-hash/Pluto/tree/e15a2ec884d16e3bc03da08ed565560b665ae9d5/gno/r/funnel) for v9. The checks below describe the **v11 realm on mainnet and Onyx**. A read-only Studio simulation neither reserves a price nor guarantees a successful transaction.

## Authority and accounting

The [v11 interface](docs/API.md) exposes seven write operations. The deployed package has no administrator, owner-only withdrawal, fee setter, pause switch or in-place upgrade entry point. The publisher has no privileged call to seize a position. Each action uses the immediate caller. A realm calling Funnel would receive the assets itself. An independent package version needs separate approvals.

Funnel takes no application fee. GnoSwap charges and chain costs still apply. Stored strategies and per-address mint history can grow over time. The recent activity list keeps ten records. A successful record is written after the external operations. It is historical metadata and does not authorize withdrawals.

## What the caller can lose

- Price changes, concentrated liquidity, withdrawal costs, gas and storage deposits affect returns. An out-of-range position can consist entirely of one token. A failed transaction can still cost gas. A copied allocation carries no prediction of fees.
- The code relies on Gno transaction rollback and on the GnoSwap pool, router, position manager, NFT contract, token registry and token implementations. A change in those dependencies can invalidate a quote or an assumption about transfers.
- Verify the chain, package source, spender, input, deadline and minimum outputs in a trusted client. An approval in a separate transaction survives a later failure. Revoke unused allowances. No flow asks for operator-wide NFT access. Existing operator permissions may already authorize a transfer.
- Never enter a seed, key or wallet password in Studio, a chat, a repository or an issue. Treat exposed keys as compromised. Move control to an uncompromised account and coordinate any publisher change with the network or event owner. A different publisher changes the package identity and spender.

## Transaction invariants

| Check | Enforcement | Failure |
| --- | --- | --- |
| Caller and asset | Reject attached native coins. Validate the caller, pool and NFT permission before each group exit. Reject repeated IDs. | Abort the batch |
| Price and time | Guard the reference tick and deadline. Blocks also pins the outer tick boundaries. A zero deadline selects an execution-relative default. Prefer an explicit short expiry. | Refresh the quote |
| Budget | Split integer base units by largest remainder. Allocate actual swap proceeds by cumulative sold units. Check the deltas and every funded band. | Reject missing or overdrawn funds |
| Swap and mint | Reject zero-minimum sales. Return unsellable dust on exit. Compute mint and increase minima from expected post-swap consumption. A one-sided range can require zero of one token. Reject zero liquidity and out-of-budget fills. Every block must consume at least 95% of its funded value at the post-swap pool price. This is a utilization threshold, separate from swap slippage. | Revert or return fee dust with a distinct event |
| Settlement | Verify pre-existing token balances are unchanged, temporary router and pool allowances were reset and NFTs belong to the caller. | No successful strategy record on failure |

The deposit guard protects differences from starting balances. It does not require an empty realm. Pricing relies on the selected pool and the caller's reference tick. It is not an external oracle. Existing withdrawal calls still use zero per-token decrease minima. Tick, ownership, settlement and subsequent swap guards cover different risks. There is no user-specified minimum total exit payout. Further review of withdrawal economics is warranted before a broad release.

## Reproduce and report

Run the [release checks](docs/V11.md). Unit tests and unsigned simulations do not establish a successful mainnet execution. The [historical receipts](docs/evidence/mainnet-v9-calls.json) cover v9 only. The [mainnet v11](docs/evidence/mainnet-v11.json) and [Onyx v11](docs/evidence/onyx-v11.json) records cover publication, activation, one three-range deposit and one group exit on each chain. The verifier cross-checks wallet and realm token deltas, per-NFT mints, empty positions, return transfers and final temporary approval events. It relies on the public RPC. It cannot establish safety for untested actions. The activation deposit, call storage changes and transaction fees are separate costs. Check the ability to pay for an exit before supplying liquidity. For a suspected defect, provide the network, version, public transaction hash and a minimal reproduction privately to the maintainer. Do not publish secrets or instructions that put funds at risk.
