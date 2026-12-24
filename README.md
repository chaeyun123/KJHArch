# HWI:LOG — 구글 드라이브 사진 아카이브

구글 드라이브의 `KJWPhoto` 폴더를 사진 아카이브 웹사이트로 보여줍니다.

| 기능 | 누가 |
| --- | --- |
| 갤러리 · 캘린더 · 폴더 · 좋아요 탭 보기, 사진 정보 보기, 다운로드, 좋아요 | 사이트 비밀번호를 아는 사람 누구나 |
| 사진·동영상 업로드, 삭제(드라이브 휴지통), 폴더 만들기/이름 바꾸기/삭제, 메모·태그 편집 | 관리자 비밀번호로 들어온 사람(나)만 |

- 사진은 전부 **내 구글 드라이브 `KJWPhoto` 폴더 아래**에 저장됩니다. 사이트에서 만든 폴더 = 드라이브의 하위 폴더입니다.
- 메모는 드라이브 파일의 "설명"에, 태그와 좋아요는 파일의 앱 전용 속성에 저장되므로 별도 데이터베이스가 없습니다.
- 위치(GPS) 정보는 일부러 가져오지 않습니다.
- 좋아요는 모두가 함께 쓰는 하나의 표시입니다. 누가 누르든 좋아요 탭에 모입니다.

---

## 준비 단계 (처음 한 번)

### 0. WSL 에 Node.js 설치

지금 WSL 에는 Windows 용 Node 만 보여서 그대로는 실행이 안 됩니다. WSL 터미널에서:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
# 터미널을 닫았다 다시 연 뒤
nvm install --lts
node -v      # v22 이상이면 OK
cd ~/kjh_whistle && npm install
```

### 1. 비밀번호 정하기

```bash
cp .env.example .env.local
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # SESSION_SECRET 용
```

`.env.local` 을 열어 `SITE_PASSWORD`(공유용), `ADMIN_PASSWORD`(나만), `SESSION_SECRET`(위 명령 결과)을 채웁니다.
두 비밀번호는 서로 달라야 합니다. 비밀번호를 바꾸면 그 비밀번호로 로그인했던 사람은 모두 자동으로 로그아웃됩니다.

### 2. 구글 클라우드 프로젝트 만들기

1. <https://console.cloud.google.com> 에 사진을 저장할 구글 계정으로 로그인
2. 위쪽 프로젝트 선택 → **새 프로젝트** → 이름 `HWI-LOG` → 만들기 (프로젝트 이름에는 `:` 를 쓸 수 없음)
3. 만든 프로젝트가 선택되어 있는지 확인

### 3. Google Drive API 켜기

**API 및 서비스 → 라이브러리** → `Google Drive API` 검색 → **사용**

### 4. OAuth 동의 화면 (Google 인증 플랫폼)

1. **API 및 서비스 → OAuth 동의 화면**(또는 *Google 인증 플랫폼*) → **시작하기**
2. 앱 이름 `HWI:LOG`, 지원 이메일은 내 이메일
3. 대상(사용자 유형): **외부(External)**
4. 연락처 이메일 입력 → 동의 → 만들기
5. **대상(Audience)** 메뉴 → **앱 게시(Publish app)** 눌러서 상태를 **프로덕션(In production)** 으로 바꿉니다.
   - ⚠️ "테스트" 상태로 두면 연결이 **7일마다 끊깁니다.** 꼭 게시하세요.
   - 구글 심사를 받으라는 안내가 나와도 나 혼자 쓰는 앱이라 받지 않아도 됩니다.

### 5. OAuth 클라이언트 ID 만들기

1. **클라이언트(Clients)** 메뉴 → **클라이언트 만들기**
2. 애플리케이션 유형: **웹 애플리케이션**
3. **승인된 리디렉션 URI** 에 추가: `http://localhost:3000/api/oauth/callback`
4. 만들기 → 나오는 **클라이언트 ID**와 **클라이언트 보안 비밀번호**를 `.env.local` 의
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` 에 붙여넣기

### 6. 내 드라이브 연결하기 (refresh token 받기)

```bash
npm run dev
```

1. <http://localhost:3000> 접속 → **관리자 비밀번호**로 로그인 (사진을 못 불러온다는 오류가 나오는 게 정상)
2. 주소창에 <http://localhost:3000/api/oauth/start> 입력
3. 사진을 저장할 구글 계정 선택 → "Google에서 확인하지 않은 앱" 경고가 나오면 **고급 → HWI:LOG(으)로 이동** → 허용
   (내가 만든 앱이라 안전합니다)
4. 화면에 나온 긴 값을 `.env.local` 의 `GOOGLE_REFRESH_TOKEN=` 뒤에 붙여넣기
5. 터미널에서 `Ctrl+C` 후 `npm run dev` 로 다시 시작

이제 사이트가 열리면 내 드라이브에 `KJWPhoto` 폴더가 자동으로 생깁니다. (이미 있으면 그 폴더를 씁니다.)

### 7. 동작 확인

폴더 탭 → **새 폴더** → 사진 몇 장 올려보기 → 사진을 눌러 정보 확인, 좋아요, 메모, 삭제 해보기.

### 8. 인터넷에 배포 (Vercel)

1. 이 폴더를 GitHub 저장소에 올리기 (`.env.local` 은 자동으로 제외됩니다)
2. <https://vercel.com> 에 GitHub 계정으로 가입 → **Add New → Project** → 저장소 선택
3. **Environment Variables** 에 `.env.local` 의 값 7개를 그대로 입력 → **Deploy**
4. 나온 주소(예: `https://kjh-arch.vercel.app`)로 접속해서 확인

refresh token 은 한 번 받으면 어디서든 쓸 수 있어서, 배포 주소용으로 다시 받을 필요가 없습니다.

### 9. 공유하기

사이트 주소와 **사이트 비밀번호**를 함께 보내면 됩니다.
폴더 화면의 **🔗 폴더 링크**, 사진 화면의 **🔗 링크** 로 특정 폴더·사진 주소를 복사할 수도 있습니다.
받은 사람이 링크를 열면 비밀번호를 입력한 뒤 바로 그 폴더·사진으로 이동합니다.

---

## 알아두면 좋은 것

- **지원 형식**: JPG, PNG, GIF, WebP, HEIC(아이폰), RAW(DNG, CR2, NEF, ARW 등), 동영상(MOV, MP4 등). 용량 제한 없이 브라우저에서 구글 드라이브로 바로 올라갑니다.
- HEIC·RAW 는 드라이브가 만들어 주는 JPEG 미리보기로 보여주고, **다운로드는 항상 원본**입니다.
- 올린 직후에는 드라이브가 미리보기와 촬영 정보를 만드는 데 몇 초~몇 분 걸릴 수 있습니다. 상단의 ⟳ 버튼으로 새로고침하세요.
- 촬영일이 없는 사진(메신저로 받은 사진, 스크린샷 등)은 캘린더와 정렬에서 업로드한 날짜로 대신 표시됩니다.
- 삭제한 사진·폴더는 드라이브 휴지통에 30일 동안 남아 있어서 드라이브에서 복구할 수 있습니다.
- 드라이브에서 직접 `KJWPhoto/폴더` 에 넣은 사진도 사이트에 그대로 나타납니다.

## 구조

```
proxy.ts                 비밀번호 로그인 안 한 사람은 /login 으로
lib/drive.ts             구글 드라이브 API (목록, 폴더, 업로드 주소, 휴지통, 메모·태그·좋아요)
lib/auth.ts, session.ts  비밀번호 확인과 로그인 쿠키
app/api/*                브라우저가 부르는 API
components/ArchiveApp    탭·정렬·검색, 전체 화면
components/CalendarView  캘린더 탭
components/PhotoModal    사진 크게 보기 + 정보 + 메모·태그
components/UploadDialog  여러 파일 업로드 (드래그 앤 드롭)
```
