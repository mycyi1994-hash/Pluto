# Gnome Tavern 제출 수정안

[DoraHacks 제출용 원고](docs/DORAHACKS.md)에서 제목과 한 줄 소개를 각각 사용하고, Details 본문에는 메인넷 링크와 패키지 경로 두 줄부터 붙여 넣습니다. 제출본의 v8 링크도 v9로 갱신합니다. 마감은 2026년 12월 18일 오전 10시 한국 시간입니다.

기존 공개 제출본은 https://dorahacks.io/build/54780 입니다. 이 파일은 수정 초안이며 제출 상태 자체를 바꾸지 않습니다.

---

## 이전 제출 기록 (v9 배포 시점 자료)

# DoraHacks 제출 가이드 (Gnome Tavern)

## GNOT 신청 = BUIDL 제출입니다

2차(마지막) GNOT는 **2026-12-16 01:00 UTC (한국 시간 16일 오전 10시)** 까지 다음을 통과한 빌드의
**테스트넷 배포 주소**로 보내집니다(16일 13:00 UTC, 한국 시간 22시까지):

| 조건 | 상태 |
| --- | --- |
| DoraHacks에 BUIDL 제출 | **완료 (12/16 한국 시간 오전 8시대)** |
| 테스트넷에 GPAS 통과하고 살아 있음 | 완료: `funnel/v9`, `zapmath/v3` 모두 passed, live |
| 1차 내부 심사(심사 기준 점수) | README, 데모 영상, 실제 거래 검증까지 준비 완료 |
| 테스트넷 배포 주소 | `g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8` (메인넷도 같은 키로 배포) |

별도 신청서는 없습니다. 제출된 BUIDL의 테스트넷 링크로 배포 주소를 확인해 GNOT를 보냅니다.

## 아침에 할 일 (한국 시간 오전 10시 전)

1. https://dorahacks.io/hackathon/gnome-tavern 에 로그인하고 **Submit BUIDL**을 누릅니다.
2. 아래 "붙여넣을 내용"을 칸마다 복사해 넣습니다.
3. **데모 영상**: 이미 공개 링크가 있어 업로드하지 않아도 됩니다. Links 칸에 아래 GitHub 링크가 들어 있습니다.
   (YouTube에 올리면 심사위원이 보기 더 편하므로, 시간이 되면 나중에 Edit로 링크를 바꿔도 됩니다.)
4. 저장하고 제출합니다.

추천 사항:

- **코드 링크**: 지금 코드는 공개 저장소 `mycyi1994-hash/Pluto`의 브랜치
  `claude/practical-lamport-gg6elw`에 있습니다. main 브랜치에는 아직 예전 Pluto가 있으니,
  이 브랜치를 main에 머지하거나 저장소 이름을 `funnel`로 바꾸는 것을 권합니다.
  (Settings → Rename. 원하면 PR은 제가 만들어 둡니다.)
- Discord `#gnome-tavern-hackathon`에 제출했다고 한 줄 남기면, 혹시 GNOT 지급이 누락될 때 문의하기 쉽습니다.

## 메인넷 (12/16 11:01 UTC 배포 완료)

- 2차 GNOT 50개를 12/16 11:00 UTC 전에 받았고, 바로 배포했습니다.
  - zapmath/v3: tx `wSxlcmMpyK1NtewLaaA+7dvvESszPJe7zgfAckz4v2o=` (높이 2324393) → GPAS 통과, 12:00 UTC 활성화
  - funnel/v9: tx `jgap+HLz/7DGhFBZj7khIZZGcm9vzFleGJMB5Lf0QyU=` (높이 2324394) → 수동 검토 후 **승인, live** (12/16 14:00 UTC 전)
- 메인넷 검증: ZapIn 2 wugnot → #1604 (tx `EHNRT2zDf9CrjMt6LedLnkkglYmHKl3wy1C9A6n/B8I=`), ZapOut #1604 → 1.990688 wugnot, 예상 1.990682 (tx `rNC8bPZPaiHzRDkyAi1oRt/QlAU/dsy88tYoPyHcCXg=`). Funnel 잔액 0, NFT 반환 확인.
- 메인넷 추가 검증: ZapIn 3 wugnot → #1605 (`/xiQmJYyO…`), AddTo #1605 +1 wugnot (`39RrFwXZ…`), Rebalance #1605 → #1606 ±3% (`HoXY/uYR…`), ZapOut #1606 → 3.981376 wugnot, 예상 3.981366 (`+Ive/lxF…`). Compound는 메인넷 풀이 너무 깊어(유동성 4.5×10¹⁵) 테스트 포지션 수수료가 0으로 내림돼 가드가 정상 revert. Compound 실거래는 Onyx #51로 검증.

### (이전 계획 메모)

- 경로는 테스트넷과 같습니다: `gno.land/p/<주소>/zapmath/v3`, `gno.land/r/<주소>/funnel/v9`.
- 메인넷 GPAS는 통과 후 **1시간 뒤** 활성화됩니다. 메인넷 코드는 Onyx에서 통과한 코드와 같습니다.
- 필요 GNOT(Onyx에서 실측, 저장 단가는 메인넷과 같은 100ugnot/byte):
  zapmath 보증금 1.87 + funnel/v9 보증금 약 9.1 + 수수료 0.4 = **배포에 약 11.4 GNOT**,
  실제 zap 검증까지 하면 **약 15 GNOT**. 받은 양이 적으면 배포를 먼저 하고 검증은 줄입니다.
- 1차 지급은 메인넷에서 `g1vtq652dk2tdznznxdn0m9jsmuruq0wlvtqfhz8` 주소가 빌드마다 **50 GNOT**씩
  보냈습니다(164건, 블록 2,208,899~2,209,211). 2차도 비슷하다면 배포와 검증에 충분합니다.
- 제출한 BUIDL은 v8 링크로 들어가 있습니다. GNOT는 배포 주소로 오므로 그대로 둬도 됩니다.
  메인넷 두 줄을 넣을 때 같은 Edit에서 테스트넷 링크·경로를 `funnel/v9`로 바꾸고, 아래 Details도 새로 붙여넣으면 Compound/AddTo까지 심사에 반영됩니다.
- 배포가 끝나면 **Edit → Details 맨 위**에 아래 두 줄을 넣고 저장합니다(마감 12/18 01:00 UTC):

```
Mainnet deployment link: https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
Mainnet realm or package path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
```

---

## 붙여넣을 내용

### BUIDL name
Funnel

### Tagline / one-liner
One token in, one GnoSwap position out, and back: ZapIn, ZapOut and Rebalance for GnoSwap concentrated liquidity, each in one call.

### Tracks / category
dApp (DeFi) · Realm

### Links
- Testnet deployment (gnoweb): https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
- Testnet realm path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9
- Math package: gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v3
- Code: https://github.com/mycyi1994-hash/Pluto/tree/claude/practical-lamport-gg6elw
- Demo video (3.5 min, narrated): https://github.com/mycyi1994-hash/Pluto/blob/claude/practical-lamport-gg6elw/docs/demo/funnel-demo.mp4
- Deployer address: g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8

### Description (Details)

**Funnel makes GnoSwap concentrated liquidity a one-call affair: one token in, one position out, and back.**

GnoSwap is where Gno.land mainnet's users are: its staker, router, GNS and wugnot realms carry most of the chain's user transactions. But managing a concentrated-liquidity position from one token takes a swap, two pool approvals and a mint, plus converting a price band into ticks and working out the swap by hand; getting out or moving the range takes another chain of calls. On mainnet, ordinary users cannot batch those steps with MsgRun. A realm can.

| You have | Call | You get |
| --- | --- | --- |
| One token | `ZapIn` | A position NFT minted **to your wallet**, leftovers refunded |
| A position | `ZapOut` | The one token you choose, and the empty NFT back in the same call |
| A position out of range | `Rebalance` | A new position around today's price, earned fees reinvested |
| A position earning fees | `Compound` / `AddTo` | The same position, bigger: its fees (and one more token) added back |

Funnel never holds funds between transactions.

**Product, entirely in gnoweb.** No separate frontend: the realm's pages read the pool live and render forms already filled with the numbers, so the whole flow works with gnoweb + Adena.
- **Quote** page: range ticks, how much to swap, what you keep, and a prefilled `ZapIn` form.
- **Wallet** page: every position Funnel minted for an address, in range or not, worth now, with one-click exit and rebalance links.
- **Compound** page: position state, NFT approval status, prefilled `Compound` and `AddTo` forms.
- **Exit** and **Rebalance** pages: payout estimate or new ticks, NFT approval status, and prefilled forms.

**Math as a reusable package.** `zapmath` is pure, integer-only Q64.96 math that any realm can import:
- ±% band → ticks on the pool's spacing (binary search on GnoSwap's tick math, bracketed analytically);
- optimal swap share for one token, `s = X·v1 / (v1 + v0·(1−f))`;
- and for **two tokens** (used by Rebalance, Compound and AddTo): sell token0 worth `(v1·x − v0·y) / (v1 + v0·(1−f))`, or token1 `(v0·y − v1·x) / (v0 + v1·(1−f))`.
- Tests check that a computed swap leaves under 0.01% unused.

**Safety**
- Every action takes the tick the user was quoted and reverts if the pool moved beyond their slippage; every swap's minimum output is the quote at that tick minus slippage.
- ZapOut and Rebalance: only the NFT owner, only after approving that NFT; Funnel holds it only between two calls in the same transaction.
- Funnel only moves the caller's own tokens (balance deltas), refunds both sides and resets every allowance.
- Calls carrying native GNOT are rejected, so nothing can be stranded in the realm; error text on the planning pages is shown as inline code, so a crafted link cannot inject markdown (both added in v8 after an internal security review).

**Verified on mainnet**: ZapIn, AddTo, Rebalance and ZapOut all run as real transactions on gnoland-1 (positions #1604–#1606); every ZapOut paid out within 0.0003% of the estimate shown on the exit page (1.990688 vs 1.990682, 3.981376 vs 3.981366 wugnot). Compound is verified on Onyx (#51).

**Verified on Onyx testnet against GnoSwap's live wugnot/GNS 0.3% pool** (all hashes in the README)
- v9: ZapIn 10 wugnot → #51; Compound #51 collected its fees and added them back to the same NFT in one call; AddTo #51 zapped 2 more wugnot into it.
- v8: ZapIn 3 wugnot, ±10% → position #50; ZapOut #50 → 11.638493 GNS against an estimate of 11.639206.
- v7 (same swap/mint/exit code): ZapIn 4 wugnot, ±10% → position #48.
- Rebalance #48 → ±3% → #49 in one call: one swap, refund 0.18% of one side.
- ZapOut #47 → 14.870822 GNS, against an estimate of 14.871584 (0.005% off).
- Earlier ZapOuts landed within 0.015% of their estimates.
- After every call Funnel's balances are zero and every NFT is back with its owner.
- Guards verified: stale quote, someone else's position, missing NFT approval, emptied position, native GNOT attached.

**Also for builders**: we found what sends a package to GPAS's manual review queue (a `Render` path that runs a function with both a deferred `recover()` and a direct `panic`) and documented the probes in the README.

**Honest limits**: wrapping GNOT stays a separate step because `wugnot.Deposit` only accepts origin calls; price impact isn't modelled in the swap share (the leftover is refunded); GNS staking rewards aren't touched; unaudited.

**Next**: compounding GnoSwap staking rewards (GNS) as well as swap fees, multi-hop input tokens, and a "zap from GNOT" helper page.

### Prior work disclosure
Built from scratch during the Gnome Tavern submission window (Dec 15–18, 2026). No code from earlier projects. Uses GnoSwap's public realms and math packages (`gno.land/p/gnoswap/gnsmath/v1`, `uint256/v1`) as on-chain dependencies.

### Team
Solo builder.
