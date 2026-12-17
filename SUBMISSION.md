# Gnome Tavern · Funnel v11 제출 수정안

[DoraHacks 제출 페이지](https://dorahacks.io/build/54780)용 [영문 원고](docs/DORAHACKS.md)입니다. 이 저장소의 수정으로 DoraHacks에 게시된 내용은 바뀌지 않습니다.

| 항목 | 입력 내용 |
| --- | --- |
| BUIDL | Funnel |
| Tagline | Split one token across GnoSwap price ranges. Save the allocation on Gno.land and exit the positions together. |
| Category | dApp (DeFi) · Realm |
| Mainnet | https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11 |
| Onyx | https://onyx.testnets.gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11 |
| Demo | https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11:strategy?id=1 |
| Repository | https://github.com/mycyi1994-hash/Pluto/tree/main |

## v11 확인 자료

- 메인넷 등록 블록 [2349714](https://rpc.gno.land/tx?hash=0x9e734ec5f44148b31af930a021098f572a68ce5664b8588a41a7ec84136cb5be), 활성화 블록 [2350637](https://rpc.gno.land/tx?hash=0xfa1d0668a1d7e8093947b4957c75b3332dc23c52fbe187910cf9fabf789c4bde)입니다. [배포 소스](https://gno.land/r/g1rpcqgln2ktjzcf68ftmmay747dv2ar2nnq8wx8/funnel/v11$source)와 [파일별 해시](scripts/funnel-v11.sha256)를 대조했습니다.
- 같은 지갑에서 [세 구간 예치](https://rpc.gno.land/tx?hash=0xa733d41e7928e408dc8063e536e389b510afe8e80f564d3842ddb5da917cb967)와 [일괄 회수](https://rpc.gno.land/tx?hash=0xe7dc06ab55def2e9bfe8f49484767ac68190741918b3fce082259d3510a47568)를 실행했습니다. 전략 #1의 NFT #1613, #1614, #1615는 모두 비워졌습니다. 복사 버튼은 새 견적을 엽니다.
- [검증 내역](docs/V11.md)에 메인넷과 Onyx의 실행 결과, 수수료, 저장 보증금, 미검증 경로를 구분했습니다.
- [공개 Studio](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/)와 [영상](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/funnel-v11.mp4)은 v11 기준입니다. 영상은 기록된 거래를 설명하며 실제 지갑 서명 장면은 없습니다. 메인넷에서는 견적과 [거래 증거](https://funnel-gnoswap.fuzzy-tern-9534.chatgpt.site/#proof)를 확인하고 Onyx에서는 서명 없이 모의 실행할 수 있습니다.

## 이전 실적

2차 지원금 50 GNOT 수령 후 12월 16일 메인넷에 zapmath/v3(블록 2324393), Funnel v9(블록 2324394)를 배포했습니다. [이전 버전 영수증 6건](docs/evidence/mainnet-v9-calls.json)은 이번 v11 거래와 별도로 보관합니다.

## Prior work disclosure

Built from scratch during the Gnome Tavern submission window (Dec 15–18, 2026). No code from earlier projects. Uses GnoSwap's public realms and math packages (`gno.land/p/gnoswap/gnsmath/v1`, `uint256/v1`) as on-chain dependencies.

## Team

Solo builder.
