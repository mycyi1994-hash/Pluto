# Funnel release reviews

The release lead coordinates two teams in order. Each team records evidence before handing work to the next role. A reviewer can send a change back even when the total clears the target. The implementation owner cannot sign off the same change.

| Stage | Engineering handoff | Design handoff |
| --- | --- | --- |
| 1 | Product proposes alternatives and defines one measurable task such as splitting 2 wugnot across nine ranges. | Usability reviewer records where a first-time visitor loses the task. |
| 2 | Architect defines which values come from a quote, an unsigned simulation, a receipt or offline data. | Information designer orders the price, distribution, cost and action for desktop and phone. |
| 3 | Engineer implements the smallest change and records assumptions and affected paths. | Visual designer refines typography, contrast, controls, chart labels and layout. |
| 4 | Test owner runs the Gno and web suites, both builds and the no-wallet regression. | Interaction designer verifies edits, empty input, navigation, saves, retry, focus and reduced motion. |
| 5 | Independent auditor checks both token directions, stale drafts, mismatched mints, gas and account changes. | Accessibility reviewer inspects keyboard controls, labels, mobile widths and action visibility. |
| 6 | Reviewer scores safety /40, completeness /20, originality /20 and reproducibility /20. Target 96. | Reviewer scores clarity /25, consistency /25, mobile /20, accessibility /15 and onboarding /15. Target 93. |

## Run a review

Use Python 3.10 or later. Keep reviewer notes outside the public checkout.

```sh
python3 scripts/review.py > /tmp/funnel-review.json
python3 scripts/review.py /tmp/funnel-review.json
python3 -B scripts/test_review.py
```

1. Fill each stage's owner and evidence with a reviewer name or role, and a path to the test log, screenshot or relevant change.
2. Copy the track's `next_review` object into `rounds` and fill in the revision, reviewer, feedback and score breakdown. Use integers. For an unresolved defect set `return_to` to the responsible stage key. A low total without a specific defect returns to the first stage.
3. Run the router. It reports the first pending handoff and stops before considering later teams. Correct the defect, rerun affected checks, update evidence and append another round. Keep earlier scores. A new engineering change requires another design review when it affects the interface.
4. After both handoffs, add one object to `panel` for each independent walkthrough. Include `revision`, `reviewer`, `evidence`, `feedback`, `return_to` and `scores`. Apply the [Gnome Tavern rubric](https://dorahacks.io/hackathon/gnome-tavern/detail) with `technical` /40, `appeal` /20, `creativity` /20 and `documentation` /20. Use `engineering` or `design` to reopen a track. Append a new panel review after the correction. A null return value hands off for external validation.

Exit 1 means further work is queued, 2 means invalid input, and 0 completes the internal checks. The router validates the record. Reviewers must inspect the evidence. It never deploys code, submits entries, signs transactions or infers a win probability from internal grades. A forecast would need calibrated contest outcomes, comparable entries and actual judging data.

## Repeatable evidence

- [Mainnet v11](V11.md) has a three-position round trip. Run `python3 -B scripts/verify_v11.py --network mainnet` to verify the deployed files and four public receipts. Open strategy #1 and choose **Copy to planner**. The new quote should preserve the original 100,000 base units, 1,000 bps range and 1 / 4 / 1 weights. The original NFTs are empty.
- Check the [Onyx rehearsal](evidence/onyx-v11.json) separately with `--network onyx`. Keep both v11 records separate from the earlier Studio walkthrough.

- [Web and SDK tests](../web/README.md) include the read-only bundle check and offline browser workflows. CI publishes the two builds separately.
- `python3 scripts/check_deployment.py` compares each historical v9 and zapmath/v3 package file on mainnet and Onyx with the pinned Git revision using read-only queries.
- [Public Studio](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/) starts on Mainnet in Single range. Check an unsigned v9 ZapIn, independently verify all six receipts in Proof, then check the closed NFTs in Positions. Switch explicitly to Onyx for management of #51. Test Blocks separately as a direct GnoSwap batch.
- When current state prevents the example, use the [recorded Onyx simulation](images/onyx-simulation.png) and [mainnet comparison](images/mainnet-receipts.png). Label the date, network and verification method for every result.
