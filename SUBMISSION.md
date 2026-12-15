# DoraHacks 제출 가이드 (Gnome Tavern)

## 아침에 할 일 (한국 시간 오전 10시 = UTC 01:00 전에)

1. https://dorahacks.io/hackathon/gnome-tavern 에 로그인하고 **Submit BUIDL**을 누릅니다.
2. 아래 "붙여넣을 내용"을 칸마다 그대로 복사해 넣습니다.
3. 저장하고 제출합니다. 2차 GNOT는 이 테스트넷 배포 주소로 지급됩니다:
   `g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8`
4. 데모 영상 링크는 아래 "데모 영상" 항목을 참고해 YouTube 등에 올린 뒤 넣습니다
   (지금 없으면 비워 두고 나중에 Edit로 추가해도 됩니다).
5. GNOT가 들어오면(늦어도 UTC 16일 13:00 = 한국 시간 16일 22:00) 메인넷 배포는 제가 합니다.
   배포 후 Details 맨 위에 두 줄을 추가해야 합니다(아래 "메인넷 배포 후" 참고).

저장소 주소에 관해: 지금 코드는 공개 저장소 `mycyi1994-hash/Pluto`의 브랜치
`claude/practical-lamport-gg6elw`에 있습니다. 심사위원이 바로 보도록
**이 브랜치를 기본 브랜치에 머지하거나, 저장소 이름을 Funnel로 바꾸는 것**을 추천합니다
(GitHub 저장소 Settings에서 이름 변경 가능). 원하시면 제가 PR을 만들어 둘 수 있습니다.

---

## 붙여넣을 내용

### BUIDL name
Funnel

### Tagline / one-liner
One token in, one GnoSwap position out, and back: zap a single GRC20 into a concentrated-liquidity position in one call, and close it into one token in one call.

### Tracks / category
dApp (DeFi) · Realm

### Links
- Testnet deployment (gnoweb): https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v4
- Testnet realm path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v4
- Math package: gno.land/p/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/zapmath/v2
- Demo video: (YouTube/Loom 링크를 여기에 — 원본 파일은 저장소의 docs/demo/funnel-demo.mp4)
- Code: https://github.com/mycyi1994-hash/Pluto/tree/claude/practical-lamport-gg6elw
- Deployer address: g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8

### Description (Details)

**Funnel zaps a single token into a GnoSwap liquidity position in one transaction, and zaps it back out into one token.**

GnoSwap is where Gno.land mainnet's users are: its staker, router, GNS and wugnot realms carry most of the chain's user transactions. But providing liquidity from one token takes a swap, two pool approvals and a mint, plus converting a price band into ticks and working out how much to swap by hand. And on mainnet ordinary users cannot batch those steps with MsgRun.

Funnel is a realm that does it in one call. You approve Funnel once per token, then call `ZapIn`: Funnel pulls your token, swaps exactly the share your price range needs, mints the position NFT **directly to your wallet**, and refunds whatever the position does not take. `ZapOut` does the reverse: after one NFT approval, it closes your position, sells one side and pays you a single token, handing the NFT back in the same call. Funnel never holds funds between transactions.

**What's in it**
- `r/funnel`: `ZapIn`, `ZapOut`, the read-only `MakePlan` / `MakeExitPlan` anyone can call, and a gnoweb UI. The home page explains the flow with one-click approval links; the quote page reads the pool live and renders a **prefilled ZapIn form**; the exit page reads a position, estimates the single-token payout and renders a **prefilled ZapOut form**. The whole flow works from gnoweb + Adena with no separate frontend.
- `p/zapmath`: a pure, reusable integer-math package. It converts a ±% price band into ticks aligned to the pool's spacing (binary search on GnoSwap's own tick math, bracketed analytically), and computes the optimal swap share for a concentrated range: `s = X·v1 / (v1 + v0·(1−f))` for a token0 input, `s = Y·v0 / (v0 + v1·(1−f))` for a token1 input, including pool and router fees. All Q64.96 fixed point.

**Safety**
- The user signs against the tick they were quoted; ZapIn and ZapOut revert if the pool moved more than their slippage, and the swap's minimum output is the quote at that tick minus slippage.
- Only the NFT's owner can zap it out, and only after approving Funnel for that NFT.
- Funnel only moves the caller's own tokens (it measures balance deltas), mints to the caller, refunds both tokens and resets every allowance it set.

**Verified on Onyx testnet against the live GnoSwap wugnot/GNS 0.3% pool**
- ZapIn 6 wugnot → ±10% position #44; ZapOut #44 → **5.93716 wugnot** paid out (exit page estimated 5.938031, 0.015% off).
- ZapIn 5 wugnot → ±5% position #45; ZapOut #45 → **19.28539 GNS** paid out (estimated 19.287402).
- Earlier: 10 wugnot → ±10% #41, 0.384 GNS → full-range #42 with nothing left over, 5 wugnot → ±5% #43.
- Guards: stale tick → `pool moved from tick 13000 to 13642, beyond 100 bps`; someone else's position → `position #1 is owned by g1semyl…, not the caller`; missing NFT approval → `approve Funnel … for position NFT #45 first`.
- After every call Funnel's own token balances are zero, and the NFT is back with its owner.

**Honest limits**: wrapping GNOT stays a separate step because `wugnot.Deposit` only accepts origin calls; price impact isn't modelled in the swap share (the leftover is refunded); unaudited.

**Next**: auto-compounding of GnoSwap rewards, rebalancing a position into a new range in one call, and multi-hop input tokens.

### Prior work disclosure
Built from scratch during the Gnome Tavern submission window (Dec 15–18, 2026). No code from earlier projects. Uses GnoSwap's public realms and math packages (`gno.land/p/gnoswap/gnsmath/v1`, `uint256/v1`) as on-chain dependencies.

### Team
Solo builder.

---

## 메인넷 배포 후 (GNOT 수령 후)

Edit → Details 맨 위에 다음 두 줄을 넣습니다. 경로는 배포 후 제가 확정해서 알려드립니다.

```
Mainnet deployment link: https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v4
Mainnet realm or package path: gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v4
```

## 데모 영상

`docs/demo/funnel-demo.mp4` (2분, 2.3MB)에 완성본이 있습니다: 소개 → gnoweb 홈 → 견적 페이지(ZapIn 폼) → 출금 페이지(ZapOut 폼) → 실제 거래 결과 → 안전장치 → 수학 패키지.
GitHub에서 파일을 열어 다운로드한 뒤 YouTube(일부 공개)나 Loom에 올리고 링크를 Links 칸에 넣어 주세요.
(음성은 없습니다. 필요하면 올릴 때 자막이나 배경음을 넣어도 됩니다.)
