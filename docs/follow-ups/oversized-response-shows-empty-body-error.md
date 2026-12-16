# 5MB를 넘는 페이지가 "본문을 찾지 못했습니다"로 안내됨

**Symptom**: 응답이 5MB 상한을 넘으면 화면에 "본문을 찾지 못했습니다 / 로그인이 필요하거나, 스크립트로 내용을 그리는 페이지일 수 있습니다."가 뜹니다. 실제 이유는 크기 초과인데 사용자는 로그인이나 스크립트 문제로 오해하게 됩니다.

**Observed evidence**: 코드를 읽어 확인했습니다. `lib/convert.ts`의 `readLimited`는 `content-length`가 `MAX_RESPONSE_BYTES`(5 MiB)를 넘거나 스트림을 읽다 상한을 넘으면 `{ code: "empty" }`를 던집니다. `components/converter.tsx`는 `empty` 코드를 위 문구로 보여 줍니다. PR ranny7998-naver/feedme-clone#1의 `code-review medium`에서 지적됐고 기록만 했습니다. 5MB를 넘는 실제 페이지로 화면에서 재현하지는 않았습니다.

**Suspected cause**: spec `url-to-markdown-llm`은 응답 크기 상한을 "구체 값은 구현에서 정한다"고만 두었고, 초과했을 때 어떤 오류로 안내할지는 정하지 않았습니다. 구현은 인수 조건 4의 네 가지 오류 중 가장 가까운 `empty`에 붙였습니다. HTML이 아닌 문서(PDF 등)를 `empty`로 안내하는 것은 spec 가정에 적혀 있지만, 크기 초과는 적혀 있지 않습니다.

**What was tried**: 아무것도 바꾸지 않았습니다. 지금도 결과를 만들지 않는다는 점은 지켜집니다.

**Proposed next step**: 크기 초과를 별도 오류(예: "페이지가 너무 커서 변환하지 않았습니다")로 안내할지, 지금처럼 `empty`에 묶어 둘지 사람이 정해야 합니다. 별도 오류로 정하면 spec에 그 문구를 더한 뒤, `ConvertError`에 `too-large` 코드를 추가하고 `lib/convert.test.ts`에 `content-length` 초과와 스트림 초과 두 경우의 테스트를 먼저 넣습니다.
