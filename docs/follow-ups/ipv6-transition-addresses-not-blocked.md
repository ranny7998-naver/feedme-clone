# 6to4·Teredo 같은 IPv6 전이 주소에 담긴 사설 IPv4를 막지 않음

**Symptom**: `isBlockedIp`는 IPv4-mapped(`::ffff:0:0/96`), IPv4-compatible, NAT64(`64:ff9b::/96`) 주소 안의 IPv4는 꺼내 검사하지만, 6to4(`2002::/16`)와 Teredo(`2001::/32`) 주소는 공개 주소로 판단합니다. 그래서 루프백이나 링크 로컬 IPv4를 담은 6to4 주소가 통과합니다. spec `url-to-markdown-llm`의 인수 조건 6에 걸리는 경로입니다.

**Observed evidence**: 2026-12-16 로컬(Windows, vitest)에서 `lib/url-guard.ts`의 `isBlockedIp`를 직접 호출했습니다.
- `isBlockedIp("2002:7f00:1::")` (6to4로 감싼 `127.0.0.1`) → `false`
- `isBlockedIp("2002:a9fe:a9fe::")` (6to4로 감싼 `169.254.169.254`) → `false`
- `isBlockedIp("2001:0:4136:e378:8000:63bf:3fff:fdd2")` (Teredo) → `false`

이 주소로 실제 내부 서비스에 닿는지는 서버의 IPv6 경로와 6to4 릴레이 유무에 달려 있어 확인하지 못했습니다.

**Suspected cause**: `isBlockedIp`가 IPv4를 품은 IPv6 형식 가운데 mapped, compatible, NAT64만 다룹니다. PR ranny7998-naver/feedme-clone#1의 `code-review medium`에서 지적됐지만 기록만 하고 넘어갔습니다.

**What was tried**: 아무것도 바꾸지 않았습니다.

**Proposed next step**: `lib/url-guard.test.ts`에 위 세 주소가 막혀야 한다는 테스트를 먼저 추가합니다. 그다음 `isBlockedIp`에서 `2002::/16`은 2–5번째 바이트를 IPv4로 꺼내 `isBlockedIpv4`로 검사하고, Teredo(`2001:0::/32`)는 대역 전체를 막습니다. 공개 웹 페이지를 이 대역으로만 제공하는 경우는 사실상 없으므로, 6to4도 대역 전체를 막는 편이 더 단순하다면 그쪽을 택해도 됩니다.
