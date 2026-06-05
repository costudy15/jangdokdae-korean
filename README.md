# 장독대 국어 (배포용)

중·고등 국어 학습 웹앱. 학생 등록·로그인, 개념어·고전문학 학습, 틀린 문제 자동 오답노트.

- **프런트**: Vite + React
- **저장**: Supabase (학생·오답노트)
- **AI**: Anthropic API (Vercel 서버리스 `/api/claude` 가 키를 숨기고 호출)

---

## 폴더 구조

```
jangdokdae-korean/
├── api/claude.js          # Vercel 서버리스 함수 (API 키 숨김)
├── src/
│   ├── App.jsx            # 앱 본체
│   ├── main.jsx
│   └── lib/supabase.js    # Supabase 클라이언트
├── index.html
├── package.json
├── vite.config.js
├── .env.example
└── supabase_schema.sql    # DB 한 번 실행용
```

---

## 1. Supabase 준비
1. https://supabase.com 에서 새 프로젝트 생성
2. **SQL Editor** 에 `supabase_schema.sql` 내용을 붙여넣고 **Run**
3. **Project Settings → API** 에서 다음 두 값 복사
   - Project URL → `VITE_SUPABASE_URL`
   - anon public key → `VITE_SUPABASE_ANON_KEY`

## 2. Anthropic 키
- https://console.anthropic.com 에서 API 키 발급 → `ANTHROPIC_API_KEY`

## 3. 깃헙에 올리기
```bash
git init
git add .
git commit -m "장독대 국어 첫 배포"
git remote add origin https://github.com/costudy15/jangdokdae-korean.git
git push -u origin main
```

## 4. Vercel 배포
1. https://vercel.com → **Add New → Project** → 이 깃헙 저장소 Import
2. Framework 는 자동으로 **Vite** 로 잡힘 (그대로 두기)
3. **Environment Variables** 에 3개 등록
   | Key | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | https://...supabase.co |
   | `VITE_SUPABASE_ANON_KEY` | eyJ... |
   | `ANTHROPIC_API_KEY` | sk-ant-... |
4. **Deploy** → 끝. 발급된 주소로 접속하면 됩니다.

---

## 로컬에서 테스트
> `npm run dev`(Vite)는 화면은 뜨지만 `/api/claude` 서버 함수는 실행하지 않습니다.
> AI 기능까지 로컬에서 테스트하려면 **Vercel CLI** 를 쓰세요.

```bash
npm install
npm i -g vercel      # 처음 한 번
# 프로젝트 루트에 .env 파일을 만들고 .env.example 의 3개 값을 채운 뒤
vercel dev           # 화면 + /api 함수 모두 로컬 실행
```

---

## 참고 / 다음 단계
- **모델 변경**: 비용을 낮추려면 `api/claude.js` 의 `model` 을 `claude-haiku-4-5-20251001` 로 바꾸세요.
- **API 라우트 보호**: 지금은 같은 도메인 요청만 허용하는 최소 가드만 있습니다. 트래픽이 늘면 간단한 공유 비밀키 헤더나 rate limit 을 추가하는 것을 권장합니다.
- **강사용 기능**: 학생별 오답 통계·정답률 대시보드, 작품/개념 추가 관리 화면 등을 이어서 붙일 수 있습니다.
