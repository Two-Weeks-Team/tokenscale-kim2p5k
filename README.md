# tokenscale

🛰️ tokscale를 모방하여 만든 AI 코딩 어시스턴트 토큰 사용량 추적 도구  
**Made by kimi2p5k**

---

## 📋 개요

이 프로젝트는 [tokscale](https://github.com/junhoyeo/tokscale)을 모방하여 Node.js로 구현한 로컬 토큰 사용량 추적 도구입니다. 다음 AI 플랫폼들의 세션 데이터를 스캔하여 SQLite에 저장하고, 웹 대시보드로 시각화합니다.

**제작자**: kimi2p5k

지원 플랫폼:
- ✅ OpenCode (`~/.local/share/opencode/storage/message/`)
- ✅ Claude Code (`~/.claude/projects/`)
- ✅ Codex CLI (`~/.codex/sessions/`)
- ✅ Gemini CLI (`~/.gemini/tmp/`)

## 🚀 시작하기

### 설치

```bash
# 저장소 클론
git clone <repository-url>
cd tokenscale-kim2p5k

# 의존성 설치
npm install
```

### 실행

```bash
# 서버 시작 (기본 포트: 3000)
npm start

# 또는
node server.js

# 다른 포트 사용
PORT=8080 npm start
```

서버가 시작되면 자동으로 로컬 세션 파일을 스캔하여 SQLite 데이터베이스에 저장합니다.

웹 브라우저에서 `http://localhost:3000`을 열면 대시보드를 확인할 수 있습니다.

## 📁 프로젝트 구조

```
tokenscale-kim2p5k/
├── server.js                 # Express 서버
├── package.json
├── README.md
├── src/
│   ├── collectors/          # 플랫폼별 데이터 수집기
│   │   ├── opencode.js      # OpenCode 세션 파서
│   │   ├── claude.js        # Claude Code 세션 파서
│   │   ├── codex.js         # Codex CLI 세션 파서
│   │   └── gemini.js        # Gemini CLI 세션 파서
│   ├── database.js          # SQLite 래퍼
│   ├── scanner.js           # 스캔 오케스트레이터
│   └── utils.js             # 유틸리티 함수
├── public/                  # 정적 프론트엔드 파일
│   ├── index.html           # 메인 HTML
│   ├── app.js               # React 앱
│   └── styles.css           # 스타일시트
└── data/                    # SQLite 데이터베이스 위치
    └── tokenscale-kim2p5k.sqlite
```

## 🎯 주요 기능

### 1. 데이터 수집
- 각 AI 플랫폼의 세션 파일 자동 스캔
- 토큰 사용량, 모델 정보, 비용 계산
- 증분 스캔 지원 (이미 스캔된 파일은 건너뜀)

### 2. 웹 대시보드
- 📊 **GitHub 스타일 기여도 그래프**: 날짜별 토큰 사용량 시각화
- 📈 **통계 패널**: 총 토큰 수, 비용, 활성 일수 표시
- 🔍 **날짜 필터링**: 오늘, 이번 주, 이번 달, 직접 선택
- 🏷️ **소스 필터링**: 플랫폼별 필터 (OpenCode, Claude, Codex, Gemini)
- 📅 **일별 상세**: 날짜 클릭 시 상세 내역 표시

### 3. API 엔드포인트

| 엔드포인트 | 설명 |
|-----------|------|
| `GET /api/stats` | 전체 통계 조회 |
| `GET /api/daily` | 일별 집계 데이터 |
| `GET /api/daily?date=YYYY-MM-DD` | 특정 날짜 상세 |
| `GET /api/by-source` | 플랫폼별 집계 |
| `GET /api/graph-data` | 그래프용 데이터 |
| `POST /api/refresh` | 수동 재스캔 |

### 4. 쿼리 파라미터

모든 API는 다음 필터를 지원합니다:

- `start=YYYY-MM-DD`: 시작 날짜
- `end=YYYY-MM-DD`: 종료 날짜
- `sources=opencode,claude`: 플랫폼 필터 (쉼표로 구분)

예시:
```
GET /api/stats?start=2024-01-01&end=2024-12-31&sources=opencode,claude
```

## 🗄️ 데이터베이스 스키마

### messages 테이블

| 컬럼 | 타입 | 설명 |
|------|------|------|
| id | INTEGER | 기본 키 |
| source | TEXT | 플랫폼 (opencode, claude, codex, gemini) |
| model_id | TEXT | AI 모델 ID |
| session_id | TEXT | 세션 ID |
| timestamp | INTEGER | Unix 타임스탬프 (ms) |
| date | TEXT | YYYY-MM-DD 형식 |
| input_tokens | INTEGER | 입력 토큰 수 |
| output_tokens | INTEGER | 출력 토큰 수 |
| cache_read | INTEGER | 캐시 읽기 토큰 |
| cache_write | INTEGER | 캐시 쓰기 토큰 |
| reasoning_tokens | INTEGER | 추론 토큰 |
| cost | REAL | 예상 비용 (USD) |
| agent | TEXT | 에이전트 이름 |

## 🎨 프론트엔드 화면

### 주요 화면 구성

1. **헤더**: 제목, 날짜 필터 버튼, 소스 필터 버튼, 재스캔 버튼
2. **통계 카드**: 총 토큰, 총 비용, 활성 일수
3. **기여도 그래프**: 1년치 토큰 사용량 히트맵
4. **상세 패널**: 선택된 날짜의 상세 사용 내역

### 필터 기능

- **오늘**: 오늘 날짜만 표시
- **이번 주**: 최근 7일 표시
- **이번 달**: 현재 달 표시
- **전체**: 모든 데이터 표시

## 🛠️ 기술 스택

- **Backend**: Node.js, Express, SQLite3
- **Frontend**: React 18 (CDN), date-fns
- **Database**: SQLite3

## 🔧 커스터마이징

### 새로운 플랫폼 추가

1. `src/collectors/`에 새로운 수집기 파일 생성
2. `src/scanner.js`에 통합
3. 데이터베이스 스키마는 자동으로 처리됨

### 테마 변경

`public/styles.css`에서 CSS 변수를 수정:

```css
:root {
  --heat-0: #ebedf0;    /* 사용 없음 */
  --heat-1: #9be9a8;    /* 낮음 */
  --heat-2: #40c463;    /* 중간 */
  --heat-3: #30a14e;    /* 높음 */
  --heat-4: #216e39;    /* 매우 높음 */
}
```

## 📝 참고사항

- **로컬 전용**: 모든 데이터는 로컬 SQLite에 저장됩니다
- **외부 전송 없음**: 어떤 데이터도 외부 서버로 전송되지 않습니다
- **실시간 업데이트**: 세션 파일을 추가한 후 "재스캔" 버튼을 클릭하세요

## 👤 제작자

**kimi2p5k**

## 📄 라이선스

MIT License

## 🙏 감사의 글

이 프로젝트는 [junhoyeo/tokscale](https://github.com/junhoyeo/tokscale)에서 영감을 받았습니다.
