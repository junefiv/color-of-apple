# 빌더 소개 페이지 배포 설계안

작성 2026-11-27. 같은 날 운영자 결정에 맞춰 다시 썼다. 첫 판의 폼 접수와 게시판은 범위에서 빠졌다.

사용자는 레이아웃 빌더에서 AI 없이 직접 페이지를 조립한다. 무료 사용자는 코드(HTML·React)를 내려받아 직접 올린다. 유료 사용자는 버튼 한 번으로 그 페이지를 운영자의 Vercel에 **원페이지 정적 소개 사이트**로 배포한다. 이 문서는 그 기능의 설계 제안이다. 코드는 바꾸지 않는다.

## 표기

- **[결정]** 운영자가 정한 것.
- **[코드]** 저장소의 코드나 문서에서 읽은 사실. 경로를 함께 적는다.
- **[외부 · 확인 필요]** Vercel, Paddle, 한국 법령처럼 저장소 밖의 사실. 작성자가 아는 내용이지만 이번에 공식 문서로 다시 확인하지 않았다. 착수할 때 확인한다.
- **[제안]** 이 문서가 권하는 설계. 결정된 것이 아니다.

---

## 1. 운영자 결정 (2026-11-27)

- **[결정]** 범위는 **정적 소개 페이지만**이다. 게시판, 문의 접수, 사용자용 DB는 만들지 않는다. 답변 게시판에 필요한 작성자·답변자 권한 분리가 이 서비스 규모에 맞지 않는다고 판단했다.
- **[결정]** 배포 대상은 **웹 페이지만**이다. 앱 화면(`platform: "app"`)은 배포하지 않는다.
- **[결정]** 배포처는 운영자의 Vercel이다. 지금은 Hobby 플랜이고, 이 기능이 구현되면 Pro로 올린다.
- **[결정]** 무료와 유료의 경계는 **"직접 올리기"와 "버튼 한 번으로 배포"**다. 무료 사용자는 페이지를 만들고 코드(HTML 폴더·React 프로젝트)를 내려받아 Vercel이나 Netlify 같은 곳에 직접 올린다. 유료 사용자는 버튼 한 번으로 배포한다. 따라서 지금 Pro 전용인 코드 내보내기는 무료로 연다.
- **[결정]** 사이트는 **원페이지**다. 메뉴를 누르면 다른 페이지로 가지 않고, 같은 페이지의 해당 섹션으로 스크롤한다. 메뉴마다 별도 페이지가 있는 다중 페이지 사이트는 만들지 않는다. 지금의 블록과 문서 구조가 모두 한 페이지(index)용이기 때문이다.
- **[결정]** 원페이지이므로 **스크롤해도 헤더가 화면 위에 고정**되어야 한다. 지금은 PC와 모바일 모두 헤더가 스크롤을 따라 사라진다.
- **[결정]** 시작 시트의 "추천 구성"과 "다른 안 보기"도 원페이지 기준에 맞게 구성과 문구를 바꾼다(5.5).
- 고정 헤더와 추천 구성 변경은 UX 세션이 `pxd/20261127-1042-improve` 브랜치에 커밋 `3af34f3`으로 구현했다. 아직 main에 합쳐지지 않았다(5.4, 5.5).
- **[결정]** 가격은 사이트 월 1,000원, 연 10,000원이다.
- **[결정]** 도메인은 사용자가 직접 산다. 도메인을 사지 않으면 `vercel.app` 주소로 배포된다는 점을 안내한다.
- **[결정]** 월 구독 형태이고, **구독을 해지하면 사이트와 데이터가 자동으로 사라진다**는 점을 안내한다.
- **[결정]** 빌더 UX 개선 작업을 마친 뒤 이어서 진행한다. 그 작업은 `pxd/20261127-1042-improve` 브랜치에 커밋 2개로 들어가 있고, 이 문서를 쓰는 시점에는 main에 합쳐지지 않았다.

---

## 2. 현재 상태 (코드에서 읽은 사실)

### 2.1 빌더 문서와 저장

- **[코드]** 페이지는 `LayoutDocument` 하나다. 형태는 `{ version: 1; nodes; menu; page? }`이다 (`src/lib/page-layout.ts:53`). 검증 함수 `validLayoutDocument`는 깊이 16, 노드 300개, 중복 없는 id를 검사한다 (`page-layout.ts:173-202`).
- **[코드]** 문서는 브라우저 localStorage에만 저장된다. 키는 플랫폼마다 하나씩인 `coa-layout-v1-web`과 `coa-layout-v1-app`이다 (`src/components/builder/layout-builder.tsx:155-167`). 그래서 **사용자 한 명이 가질 수 있는 웹 페이지는 1개**다. 다른 기기로 옮기려면 구조 JSON을 내보내고 불러와야 하는데, JSON 내보내기는 Pro 전용이다.
- **[코드]** 다중 페이지 개념이 없다. 사이트 하나가 곧 한 페이지(PC 배치와 모바일 배치)다.
- **[코드]** 이미지는 문서 안에 data URL로 들어간다. `readImageFile`이 600~1,800px로 줄인 뒤 WebP(안 되면 JPEG)로 다시 인코딩하고, 한 장의 상한은 3,000,000자(약 2.2MB)다. `validImageData`는 `image/svg+xml`도 통과시키므로, 구조 JSON 불러오기로 SVG가 들어올 수 있다 (`src/lib/image-data.ts`).

### 2.2 내보내기 파이프라인 (배포가 재사용할 부분)

- **[코드]** 내보내기 메뉴는 React 프로젝트, AI용 브리프(Markdown), HTML 폴더, 구조 JSON, 구조 불러오기다. 불러오기를 뺀 나머지는 Pro 전용이다 (`layout-builder.tsx`의 `EXPORTS`, `lb-file-menu`).
- **[코드]** 흐름:
  1. `setExporting(format)`이 PC와 모바일 아트보드를 화면 밖 스테이지에 렌더한다.
  2. `captureExport`가 편집 UI를 걷어 낸 마크업, 실제로 쓰는 CSS, 팔레트 토큰을 모은다. 이미지는 `coa-image:N` 참조로 바꾼다 (`src/lib/html-export.ts:85-108`).
  3. `requestExport`가 이미지 대신 MIME 타입만 실어 `POST /api/builder/export`로 보낸다. 요청 본문 상한은 4.3MB다 (`layout-builder.tsx:296-320`).
- **[코드]** 서버(`src/app/api/builder/export/route.ts`)는 Firebase ID 토큰과 서버에 저장된 `users/{uid}`의 플랜(`effectiveProfilePlan === "pro"`)을 확인한다. 이어서 `parseExportPayload`로 요청을 검증한다(마크업 3,000,000자, CSS 1,500,000자, 이미지 80장, 문서 재검증; `src/lib/codegen/payload.ts`). 그다음 `generateExport`로 ZIP을 만든다 (`src/lib/codegen/generate.ts`). 이미지 바이트는 서버로 가지 않고, 브라우저가 ZIP에 직접 덧붙인다.
- **[코드]** HTML 번들의 구성은 `index.html`, `css/tokens.css`, `css/page.css`(`renameCss`와 `shellCss` 결과), `images/`다. 배포할 결과물이 사실상 이 번들이다. `shellCss`는 export되어 있지 않다 (`generate.ts:35`).
- **[코드]** 번들 README에는 메뉴 열기, 드롭다운, 슬라이더 같은 **동작은 기본 상태로만** 들어 있다고 적혀 있다 (`generate.ts:55`). HTML 번들에는 스크립트가 없다.
- **[코드]** `cleanMarkup`은 빌더 전용 속성을 지우고 클래스 접두사를 바꿀 뿐, 위험한 마크업을 걸러 내지 않는다. `<script>`, `on*` 속성, `javascript:` 링크가 그대로 남는다 (`src/lib/codegen/markup.ts:27-43`). 사용자가 받은 코드를 자기 컴퓨터에서 쓸 때는 문제가 없다. 하지만 **운영자 계정에 배포할 때는 클라이언트가 보낸 마크업을 믿을 수 없다.** 수정된 클라이언트는 아무 HTML이나 보낼 수 있기 때문이다.

### 2.3 정적 소개 페이지로 쓰기에 빠진 것

- **[코드]** **버튼과 메뉴에 링크가 없다.** 헤더 메뉴 항목은 `label`과 하위 항목만 갖는다 (`src/lib/header-config.ts:23-41`). 히어로·CTA·카드·푸터·플로팅 설정과 블록 스키마에도 `href`나 `link` 필드가 없다. 예외는 `blocks-more.ts:149`의 "아래 링크 (쉼표)" 문구 필드 하나인데, 이것도 주소가 아니라 표시할 글자다. 지금 배포하면 **누를 수 있어 보이지만 어디로도 가지 않는 버튼**만 있는 페이지가 된다.
- **[코드]** 동작이 필요한 블록이 스크립트 없이 내보내진다.
  - 헤더: 드롭다운, 메가메뉴, 모바일 메뉴 네 종류(`overlay`, `expand`, `drawer`, `split`)
  - 탭, FAQ
  - 위에 뜨는 레이어: `popup`, `intro`, `consent`. 셋 다 `position:absolute; inset:0`으로 페이지를 덮는데(`src/styles/blocks.css:377`, `:396`) 사라지게 하는 애니메이션이 없다. 그래서 정적 페이지에서는 **페이지를 영원히 덮는다.**
  - 스크롤 진행 표시(`progress`)
- **[코드]** 영상 블록(`video`)에는 영상 주소 필드가 없다. 포스터 이미지와 재생 버튼 모양뿐이다 (`src/lib/blocks.ts:75`).
- **[코드]** 문의 폼(`form`)은 입력 칸을 `<span>`으로 그린 모양뿐이다 (`src/components/builder/block-frames.tsx:132-147`). 게시판(`board`)과 게시글(`post`)은 빌더에서 직접 입력하는 정적 내용이다 (`src/lib/blocks.ts:159-176`).
- **[코드]** main에는 헤더를 화면 위에 고정하는 설정이 없다. 고정되는 것은 PC 사이드바 헤더뿐이다 (`src/styles/header-menus.css:108`). UX 브랜치의 커밋 `3af34f3`이 고정 설정을 추가했다(5.4).
- **[코드]** 빌더 UX 브랜치(`pxd/20261127-1042-improve`)는 시작 시트, 페이지 레시피, 툴바를 바꾼다. 링크 필드나 동작 스크립트는 추가하지 않는다 (`git diff main pxd/20261127-1042-improve`).
- **[코드]** 그 브랜치의 시작 시트(`src/components/builder/start-sheet.tsx`)는 웹 추천 구성 6개를 보여 준다. 가게 소개, 프로모션 랜딩, 서비스 소개, 회사 소개, 포트폴리오, 쇼핑몰 홈이다 (`src/lib/page-recipes.ts:44-75`). "자동 완성"을 고르면 "‘다른 안 보기’를 누를 때마다 구조와 스타일이 달라져요"라고 안내한다. 처음 확인했을 때 원페이지 배포와 어긋나는 점이 세 가지 있었다.
  - 헤더 메뉴 문구가 구성마다 4개로 고정되어 있었다. 반면 섹션은 확률로 뽑혀서, 메뉴에는 "후기"가 있는데 페이지에는 후기 섹션이 없는 경우가 생겼다.
  - 회사 소개와 포트폴리오 구성에 문의 폼(`form`)이 들어갔다. 폼은 배포 페이지에서 모양뿐이다(5.2).
  - 쇼핑몰 홈은 상품 목록과 장바구니(`productlist`의 `cart` 스타일)를 넣는다. 원페이지 정적 사이트로는 실제 판매를 할 수 없다.

  앞의 두 가지는 커밋 `3af34f3`으로 고쳐졌다(5.5). 쇼핑몰 홈은 그대로다.

### 2.4 Firebase, 결제, 정책

- **[코드]** Firebase 프로젝트는 `matchu-a1fbb`다. 쓰는 것은 Auth와 Firestore뿐이다. Storage 설정값은 있지만 쓰는 코드가 없다 (`src/lib/firebase/client.ts`, `admin.ts`). 클라이언트가 직접 읽고 쓸 수 있는 경로는 `users/{uid}`와 `users/{uid}/projects`뿐이다. 문의, 커뮤니티, 결제 기록은 규칙에서 `if false`로 닫혀 있고 서버 API가 Admin SDK로 다룬다 (`firestore.rules`).
- **[코드]** 클라이언트가 바꿀 수 있는 프로필 필드는 `displayName`, `email`, `photoURL`, `updatedAt`뿐이다 (`firestore.rules`의 `validProfileUpdate`). 따라서 서버가 `users/{uid}`에 새 권한 필드를 추가해도 클라이언트는 그 필드를 바꿀 수 없다.
- **[코드]** 결제는 Paddle 구독 하나다(Pro, 월 KRW 990). 서버가 다루는 가격 ID는 하나(`PADDLE_PRO_MONTHLY_PRICE_ID`, `src/lib/billing/server/config.ts:17`)다. 결제를 다시 열 때는 항목 1개, 수량 1, KRW를 검사한다 (`service.ts:47-48`). 결제 계정 문서는 구독 ID를 하나만 갖는다 (`billing/{env}/accounts/{uid}.subscriptionId`, `store.ts:92-98`). 웹훅은 그 구독으로 `users/{uid}.plan`과 `proExpiresAt`을 기록한다.
- **[코드]** 권한 만료 시각은 `entitlementExpiry`가 계산한다. active와 past_due 상태를 인정하고, 결제가 취소됐으면 권한이 없으며, `cancelAt`과 `paidThrough` 가운데 빠른 쪽을 쓴다 (`src/lib/billing/entitlements.ts:29-33`).
- **[코드]** Paddle 공개 수수료는 거래당 5% + USD 0.50이다. 요율 협의는 답변 대기 중이다 (`docs/billing.md`). 운영자는 사업자등록이 없는 한국 개인 개발자이고, 약관은 초안이다.
- **[코드]** 신고를 받는 패턴은 이미 있다. 비로그인 입력은 `POST /api/inbox`가 받는다(길이 검사, IP·이메일 해시 5분 쿨다운; `src/app/api/inbox/route.ts`). 커뮤니티 신고는 `communityReports`(1인 1회, 시간당 10회; `src/lib/community/service.ts:249-261`)에 쌓인다. 신고를 처리하는 관리자 화면은 없다.
- **[코드]** 메일 발송 수단, 예약 작업(cron), `vercel.json`이 없다.

---

## 3. 배포 방식

### 3.1 두 후보

**A. 공용 서빙 앱.** 배포하면 HTML과 이미지를 운영자 저장소(Firebase Storage)에 넣는다. 사이트 전용 Next 라우트가 요청마다 그 파일을 꺼내 응답한다. 주소는 `coa-sites.vercel.app/내사이트` 같은 경로형이다.

**B. 사이트마다 Vercel 프로젝트.** 배포하면 서버가 Vercel REST API로 사이트마다 프로젝트를 만들고, HTML 번들을 **정적 파일 그대로** 프로덕션에 배포한다. 주소는 `내사이트.vercel.app`이고, 커스텀 도메인은 그 프로젝트에 붙인다.

| 기준 | A. 공용 서빙 앱 | B. 사이트별 Vercel 프로젝트 |
| --- | --- | --- |
| 도메인 없을 때 주소 | `공용이름.vercel.app/내사이트` | `내사이트.vercel.app` (운영자 결정 문구와 같다) |
| 파일 저장 | Firebase Storage(Blaze 요금제 필요할 가능성) | Vercel 배포 자체에 저장되어 별도 저장소가 필요 없다 |
| 방문 트래픽 | 운영자 앱의 함수가 매번 응답하거나 캐시 설정이 필요 | Vercel CDN이 정적 파일로 응답한다. 함수 실행이 없다 |
| 출처(origin) 격리 | 사이트끼리 같은 출처를 쓴다 | 사이트마다 다른 `*.vercel.app` 출처다 [외부 · 확인 필요: vercel.app은 Public Suffix List에 있음] |
| 커스텀 도메인 | 한 프로젝트에 도메인을 계속 추가하고 Host로 라우팅 | 그 사이트 프로젝트에 붙이면 끝 |
| 되돌리기 | 직접 버전 관리를 만들어야 함 | Vercel이 이전 배포를 보관하므로 이전 배포를 다시 프로덕션으로 올리면 됨 [외부 · 확인 필요] |
| 삭제 | 저장소 파일과 기록 삭제 | 프로젝트 삭제 API 한 번 |
| 반영 속도 | 즉시 | 배포 생성에 수 초 [외부 · 확인 필요] |
| 비밀 관리 | 기존 Firebase 키만 | 서버에 Vercel 토큰이 필요하다. 유출되면 그 팀의 모든 프로젝트가 위험하다 |
| 운영 한도 | 앱 하나 | 팀당 프로젝트 수, 하루 배포 수, 배포당 파일 수의 한도 [외부 · 확인 필요] |

### 3.2 권장: B (사이트별 정적 배포) [제안]

첫 판에서는 A를 권했다. 폼 접수와 게시판처럼 요청마다 서버가 판단해야 하는 기능이 있으면 한 앱에서 처리하는 편이 쉬웠기 때문이다. **그 기능이 범위에서 빠졌으므로 권장을 B로 바꾼다.** 이유는 다음과 같다.

1. 운영자가 안내하려는 "도메인이 없으면 vercel.app으로 배포"와 결과 주소가 그대로 맞는다.
2. 이미지 저장소가 필요 없다. Firebase를 Blaze로 바꿀 이유가 사라지고, 방문 트래픽이 운영자 앱의 함수나 Firestore 읽기를 쓰지 않는다.
3. 사이트마다 출처가 달라서, 한 사이트의 내용이 다른 사이트나 운영자 앱의 로그인 세션에 닿지 않는다.
4. 사용자가 산 도메인을 붙이고, 해지할 때 지우고, 신고가 들어왔을 때 내리는 일이 모두 프로젝트 단위 API 호출 하나로 끝난다.

B의 위험은 두 가지다.

- **Vercel 토큰.** 토큰은 서버 환경 변수에만 두고, 사이트 전용 팀의 범위로 만든다. 배포 API 라우트 밖에서는 쓰지 않는다.
- **같은 Vercel 팀 문제.** 사이트를 앱과 같은 팀에 두면, 신고가 쌓여 Vercel이 팀을 제재할 때 **운영자 앱(`color-of-apple.vercel.app`)까지 함께 멈출 수 있다**. 사이트 전용 Vercel 팀을 따로 두면 이 위험이 사라지지만, 팀마다 Pro 요금이 따로 든다 [외부 · 확인 필요]. 어느 쪽으로 할지는 9절의 질문으로 남긴다.

**[외부 · 확인 필요]** 착수 전에 Vercel 공식 문서로 다음을 확인한다.
- Hobby의 상업적 이용 금지와 Pro의 요금·한도(팀당 프로젝트 수, 하루 배포 수, 배포당 파일 수와 파일 크기, 프로젝트당 도메인 수).
- 고객 사이트를 프로젝트로 만들어 호스팅하는 방식이 Vercel 이용 약관과 허용 사용 정책에 맞는지. Vercel은 여러 고객 사이트를 다루는 플랫폼용 안내를 따로 두고 있다.
- 새 프로젝트의 배포 보호 기본값. 프로덕션 주소는 공개되고 프리뷰 주소는 보호되는 것으로 안다. 그래서 반드시 프로덕션으로 배포해야 한다.
- 프로젝트 이름이 이미 쓰이는 `vercel.app` 이름일 때 Vercel이 주소를 어떻게 정하는지. 접미사가 붙는 것으로 안다.

### 3.3 배포 흐름 [제안]

1. **캡처.** 유료 사용자가 "배포"를 누르면 브라우저가 지금의 내보내기와 같은 경로로 `captureExport`를 실행한다. 웹만 대상이다.
2. **이미지 업로드.** 브라우저가 이미지를 한 장씩 `POST /api/sites/files`로 보낸다. 한 장은 최대 약 2.2MB라 함수의 요청 본문 한도(약 4.5MB) [외부 · 확인 필요] 안에 든다. 서버는 다음을 처리한다.
   - 매직 바이트로 PNG, JPEG, WebP, GIF인지 확인한다. **SVG는 받지 않는다.**
   - SHA-1을 계산해 Vercel 파일 업로드 API로 올린다. Vercel은 같은 해시의 파일을 다시 받지 않으므로, 바뀌지 않은 이미지는 재배포할 때 다시 올라가지 않는다 [외부 · 확인 필요].
3. **배포 요청.** 브라우저가 `POST /api/sites/deploy`로 마크업, CSS, 토큰, 문서, 이미지 해시 목록을 보낸다. 서버는 다음 순서로 처리한다.
   1. ID 토큰과 사이트 권한(7절)을 확인한다.
   2. `parseExportPayload`로 검증한다.
   3. 마크업과 CSS를 소독한다(4절).
   4. `coa-image:N`을 `images/{hash}.webp` 같은 상대 경로로 바꾼다.
   5. 지금의 `htmlBundle`과 같은 구성으로 파일을 만들고, 여기에 동작 스크립트 `js/site.js`(5절), 보안 헤더를 담은 `vercel.json`(4.3), 하단 배지(6.2)를 더한다.
   6. 이 파일들을 Vercel에 올리고 프로덕션 배포를 만든다. 첫 배포라면 프로젝트부터 만든다(프레임워크 없음, 빌드 없음).
4. **완료 확인.** 브라우저가 `GET /api/sites/status`로 배포가 준비됐는지 몇 초 간격으로 확인한다. 준비되면 주소를 보여 준다.
5. **기록.** Firestore `sites/{uid}` 문서 하나에 배포 상태를 남긴다. 사용자당 웹 페이지가 하나이므로 문서도 하나다.

```text
sites/{uid}
  vercelProjectId, projectName, url          # 예: https://내사이트.vercel.app
  domains: string[]                           # 사용자가 연결한 도메인
  status: "live" | "expired" | "suspended"
  lastDeploymentId, lastDeployedAt, deployCount
  expiredAt?, deleteAfter?                    # 해지 뒤 삭제 예정 시각 (8절)
  suspendedAt?, suspendReason?
siteReports/{id}                              # 신고 (6.2)
```

이 두 컬렉션은 `firestore.rules`에서 `allow read, write: if false`로 닫고, 서버 API만 Admin SDK로 다룬다. 기존 결제·커뮤니티 기록과 같은 방식이고, 사용자에게 DB 기능을 주는 것이 아니라 운영자의 내부 기록이다.

### 3.4 다시 배포, 되돌리기, 소스 보관 [제안]

- **다시 배포.** 같은 버튼을 다시 누르면 새 프로덕션 배포가 만들어진다. "변경 사항 배포"처럼 표시한다. 편집할 때마다 자동으로 배포하지는 않는다. 반쯤 고친 화면이 방문자에게 보이기 때문이다.
- **되돌리기.** "이전 버전으로" 버튼은 직전 배포를 다시 프로덕션으로 올린다 [외부 · 확인 필요: Vercel의 프로덕션 승격과 롤백 API]. 오래된 배포의 보관 기간은 Vercel의 보존 정책을 따른다.
- **소스 보관.** 이 설계는 페이지 원본(`LayoutDocument`)을 서버에 저장하지 않는다. 원본은 그 브라우저의 localStorage에만 있다. 사용자가 브라우저 데이터를 지우면 **사이트는 살아 있지만 더 이상 고칠 수 없다.** 그래서 두 가지를 권한다.
  1. 배포할 때 구조 JSON을 함께 내려받게 한다.
  2. 구조 JSON 내보내기를 모든 로그인 사용자에게 연다(7.3). 지금은 Pro 전용이다.

  원본을 서버에 저장하는 기능은 이미지 저장소가 필요해서 이 범위에서 뺐다.

---

## 4. 배포 전 소독과 보안 헤더

### 4.1 소독이 필요한 이유

사이트마다 출처가 달라도, 운영자 계정에 스크립트가 든 피싱 페이지가 올라가면 Vercel이 운영자 계정을 제재할 수 있다. 사이트가 브라우저 경고 목록(Safe Browsing)에 오를 수도 있다. 배포되는 마크업은 운영자 서버 코드가 만든 것만 남겨야 한다.

### 4.2 소독 규칙 [제안]

`src/lib/codegen/markup.ts`의 `tokenize`와 `serialize`를 다시 써서, DOM 없이 허용 목록 방식으로 소독한다.

- **허용 태그**: 빌더 프레임이 실제로 내는 태그만 허용한다. `div`, `span`, `p`, `h1`~`h6`, `a`, `img`, `ul`, `ol`, `li`, `button`, `nav`, `header`, `footer`, `section`, `table` 계열, 아이콘용 `svg`와 그 도형 요소 등이다. 정확한 목록은 `tests/html-export.test.ts`, `tests/block-frames.test.ts`의 픽스처에서 뽑는다.
- **항상 제거**: `script`, `iframe`, `object`, `embed`, `link`, `meta`, `base`, `style` 태그(CSS는 따로 받는다), `form`, `input`, `textarea`, `select`, 모든 `on*` 속성, `srcdoc`, SVG의 `foreignObject`·`use`·`animate`.
- **URL**: `href`는 5.1의 링크 필드가 만든 값만 남긴다. 허용 스킴은 `https:`, `http:`, `mailto:`, `tel:`, 같은 페이지 안의 `#섹션`이다. `src`는 `coa-image:N`만 허용하고 외부 이미지는 막는다.
- **CSS**: `@import`, `@font-face`, `expression(`, `url(`을 제거한다. 단 `coa-image:N`을 가리키는 `url(`은 남긴다.
- **변조 신호**: 소독 전후의 차이가 정상 클라이언트에서는 나올 수 없는 수준이면 배포를 거절하고 기록을 남긴다.

### 4.3 보안 헤더 [제안]

배포에 포함하는 `vercel.json`의 `headers`로 모든 경로에 다음을 건다 [외부 · 확인 필요: 정적 배포에서 `vercel.json` 헤더 적용].

```text
Content-Security-Policy: default-src 'none'; script-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline';
  font-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```

`script-src 'self'`는 배포 안의 JS 파일만 실행을 허용한다. 그 파일 목록은 서버가 정하고, 실제로 들어가는 것은 운영자가 작성한 `js/site.js` 하나뿐이다. 사용자 마크업 안의 인라인 스크립트는 소독 단계에서 이미 지워지고, CSP에 막혀 실행되지도 않는다.

---

## 5. 소개 페이지가 제대로 동작하기 위한 선행 작업

2.3의 빈칸은 배포 이전의 문제다. 이 빈칸을 채우지 않고 배포하면 결과물이 깨진 사이트로 보인다.

### 5.1 링크 필드 [제안]

링크 값 하나의 형태를 정한다: `{ type: "none" | "section" | "url" | "tel" | "mail"; value: string }`.

- `section`은 같은 페이지 안의 노드 id를 가리킨다. 배포할 때 대상 섹션에 `id` 속성을 붙이고 `#id`로 연결한다.
- `url`은 `https://`로 시작하는 외부 주소만 받는다. `http://`도 받을지는 정해야 한다.

이 링크 필드를 붙일 곳은 다음과 같다.

- 헤더 메뉴 항목과 하위 항목, 헤더 CTA (`src/lib/header-config.ts`)
- 히어로 버튼 (`hero-config.ts`), CTA 버튼 (`cta-config.ts`), 카드 항목 (`cards-config.ts`), 푸터 링크 (`footer-config.ts`), 플로팅 버튼 (`floating-config.ts`)
- 스키마 블록의 버튼 필드 (`src/lib/blocks.ts`, `blocks-more.ts`의 `cta`·`primary`·`secondary` 등)
- 영상 블록의 영상 주소 (5.3)

설정 패널마다 링크 입력이 하나씩 늘어나므로, 화면 작업은 빌더 UX 브랜치가 main에 합쳐진 뒤에 한다. 저장된 문서의 하위 호환은 다른 설정처럼 `with*Defaults`가 빈 링크로 채워서 맞춘다. React와 HTML 내보내기도 같은 링크를 쓰게 되므로, 무료 사용자의 코드 결과물도 함께 좋아진다.

**원페이지에서는 헤더 메뉴가 곧 섹션 목차다.** 그래서 메뉴 항목의 링크는 기본값을 `section`으로 두고, 처음에는 이름이 가장 비슷한 섹션에 자동으로 연결한다. 연결할 섹션이 없는 메뉴 항목은 설정 패널과 배포 확인 창에서 "연결된 섹션 없음"으로 표시한다. 섹션을 지우면 그 섹션을 가리키던 메뉴 항목도 같은 표시로 바뀐다. 메뉴의 하위 항목(드롭다운, 메가메뉴)도 같은 페이지 안의 섹션을 가리키게 되므로, 원페이지 구성의 헤더 스타일은 하위 메뉴가 없는 평평한 메뉴를 기본으로 권한다.

### 5.2 동작 스크립트 `site.js` [제안]

운영자가 작성하고 검수한 작은 스크립트 하나를 모든 배포에 넣는다. 의존성은 없고, 대상 요소는 클래스와 `data-` 속성으로 찾는다. 블록마다 다음처럼 처리한다.

| 블록 | 배포 결과 | 처리 |
| --- | --- | --- |
| 헤더 모바일 메뉴 4종, 드롭다운·메가메뉴 | **동작** | 버튼으로 열고 닫기, Esc, 바깥 클릭. 데스크톱 hover는 CSS로 처리할 수 있으면 CSS로 |
| 탭, FAQ | **동작** | 누르면 전환 또는 펼침 |
| 레이어 팝업 | **동작** | 닫기. "오늘 하루 보지 않기"는 localStorage에 기록 |
| 플로팅 "맨 위로" | **동작** | `#top` 링크로 처리. 스크립트가 필요 없다 |
| 슬라이드·스와이프 줄 | **동작** | 이미 CSS scroll-snap이다(`page-layout.ts`의 `layoutFlow`). 화살표 버튼만 스크립트로 처리 |
| 인트로·로딩 | **동작** 또는 제외 | 1~2초 뒤 사라지게 한다. 스크립트가 꺼진 환경에서도 사라지도록 CSS 애니메이션도 둔다 |
| 스크롤 진행 표시 | **동작** | 스크롤 위치로 막대나 점을 갱신 |
| 쿠키 동의 | **배포에서 숨김** | 이 서비스는 배포 사이트에 분석 도구를 넣지 않으므로 동의받을 대상이 없다. 동의 창을 띄우는 것 자체가 사실과 다르다 |
| 문의 폼 | **모양만**, 경고 | 제출 버튼에 링크 필드를 붙여 외부 폼(Google Forms, 네이버 폼, 카카오 채널 등)으로 보내는 방법을 권한다 |
| 게시판 목록, 게시글 | **정적 내용** | 빌더에서 입력한 글이 그대로 보인다. 항목에 링크 필드를 붙이면 외부 글로 연결할 수 있다 |

배포 버튼을 누르면 "모양만" 또는 "숨김"에 해당하는 블록을 목록으로 보여 주고, 그래도 배포할지 묻는다.

### 5.3 영상 [제안]

영상 블록에 YouTube 또는 Vimeo 주소 필드를 붙인다. 배포할 때는 포스터 이미지를 누르면 새 창에서 그 주소를 여는 링크로 만든다. 사이트 안에 영상을 바로 넣으려면 CSP에 `frame-src https://www.youtube-nocookie.com` 등을 열어야 한다. 이것은 첫 출시 뒤에 판단한다.

### 5.4 고정 헤더 [구현됨 · UX 브랜치 커밋 `3af34f3`, main 미반영]

**[코드]** 구현된 내용:
- **설정 값.** `src/lib/header-config.ts`에 `HeaderScroll = "sticky" | "flow"` 타입과 `scroll`(PC), `mobileScroll`(모바일) 설정이 있다. 헤더 설정 화면에는 "스크롤할 때 · PC / 모바일"로 보인다.
- **기본값.** 새로 만드는 헤더는 두 값 모두 `"sticky"`다(`defaultHeader`). 이 설정이 생기기 전에 저장된 헤더는 `withHeaderDefaults`가 `"flow"`로 읽는다. 즉 기존 페이지는 지금처럼 스크롤을 따라가고, 새 헤더부터 고정된다.
- **CSS.** 페이지 맨 위 헤더 노드에 클래스 `lb-sticky`가 붙고 `position:sticky; top:0; z-index:25`가 적용된다 (`src/styles/header-frame.css:119-120`). 섹션에는 `scroll-margin-top: var(--lb-sticky-offset, 88px)`이 걸린다 (`:121`). 아트보드에서 `full`, `contained`, `column` 세 페이지 모드를 PC와 휴대폰 모두에서 확인했다고 UX 세션이 보고했다.
- **띠 배너.** 헤더 위 띠 배너(`topBar`)는 헤더와 함께 고정된다. 처음 제안은 띠는 스크롤로 사라지고 헤더만 고정이었는데, 구현은 띠도 함께 고정이다.

**남은 것:**
- **내릴 때 숨기고 올릴 때 보이기.** 동작 스크립트가 필요하다(5.2). 아직 없다.
- **부드러운 스크롤.** 넣지 않았다. 빌더 아트보드의 드래그 자동 스크롤과 충돌하기 때문이다. 배포와 내보내기 결과물에만 `shellCss`로 넣는 방법이 있다. 그때 `prefers-reduced-motion`을 존중한다.
- **내보내기와 배포에서의 확인.** 지금 `lb-sticky`는 빌더 CSS다. 내보내기의 `collectCss`는 실제로 쓰인 클래스의 규칙만 가져가고 `renameCss`가 `lb-`를 `pg-`로 바꾸므로, 내보낸 페이지에서도 동작할 것으로 보인다. 다만 아직 확인하지 않았다. 내보내기의 `shellCss`는 `.pg-viewport`를 `overflow: visible`로 바꾸고 문서 전체가 스크롤되므로, sticky가 그 구조에서 붙는지 테스트로 확인해야 한다. 이 작업은 1단계 작업에 넣었다.

### 5.5 추천 구성과 "다른 안 보기" [대부분 구현됨 · 커밋 `3af34f3`]

**[코드]** 구현된 내용:
- **메뉴를 실제 섹션에서 만든다.** 구성으로 페이지를 채우면, 헤더 메뉴를 실제로 뽑힌 섹션으로 만든다 (`menuFor()`, `src/lib/page-recipes.ts:174`). 메뉴 이름은 `src/lib/page-recipe-copy.ts`의 `menuNames`에 구성 목적별로 있다. 메뉴는 하위 메뉴 없이 평평하고, 페이지 순서를 따르며, 최대 5개다. "다른 안 보기"를 누를 때마다 다시 만들어진다. 사용자가 이름을 고친 메뉴는 그대로 둔다 (`stockMenus`, `page-recipes.ts:185`).
- **문의 폼 제외.** 구성은 더 이상 문의 폼(`form`)을 뽑지 않는다. 회사 소개와 포트폴리오는 CTA로 끝난다.
- **테스트.** `tests/page-recipes.test.ts`가 세 가지를 검사한다. 모든 웹 구성과 무작위 추첨에서 메뉴가 페이지의 섹션과 맞는지, 헤더 기본값이 고정인지, 폼이 뽑히지 않는지.
- **안내 문구.** 시작 시트 안내는 "한 페이지짜리 소개 페이지를 만들어요"다. "메뉴를 누르면 그 섹션으로 내려가요"는 넣지 않았다. 링크 필드가 아직 없어서 지금은 메뉴를 눌러도 아무 일이 없기 때문이다. 링크 필드(5.1)가 들어가면 이 문구를 추가한다.

**남은 것:**
- **메뉴 링크.** 메뉴 항목이 섹션과 맞춰져 있지만, 실제 링크(`#섹션`)는 링크 필드가 있어야 걸린다(5.1). `menuFor()`가 메뉴 항목과 섹션 종류(`kind`)를 함께 돌려주므로, 링크 필드가 생기면 그 자리에서 연결 대상까지 바로 채울 수 있다.
- **쇼핑몰 홈.** 그대로 남아 있다. 운영자 결정이 필요하다(9절).
- **앱 탭 안내.** "앱 화면은 코드 내보내기 전용" 표시는 넣지 않았다. 배포 기능이 아직 없기 때문이다. 배포를 출시할 때 넣는다.
- **폼 블록 표시.** 컴포넌트 목록의 폼 블록에 "배포 페이지에서는 모양만 보여요"라고 표시하는 일도 배포를 출시할 때 한다.

---

## 6. 운영자 계정에서 남의 콘텐츠를 호스팅하는 위험

### 6.1 위험과 1차 대응

| 위험 | 예 | 대응 |
| --- | --- | --- |
| 피싱·사칭 | 은행이나 로그인 화면 흉내, 상품권 사기 | 스크립트 금지와 소독(4절), 입력 칸이 없는 정적 페이지, 예약어 이름 차단, 하단 배지와 신고 |
| 불법·유해 콘텐츠 | 음란, 도박, 불법 의약품 광고 | 금지 콘텐츠 약관, 신고, 차단 |
| 권리 침해 | 남의 사진과 로고 도용, 명예훼손 | 게시 중단 요청 창구 |
| 계정 제재 | Vercel이 신고를 받고 팀을 정지 | 빠른 차단, 사이트 전용 팀 검토(3.2) |

폼과 게시판이 빠지면서 방문자 데이터를 운영자 서버에 받는 일이 없어졌다. 따라서 방문자 개인정보 처리 위탁 문제도 사라졌다.

### 6.2 신고와 차단 흐름 [제안]

1. **배지.** 모든 배포 페이지 하단에 소독기가 마지막에 덧붙이는 작은 배지("Color of Apple로 만든 페이지 · 신고")를 넣는다. 사용자가 지울 수 없다. 유료 사용자에게도 강제할지는 9절에서 정한다.
2. **신고.** 배지의 "신고"는 운영자 앱의 `/report?site={주소}`로 간다. 로그인 없이 신고할 수 있게 한다. 피해자는 대부분 회원이 아니기 때문이다. `/api/inbox`처럼 길이 검사와 IP 해시 쿨다운을 둔 `POST /api/sites/report`가 `siteReports`에 저장한다. 피싱이나 사칭 신고, 또는 서로 다른 신고자 3명 이상이면 "긴급"으로 표시한다. 경쟁자가 신고로 사이트를 내리는 악용을 막기 위해 자동 차단은 하지 않는다.
3. **처리.** 첫 출시에는 관리자 화면 없이 `scripts/site-moderate.mjs`로 처리한다. 이 스크립트는 Admin SDK와 Vercel API로 목록 조회, 차단, 차단 해제를 한다. 차단은 프로젝트의 프로덕션 배포를 "운영 중단 안내" 페이지로 바꾸고 `status: "suspended"`를 기록하는 방식이다. 사용자는 차단된 사이트를 다시 배포할 수 없다. `scripts/check-billing.mjs`처럼 운영자 PC에서 실행한다.
4. **통지와 기록.** 차단 사유와 이의 제기 방법은 사용자가 앱을 열었을 때 배너로 알린다. 메일 수단이 생기면 메일로도 보낸다. 신고는 `open`에서 `actioned` 또는 `dismissed` 상태로 바꿔 기록을 남긴다.
5. **긴급 스위치.** 환경 변수 하나(`SITES_DEPLOY_ENABLED=false`)로 새 배포를 즉시 막을 수 있게 한다.

이름 규칙: 사이트 이름(프로젝트 이름이자 `vercel.app` 하위 이름)은 소문자, 숫자, 하이픈 3~40자로 한다. `color-of-apple`, `official`, `login`, `bank`, `paddle`, `google`, `kakao`, `naver`, `toss` 같은 사칭하기 쉬운 단어는 막는다.

**[외부 · 확인 필요]** 정보통신망법의 임시 조치, 저작권법의 복제·전송 중단 절차가 이 서비스에 적용되는지 확인한다. 사업자등록이 없는 개인이 호스팅을 유료로 파는 데 필요한 신고(통신판매업 등)도 확인한다. Paddle이 판매 주체(Merchant of Record)라는 점이 어디까지 해당하는지 함께 확인한다. 출시 전에 법률 검토를 받기를 권한다.

### 6.3 약관과 화면 문구에서 바꿀 것 [제안]

`src/components/billing/policy-document-view.tsx`(이용약관, 개인정보처리방침, 환불 정책)와 `docs/policy.md`를 고친다.

- **서비스 범위**: 지금 약관은 팔레트와 컬러북만 정의한다. 여기에 빌더, 코드 보기, 사이트 배포를 추가한다.
- **게시 콘텐츠 책임과 금지 콘텐츠**: 배포한 내용과 권리는 사용자에게 있다. 피싱·사칭, 불법, 음란, 도박, 혐오, 권리 침해, 악성 코드를 금지한다.
- **운영자 조치 권한**: 신고나 자체 확인이 있으면 사전 통지 없이 배포를 중단할 수 있다. 이의 제기 절차를 둔다.
- **해지와 삭제(8절)**: 해지 뒤 언제 사이트가 내려가고 언제 영구 삭제되는지 날짜 기준으로 적는다. 삭제는 되돌릴 수 없고, 도메인 연결은 사용자가 자기 DNS에서 정리해야 한다는 점도 적는다.
- **도메인**: 도메인은 사용자가 따로 사고 관리한다. 도메인이 없으면 `vercel.app` 주소로 배포된다. `vercel.app` 주소는 원하는 이름을 보장하지 않는다.
- **가용성**: 무중단을 보장하지 않는다.
- **위탁처**: 개인정보처리방침에 사이트 호스팅 위탁처 Vercel을 추가한다.

---

## 7. 가격과 결제

### 7.1 결정된 가격의 실제 수익

**[코드]** 원화 가격은 세금 포함(tax mode `internal`)이고, Paddle 수수료는 거래당 5% + USD 0.50이다 (`docs/billing.md`).

아래는 1달러 = 1,450원, 부가세 10%로 가정한 대략적인 계산이다. 요율 협의 결과에 따라 달라진다.

| 상품 | 결제액 | 부가세·수수료를 빼고 남는 돈 |
| --- | --- | --- |
| 사이트 월 | 1,000원 | 약 100~150원 |
| 사이트 연 | 10,000원 | 약 7,900원 (월 660원꼴) |
| (비교) Pro 월 | 990원 | 약 100~150원 |

Vercel Pro는 월 약 $20(약 29,000원)으로 알고 있다 [외부 · 확인 필요]. 이를 메우려면 월 결제 사용자만으로는 200명 넘게, 연 결제 사용자로는 약 45명이 필요하다. 사이트 전용 Vercel 팀을 따로 두면 그만큼 더 필요하다.

**[제안]** 요금 화면은 연 결제를 기본으로 크게 보여 주고, 월 결제는 옆에 작게 둔다.

### 7.2 기존 Paddle 구조에 넣는 방법 [제안]

- **새 상품.** Paddle에 "사이트" 상품을 만들고 가격 두 개(월 KRW 1,000, 연 KRW 10,000)를 둔다.
- **설정.** `src/lib/billing/server/config.ts`가 가격 ID 여러 개(`PADDLE_SITE_MONTHLY_PRICE_ID`, `PADDLE_SITE_YEARLY_PRICE_ID`)와 각 금액·주기를 알게 한다. 공개 config(`/api/billing/config`)는 상품별 금액을 돌려준다.
- **결제 시작.** `service.ts`가 결제를 시작할 때 상품 키를 받는다. 지금 하드코딩된 990원·월 검사를 가격별 검사로 일반화한다.
- **구독 두 개.** 결제 계정이 구독 ID를 하나만 갖는 구조(`accounts/{uid}.subscriptionId`)를 상품별로 바꾼다. 예: `subscriptions: { pro?: id, site?: id }`. 한 사용자가 Pro와 사이트를 둘 다 구독할 수 있기 때문이다.
- **웹훅.** 웹훅이 가격 ID를 보고 권한 필드를 고른다. Pro는 지금처럼 `plan`과 `proExpiresAt`, 사이트는 새 `siteExpiresAt`이다. 만료 계산은 같은 `entitlementExpiry`를 쓴다. 클라이언트는 이 필드를 바꿀 수 없다(2.4).
- **화면.** 요금 화면(`src/app/pricing/page.tsx`, `src/components/billing/pro-plan-details.tsx`, `plan-upgrade-dialog.tsx`), 구독 관리(`src/app/billing/page.tsx`)에 사이트 상품을 추가한다.

사이트 구독 하나는 사이트 하나다. 사용자당 웹 페이지가 하나뿐이므로(2.1) 수량은 1로 고정한다.

### 7.3 무료 코드 내보내기와 기존 Pro

**[코드]** 지금은 코드 내보내기(React, HTML, AI 브리프)와 구조 JSON이 모두 Pro 전용이고, 서버도 Pro를 확인한다 (`src/app/api/builder/export/route.ts:20`). 빌더 메뉴에는 "내보내기는 Pro에서 열려요" 잠금 안내가 있다 (`layout-builder.tsx`의 `lb-file-pro`).

**[결정]** 무료 사용자도 코드를 내려받아 직접 올린다(1절). 그래서 다음을 바꾼다. [제안]

- **내보내기 서버.** 내보내기 API의 Pro 검사를 "로그인한 사용자" 검사로 바꾼다. 생성기는 지금처럼 서버에만 둔다. 비로그인 남용과 서버 부하를 막기 위해 로그인은 유지하고, 사용자별 횟수 제한(예: 시간당 20회)을 둔다. 커뮤니티의 `consumeRate`와 같은 방식이다.
- **빌더 메뉴.** 내보내기 메뉴의 Pro 잠금과 `Pro` 태그를 뺀다. 그 자리에 유료 기능인 "버튼 한 번으로 배포"를 둔다.
- **직접 올리기 안내.** HTML 번들 README(`generate.ts`의 `readme`)에 "Vercel 또는 Netlify에 이 폴더를 끌어다 놓아 올리는 방법"을 몇 줄 추가한다. 내보내기 완료 안내에도 "직접 올리기가 번거롭다면 배포 기능을 써 보세요"를 한 줄 넣는다. 외부 서비스의 화면 이름과 절차는 바뀔 수 있으므로 링크 위주로 짧게 쓴다.
- **구조 JSON.** 백업용이므로 무료로 연다.
- **정책 문서.** `docs/policy.md`의 기능별 처리표와 요금 화면의 비교표를 함께 고친다.

이렇게 되면 기존 Pro(월 990원)에는 컬러북 무제한 저장만 남는다. Pro를 사이트 상품과 합칠지, 따로 둘지, 없앨지는 운영자가 정한다(9절).

---

## 8. 해지와 자동 삭제

### 8.1 흐름 [제안]

Paddle에서 해지하면 이미 결제한 기간이 끝날 때까지 구독이 유지된다 (`docs/billing.md` "서버와 권한").

1. **해지 예약.** 웹훅이 `cancelAt`을 기록한다. 사이트 대시보드에 "○월 ○일에 사이트가 내려가고, 7일 뒤 영구 삭제됩니다" 배너를 띄운다.
2. **이용 기간 종료.** `siteExpiresAt`이 지나면 프로덕션 배포를 "운영이 종료된 페이지" 안내로 바꾸고, `status: "expired"`, `deleteAfter = 종료 + 7일`을 기록한다. 이 7일 동안에는 다시 구독하면 마지막 배포를 복구할 수 있고, 구조 JSON을 내려받을 수 있다.
3. **영구 삭제.** `deleteAfter`가 지나면 Vercel 프로젝트(배포 전체와 연결 도메인 포함)를 삭제하고 `sites/{uid}` 문서를 지운다.
4. **결제 실패.** `past_due`이면 Paddle이 재시도하는 동안 기존 이용 기간까지만 유지한다. 지금 Pro와 같은 규칙이다(`entitlementExpiry`). 기간이 끝나면 2단계로 간다.
5. **환불·차지백.** 이번 기간 결제가 전액 환불되거나 차지백이 생기면 권한이 즉시 끝난다(지금 Pro 규칙과 같다). 그러면 바로 2단계로 간다.

2단계와 3단계는 예약 작업이 필요하다. `vercel.json`의 `crons`로 하루 한 번 `/api/cron/sites`를 호출하고, `CRON_SECRET`으로 보호한다 [외부 · 확인 필요: Hobby와 Pro의 cron 빈도 한도]. 웹훅을 놓쳐도 cron이 `siteExpiresAt`을 직접 보고 판정하므로 결과는 같다.

운영자 결정은 "해지하면 자동으로 사라진다"이다. 위 흐름은 그 결정을 지키면서, 결제 카드 만료나 실수 해지 때 바로 지워지지 않도록 7일 유예를 둔 제안이다. 유예를 둘지와 그 길이는 9절에서 정한다.

### 8.2 안내할 곳 [제안]

해지는 Paddle 고객 포털에서 하므로, 포털 화면의 문구는 운영자가 바꿀 수 없다 [외부 · 확인 필요]. 그래서 운영자 화면 쪽에 안내를 둔다.

1. **요금 화면과 결제 직전 확인 창**: "구독이 끝나면 사이트는 내려가고 7일 뒤 삭제돼요. 도메인을 사지 않으면 vercel.app 주소로 배포돼요."
2. **구독 관리(`/billing`)의 포털 버튼 바로 위**: 같은 문구와 정확한 날짜.
3. **사이트 대시보드 배너**: 해지가 예약된 뒤부터.
4. **약관(6.3)**.
5. **메일(선택)**: 삭제 3일 전 안내. 메일 발송 수단이 없으므로(2.4) 메일 서비스를 쓸지 정해야 한다. Paddle도 해지 확인 메일을 따로 보내는 것으로 안다 [외부 · 확인 필요].

---

## 9. 운영자가 정할 것

1. **도메인이 없을 때의 주소**: `내사이트.vercel.app`(권장 B)으로 할까, `공용이름.vercel.app/내사이트`(A)로 할까?
2. **Vercel 팀**: 사이트를 앱과 같은 Vercel 팀에 둘까, 사이트 전용 팀을 따로 둘까? 따로 두면 앱이 사이트 신고의 영향을 받지 않지만 Pro 요금이 한 번 더 든다.
3. **기존 Pro(990원)**: 코드 내보내기가 무료가 되면 Pro에는 컬러북 무제한 저장만 남는다(7.3). Pro를 사이트 상품과 합칠까, 따로 둘까, 없앨까? 이미 Pro를 구독한 사용자는 어떻게 할까?
4. **해지 뒤 유예**: 이용 기간이 끝나고 바로 삭제할까, 7일 유예(권장) 뒤에 삭제할까?
5. **메일**: 삭제 예정 안내 메일을 보낼까? 보낸다면 어떤 메일 서비스를 쓸까?
6. **하단 배지**: 유료 사용자의 사이트에도 배지와 신고 링크를 강제할까? 권장은 강제다. 이 링크가 신고를 받는 유일한 입구이기 때문이다.
7. **문의 폼과 게시판 블록**: 배포 페이지에서 "모양만 + 외부 폼 링크"(권장)로 둘까, 배포할 때 아예 숨길까?
8. **검색 노출**: 배포 사이트를 기본으로 검색엔진에 노출할까, 사용자가 켜게 할까?
9. **사업자 요건과 법률 검토**: 출시 전에 확인할까, 만들면서 확인할까?
10. **소스 보관**: 원본이 브라우저에만 있다는 한계(3.4)를 첫 출시에서는 받아들일까? 구조 JSON을 무료로 열고 배포할 때 함께 내려받게 하는 것(권장)으로 충분할까?
11. **고정 헤더 확인**: 구현은 "이미 저장된 헤더는 지금처럼 스크롤, 새 헤더부터 고정"이고, 띠 배너도 함께 고정된다(5.4). 이대로 괜찮을까? 기존 페이지는 사용자가 헤더 설정에서 직접 "고정"으로 바꿀 수 있다.
12. **쇼핑몰 홈 구성**: 웹 추천 목록에서 뺄까, "상품 소개" 구성으로 바꿀까(5.5)?
13. **무료 내보내기 횟수**: 사용자별 시간당 횟수 제한(예: 20회)을 둘까(7.3)?

---

## 10. 단계별 진행

### 0단계: 준비 (코드 없음)

- 9절의 질문에 답한다.
- Vercel의 한도와 이용 정책(3.2)을 확인한다. Vercel Pro로 올리는 시점은 2단계 출시 직전이면 된다. 1단계는 기존 앱 안의 작업이기 때문이다.
- 빌더 UX 브랜치를 main에 합친다.
- 약관과 화면 문구의 초안을 만든다(6.3, 8.2).

### 1단계: 소개 페이지로 쓸 수 있게 (배포 전 선행)

배포 없이도 가치가 있다. React와 HTML 내보내기 결과물이 곧바로 좋아진다.

| 작업 | 파일 |
| --- | --- |
| 링크 값 타입과 검증 | `src/lib/page-layout.ts` 또는 새 `src/lib/link.ts`, 각 `*-config.ts`, `src/lib/blocks.ts`, `blocks-more.ts`, `block-schema.ts` |
| 링크 입력 UI | `src/components/builder/*-settings.tsx`, `block-settings.tsx`, `settings-kit.tsx` |
| 섹션 앵커와 링크 출력 | `src/components/builder/*-frame.tsx`, `block-frames*.tsx` (편집 중에는 이동하지 않고 표시만), `src/lib/html-export.ts` |
| 동작 스크립트 | 새 `src/lib/codegen/site-runtime.ts`(`site.js` 문자열 생성), `src/lib/codegen/generate.ts`(HTML·React 번들에 포함, README 문구 수정) |
| 영상 주소 | `src/lib/blocks.ts`의 video, `block-frames.tsx` |
| 고정 헤더 (5.4) | **빌더 쪽은 구현됨(`3af34f3`).** 남은 것: 내보낸 HTML·React에서 sticky가 실제로 붙는지 확인하는 테스트(`tests/html-export.test.ts`, `tests/codegen.test.ts`), 필요하면 `generate.ts`의 `shellCss` 보정, 내보내기·배포 결과물에만 넣는 부드러운 스크롤 |
| 추천 구성과 문구 (5.5) | **메뉴 자동 생성과 폼 제외는 구현됨(`3af34f3`).** 남은 것: 링크 필드가 생기면 `menuFor()` 결과로 메뉴 링크를 채우고, 시작 시트에 "메뉴를 누르면 그 섹션으로 내려가요"를 추가 |
| 무료 코드 내보내기 (7.3) | `src/app/api/builder/export/route.ts`(Pro 검사 → 로그인 + 횟수 제한), `layout-builder.tsx`(Pro 잠금 제거), `generate.ts`(README에 직접 올리기 안내), `docs/policy.md`, 요금 화면 비교표 |
| 테스트 | `tests/codegen.test.ts`, `tests/html-export.test.ts`, `tests/blocks.test.ts`, `tests/header-config.test.ts`, 새 `tests/site-runtime.test.ts` |

1단계는 UX 브랜치(`pxd/20261127-1042-improve`, 고정 헤더와 메뉴 자동 생성 포함)가 main에 합쳐진 뒤에 시작한다.

### 2단계: 배포 (가장 작은 출시)

범위: 유료 사용자가 웹 페이지를 `vercel.app` 주소로 배포하고, 다시 배포하고, 직전 버전으로 되돌린다. 해지되면 내려가고 삭제된다. 신고와 차단 스크립트, 약관과 요금 화면도 함께 낸다. 커스텀 도메인은 없다.

| 작업 | 파일 |
| --- | --- |
| 소독기 | 새 `src/lib/publish/sanitize.ts` (`markup.ts`의 `tokenize` 재사용) |
| 배포 번들 | 새 `src/lib/publish/bundle.ts` (`generate.ts`에서 `shellCss` 등을 export해 공유, `vercel.json` 헤더, 배지) |
| Vercel 클라이언트 | 새 `src/lib/publish/vercel.ts` (프로젝트 생성·파일 업로드·배포·상태·승격·삭제) |
| 사이트 기록 | 새 `src/lib/publish/store.ts` (`sites`, `siteReports`) |
| API | 새 `src/app/api/sites/files/route.ts`, `deploy/route.ts`, `status/route.ts`, `rollback/route.ts`, `report/route.ts`, `src/app/api/cron/sites/route.ts` |
| 빌더 | `src/components/builder/layout-builder.tsx`(툴바에 "배포" 진입점, `requestExport`와 같은 캡처 경로의 `requestDeploy`), 새 `src/components/builder/deploy-dialog.tsx`(이름, 주소, 상태, "모양만" 블록 경고, 해지·삭제 안내) |
| 화면 | 새 `src/app/report/page.tsx`, `src/app/billing/page.tsx`(사이트 구독과 삭제 안내), `src/components/auth/account-sheet.tsx`(내 사이트 주소) |
| 결제 | `src/lib/billing/server/config.ts`, `service.ts`, `store.ts`, 웹훅 라우트, `src/lib/billing/types.ts`, `src/lib/firebase/plan.ts`(사이트 권한 판정), 요금 화면 (7.2) |
| 규칙과 설정 | `firestore.rules`(`sites`, `siteReports` 닫기), 새 `vercel.json`(crons), `.env.example`(`VERCEL_TOKEN`, `VERCEL_TEAM_ID`, `PADDLE_SITE_*_PRICE_ID`, `CRON_SECRET`, `SITES_DEPLOY_ENABLED`) |
| 운영 | 새 `scripts/site-moderate.mjs` |
| 정책 | `src/components/billing/policy-document-view.tsx`, `docs/policy.md`, `docs/billing.md`, `docs/firestore.md` |
| 테스트 | 새 `tests/publish-sanitize.test.ts`(악성 마크업 사례), `tests/publish-bundle.test.ts`, `tests/publish-lifecycle.test.ts`(만료·유예·삭제 판정), 결제 테스트 확장 |

완료 기준:
- 변조한 클라이언트가 보낸 `<script>`, `onerror`, `javascript:` 링크가 배포 결과에 남지 않는다.
- 무료 계정이나 만료된 계정은 서버에서 배포가 거절된다.
- 해지된 사이트는 이용 기간이 끝나면 내려가고, 유예가 지나면 Vercel 프로젝트가 삭제된다.
- 신고된 사이트를 스크립트 한 번으로 내릴 수 있다.

### 3단계: 사용자 도메인 연결

- 사용자가 산 도메인을 입력하면 Vercel 도메인 API로 그 사이트 프로젝트에 추가하고, 필요한 DNS 레코드를 보여 준다. 확인될 때까지 상태를 조회한다 [외부 · 확인 필요].
- 파일: 새 `src/app/api/sites/domain/route.ts`, `src/lib/publish/vercel.ts`, 배포 대화상자나 사이트 화면.
- 도메인은 판매하지 않는다. 연결만 한다.

### 범위 밖 (운영자 결정으로 제외)

폼 접수, 게시판, 사용자용 DB, 앱 화면 배포, 원본의 서버 저장, 다중 페이지 사이트(메뉴마다 별도 페이지). 다중 페이지를 하려면 문서 구조를 "여러 페이지 + 공통 헤더·푸터"로 바꾸고, 빌더에 페이지 전환을 넣고, 원본을 서버에 저장해야 한다. 원본을 서버에 저장해야 하는 이유는 브라우저 localStorage가 출처마다 대략 5MB 안팎이라[외부 · 확인 필요] 이미지가 든 페이지 여러 개를 담을 수 없기 때문이다. 지금도 저장에 실패하면 "저장 불가 · JSON으로 보관하세요"를 띄운다(`layout-builder.tsx:166`). 실제 수요가 확인되면 별도로 결정한다.

---

## 부록: 이 문서가 근거로 삼은 파일

- **빌더**: `src/components/builder/layout-builder.tsx`(저장 키, 내보내기 메뉴, `requestExport`, 화면 밖 캡처), `src/components/builder/block-frames.tsx`(폼 블록), `src/lib/blocks.ts`, `src/lib/blocks-more.ts`(블록 정의, 영상·폼·게시판), `src/lib/header-config.ts`(메뉴 항목 구조), `src/lib/page-layout.ts`, `src/lib/image-data.ts`, `src/styles/blocks.css`(팝업·인트로 레이어)
- **내보내기**: `src/lib/html-export.ts`, `src/app/api/builder/export/route.ts`, `src/lib/codegen/generate.ts`, `payload.ts`, `markup.ts`
- **Firebase**: `src/lib/firebase/client.ts`, `admin.ts`, `plan.ts`, `firestore.rules`, `docs/firestore.md`
- **결제**: `docs/billing.md`, `src/lib/billing/server/config.ts`, `service.ts`, `store.ts`, `src/lib/billing/entitlements.ts`
- **신고와 입력 패턴**: `src/app/api/inbox/route.ts`, `src/lib/inbox/schema.ts`, `src/lib/community/service.ts`
- **정책**: `docs/policy.md`, `src/components/billing/policy-document-view.tsx`
- **빌더 UX 브랜치**: `git diff main pxd/20261127-1042-improve` (2.3)
