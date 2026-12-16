# DNS rebinding으로 사설 주소 차단을 우회할 수 있음

**Symptom**: `POST /api/convert`는 호스트 이름을 한 번 해석해 공개 주소인지 검사한 뒤, `fetch`가 같은 이름을 다시 해석해 연결합니다. 두 해석 사이에 DNS 응답이 바뀌면 검사는 공개 주소로 통과하고 실제 연결은 루프백, 사설망, 링크 로컬(클라우드 메타데이터 `169.254.169.254` 포함)로 갈 수 있습니다. spec `url-to-markdown-llm`의 인수 조건 6(사설망·루프백·링크 로컬 주소로 향하는 URL은 가져오지 않음)을 어기는 경로입니다.

**Observed evidence**: PR ranny7998-naver/feedme-clone#1의 `code-review medium`에서 나온 지적이고, 코드를 읽어 확인했습니다. `lib/url-guard.ts`의 `isBlockedUrl`은 `node:dns/promises`의 `lookup`으로 주소를 얻어 검사만 하고 결과를 넘기지 않습니다. `lib/convert.ts`의 `fetchPage`는 검사 직후 `fetchImpl(url, ...)`에 호스트 이름이 든 URL을 그대로 넘기므로, undici가 연결할 때 다시 해석합니다. TTL 0으로 응답을 번갈아 주는 rebinding 호스트로 실제 우회를 재현해 보지는 않았습니다.

**Suspected cause**: 검사에 쓴 IP와 연결에 쓰는 IP가 묶여 있지 않습니다(TOCTOU). 리다이렉트 hop마다 다시 검사하지만, hop마다 같은 틈이 생깁니다.

**What was tried**: 우회책은 적용하지 않았습니다. 지금 막고 있는 것은 IP 리터럴, `localhost`·`.local`·`.internal` 이름, 그리고 검사 시점에 사설 주소로 해석되는 이름까지입니다.

**Proposed next step**: 검사를 통과한 IP로만 연결하도록 바꿉니다. 예를 들어 undici `Agent`의 `connect.lookup`에 차단 검사를 넣은 lookup 함수를 주고, 그 dispatcher를 `fetch`에 넘깁니다. 그러면 TLS SNI와 `Host` 헤더는 원래 이름을 유지하면서 연결 IP를 검사할 수 있습니다. 첫 해석은 공개 주소, 두 번째 해석은 `127.0.0.1`을 돌려주는 resolver를 주입해 차단되는지 확인하는 테스트를 `lib/convert.test.ts`에 먼저 추가합니다.
