# Gnome Tavern · Funnel v9 제출 수정안

[DoraHacks 제출 페이지](https://dorahacks.io/build/54780)에 사용할 [영문 원고](docs/DORAHACKS.md)입니다. 이 파일은 제출본을 변경하지 않습니다. 기존 v8 링크를 아래 v9 주소로 갱신하고, Details 첫 줄부터 메인넷 링크와 경로를 넣습니다. 마감은 2026년 12월 18일 오전 10시 한국 시간입니다.

| 항목 | 입력 내용 |
| --- | --- |
| BUIDL | Funnel |
| Tagline | Turn one token into a GnoSwap position and manage it with a Gno.land realm. |
| Category | dApp (DeFi) · Realm |
| Mainnet | https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9 |
| Onyx | https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v9 |
| Demo | https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/ |
| Video | https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/funnel-v9.mp4 |
| Repository | https://github.com/mycyi1994-hash/Pluto/tree/claude/practical-lamport-gg6elw |

## 심사 자료

- 2차 지원금 50 GNOT 수령 후 12월 16일 메인넷에 zapmath/v3(블록 2324393), Funnel v9(블록 2324394)를 배포했습니다. 두 패키지 모두 GPAS를 통과했습니다.
- [배포 기준 소스](https://github.com/mycyi1994-hash/Pluto/tree/e15a2ec884d16e3bc03da08ed565560b665ae9d5/gno)와 [양쪽 네트워크의 파일 비교 결과](docs/evidence/deployment.txt)를 사용합니다. 개발 브랜치의 Gno 작업본과 구별합니다.
- [Proof](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#proof)에서 같은 배포 계정이 실행한 메인넷 거래 6건을 확인할 수 있습니다. #1604와 #1606은 인출했고 #1605는 리밸런싱으로 비웠습니다. [실행 기록](README.md#verified-on-mainnet)에는 수수료가 없어 중단된 Compound도 따로 적었습니다.
- Compound 성공 사례는 Onyx #51입니다. Studio에서 Mainnet과 Onyx 모두 모의 실행만 가능합니다. Blocks는 v9의 견적과 GnoSwap 직접 호출을 사용하므로 v9 실행 실적에 포함하지 않습니다.

## Prior work disclosure

Built from scratch during the Gnome Tavern submission window (Dec 15–18, 2026). No code from earlier projects. Uses GnoSwap's public realms and math packages (`gno.land/p/gnoswap/gnsmath/v1`, `uint256/v1`) as on-chain dependencies.

## Team

Solo builder.
