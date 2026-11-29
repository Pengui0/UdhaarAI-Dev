# UdhaarAI Simple Mode — Frontend Audit & Implementation Plan

> Audit performed against the existing codebase without modifying application code. Aligned with [UI_PRINCIPLES.md](./UI_PRINCIPLES.md), [PLAIN_WORDS.md](./PLAIN_WORDS.md), and the 11 UI skills in `.agent/skills/`.

---

## 1. Current Frontend Audit

### 1.1 Component Tree

`src/main.tsx` mounts `<App />` (`src/App.tsx`) inside `<StrictMode>` with `src/index.css`.

```text
App (src/App.tsx)
├── AuthPage (src/pages/AuthPage.tsx)                         [rendered when !isAuthenticated]
│   └── BackgroundMesh (src/components/BackgroundMesh.tsx)
└── Authenticated Shell                                       [rendered when isAuthenticated]
    ├── BackgroundMesh (src/components/BackgroundMesh.tsx)
    ├── Navbar (src/components/Navbar.tsx)
    ├── Merchant Profile Banner (inline JSX in App.tsx)       [only when currentScreen === 'upload']
    ├── <main> (AnimatePresence mode="wait")
    │   ├── UploadScreen (src/components/UploadScreen.tsx)
    │   ├── Loading / Error Cards (inline JSX in App.tsx)     [during cashflow generation]
    │   ├── CashflowReportScreen (src/components/CashflowReportScreen.tsx)
    │   ├── LoanOfferScreen (src/components/LoanOfferScreen.tsx)
    │   └── RepaymentDashboard (src/components/RepaymentDashboard.tsx)
    ├── ArchitectureModal (src/components/ArchitectureModal.tsx)
    └── EditProfileModal (src/components/EditProfileModal.tsx)
```

Supporting modules:
- `src/types.ts` — shared TypeScript interfaces (`LanguageCode`, `MerchantPersona`, `CashflowReportData`, `ActiveLoan`, `SkimEvent`, `AppScreen`, `AuthMerchant`, etc.).
- `src/hooks/useAuth.ts` — Supabase auth wrapper with `DEMO_MERCHANT` fallback when `isSupabaseConfigured` is false.
- `src/services/api.ts` — `apiService`, `ApiServiceError`, `buildDataDerivedExplanation`, `fetchWithTimeout`.
- `src/services/soundboxAudio.ts` — `SoundboxAudioService` (Web Audio chime + `window.speechSynthesis`).
- `src/data/mockData.ts` — `SUPPORTED_LANGUAGES`, `MERCHANT_PERSONAS`, `LENDING_PARTNERS`, `BACKEND_ARCHITECTURE_SPEC`.
- `src/data/*.csv` — `demo-tea-stall.csv`, `demo-vegetable-vendor.csv`, `demo-mobile-repair.csv`, `sample-transaction-export.csv`.

---

### 1.2 How Tabs and State Work

All navigation and domain state live directly in `App.tsx` via React `useState`:
- `currentScreen: AppScreen` (`'upload' | 'cashflow' | 'loan-offer' | 'repayment'`), initialized to `'upload'`.
- `selectedLanguage: LanguageCode` (`'en' | 'hi' | 'ta' | 'bn' | 'mr'`), initialized to `'hi'` (not persisted in `localStorage`).
- `selectedPersona: MerchantPersona`, initialized to `MERCHANT_PERSONAS[0]`.
- `reportData: CashflowReportData | null`, `activeLoan: ActiveLoan | null`.
- `hasAnalysis: boolean`, `analysisInput: Partial<MerchantPersona> | null`, `isLoadingReport`, `reportError`, `reportRetryNonce`.
- `darkMode: boolean` (`false` default), `isArchitectureOpen`, `isEditProfileOpen`.
- Refs: `loadedFromServerRef` (prevents `generateFullReport` effect from overwriting a restored report), `hasCheckedSavedReport`.

**Navigation gating (`Navbar.tsx` & `App.tsx`):**
- `Navbar` renders 4 tabs (`Upload`, `Cashflow`, `Offer`, `Auto-Skim`) inside a `hidden md:flex` container — **there are no tab buttons on mobile (`< 768px`)**, only the brand logo (which navigates to `'upload'`), language dropdown, architecture icon button, dark-mode toggle, and profile menu.
- `onNavigate` allows `'upload'` anytime, `'cashflow'`/`'loan-offer'` only when `hasAnalysis` is true, and `'repayment'` only when `Boolean(activeLoan)` is true.

**Persistence & Restoration:**
- On mount (once `isAuthenticated` is true), `App.tsx` calls `apiService.fetchMyLatestReport()`.
- It also reads/writes `localStorage` key `` `udhaarai-state:${merchant.id}` `` storing `{ report: reportData, loan: activeLoan }`.
- If a saved loan or report is found, `App.tsx` automatically jumps `currentScreen` to `'repayment'` or `'cashflow'`, bypassing `'upload'`.

**Report Generation Side-Effect:**
- Whenever `hasAnalysis` is true and `loadedFromServerRef.current` is false, a `useEffect` in `App.tsx` (with dependencies `[analysisInput, hasAnalysis, selectedLanguage, selectedPersona.id, reportRetryNonce]`) triggers `apiService.generateFullReport(...)` with a `35_000` ms timeout (`REPORT_GENERATION_TIMEOUT_MS`).
- Note: switching `selectedLanguage` while `hasAnalysis` is true re-runs `generateFullReport` if `loadedFromServerRef.current` is false.

---

### 1.3 Language Strings & Handling of the Five Languages

The five languages are defined in `src/types.ts` (`LanguageCode = 'en' | 'hi' | 'ta' | 'bn' | 'mr'`) and `src/data/mockData.ts` (`SUPPORTED_LANGUAGES`):
- `en`: `English` (greeting: `Welcome`)
- `hi`: `हिन्दी` (`Hindi`, greeting: `नमस्ते`)
- `ta`: `தமிழ்` (`Tamil`, greeting: `வணக்கம்`)
- `bn`: `বাংলা` (`Bengali`, greeting: `নমস্কার`)
- `mr`: `मराठी` (`Marathi`, greeting: `नमस्कार`)

**Where translations actually exist today:**
1. `SUPPORTED_LANGUAGES` in `src/data/mockData.ts` (names, native script labels, greetings).
2. `MERCHANT_PERSONAS[*].explanation[lang]` in `src/data/mockData.ts` (curated summary, highlights, audioTranscript per language).
3. `buildDataDerivedExplanation(report, language)` in `src/services/api.ts` (deterministic summary, highlights, audioTranscript templates for all 5 languages).
4. `POST /api/explain` (`server.ts` -> `server/llm/*`) generates `summary`, `keyHighlights`, `audioTranscript` in the requested language name (`English`, `Hindi`, `Tamil`, `Bengali`, `Marathi`).
5. `SoundboxAudioService.announcePayment(amount, languageCode)` in `src/services/soundboxAudio.ts` has 5 inline template strings for `hi`, `ta`, `bn`, `mr`, `en`.

**Where translations are missing:**
- **Every UI component** (`AuthPage`, `Navbar`, `UploadScreen`, `CashflowReportScreen`, `LoanOfferScreen`, `RepaymentDashboard`, `EditProfileModal`, `ArchitectureModal`, and `App.tsx` loading/error/profile strings) has **all headings, buttons, labels, disclaimers, and error messages hardcoded in English**. There is no `i18n` dictionary or key-based lookup system in `src/`.

---

### 1.4 How Speech Works Today

Speech currently uses two separate mechanisms:

1. **Report Explanation Audio (`CashflowReportScreen.tsx` `handleToggleAudio` + `/api/speak`):**
   - On button click (`#speaker-audio-toggle-btn`), `CashflowReportScreen` allocates `new Audio()` synchronously inside the tap handler (for mobile autoplay compatibility) and calls `apiService.synthesizeSpeech(spokenText, selectedLanguage)` (`POST /api/speak`, max 1500 chars).
   - On the server (`server.ts` + `server/tts/pollyVoices.ts` + `server/tts/pollyService.ts`):
     - `en` (`en-IN`) and `hi` (`hi-IN`) use Amazon Polly neural voice `Kajal` (with an in-memory LRU cache of 100 entries) and return `audio/mpeg`.
     - `ta`, `bn`, and `mr` are mapped to `'UNSUPPORTED'` in `POLLY_VOICE_MAP`, returning **HTTP 422 (`UNSUPPORTED_LANGUAGE`)**.
   - On any error (HTTP 422 for `ta`/`bn`/`mr`, missing AWS credentials, or `audio.play()` rejection), `CashflowReportScreen` silently calls `fallbackToBrowserSpeech(spokenText)`, which invokes `apiService.speakText(...)` (`window.speechSynthesis` with `en-IN`, `hi-IN`, `ta-IN`, `bn-IN`, `mr-IN`, waiting for `onvoiceschanged` if `getVoices()` is empty).
   - `stopAllAudio()` calls `apiService.stopSpeech()` (`window.speechSynthesis.cancel()`), pauses/resets `audioElRef`, and revokes the blob `URL`. It runs in a `useEffect` cleanup tied to `[selectedLanguage]` and unmount.

2. **Soundbox Payment Announcement (`src/services/soundboxAudio.ts`):**
   - Called from `apiService.processSkimPayment(...)` when `playAudioNotification` is true (triggered by `RepaymentDashboard`).
   - `SoundboxAudioService.playChime()` uses Web Audio API (`AudioContext`, two sine oscillators at A5->C6 and E6->G6 over 550 ms) to play a ding-dong chime.
   - Then `announcePayment` cancels active `window.speechSynthesis` and speaks a short payment received phrase in `hi-IN`, `ta-IN`, `bn-IN`, `mr-IN`, or `en-IN` directly via `SpeechSynthesisUtterance` (does not call `/api/speak`).

**Gaps vs Simple Mode Skills (`voice-first`, `local-language-first`):**
- No centralized audio-unlock gate: `AudioContext` and `speechSynthesis` are only triggered inside individual screen buttons today, not unlocked on a first language-tap and reused for auto-speak on screen entry.
- `CashflowReportScreen` only speaks on manual click of "Listen"; other screens have no screen-entry speech or "Listen again" button.
- `apiService.speakText` does not return an audio controller or track Polly vs browser TTS uniformly across screens.

---

### 1.5 API Calls Per Screen

| Screen / Module | Endpoint | Method | Purpose | Fallback / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `App.tsx` (on auth) | `/api/my-latest-report` | `GET` | Restore saved report, active loan, skim events | Falls back to `localStorage` (`udhaarai-state:<id>`) when in memory mode |
| `UploadScreen` | `/api/parse-statement` | `POST` | Parse CSV/TXT text + enrich + compute analytics/underwriting | Throws error on failure; retries via `lastRetryAction` |
| `UploadScreen` | `/api/parse-pdf-statement` | `POST` | Extract & parse base64 PDF (max 10 MB) | Throws error on failure (422 if scanned/encrypted) |
| `App.tsx` (after upload/demo) | `/api/underwrite` | `POST` | Compute `eligibleAmount`, `recommendedSkimRate`, `recommendedTenureMonths` | Silent fallback to persona/parsed defaults on failure |
| `App.tsx` & `CashflowReportScreen` | `/api/explain` | `POST` | LLM vernacular summary, highlights, audioTranscript | Silent fallback to `buildDataDerivedExplanation` (`deterministic`) |
| `CashflowReportScreen` | `/api/eval-results` | `GET` | Optional parser benchmark accuracy card | Returns `null` if missing |
| `CashflowReportScreen` | `/api/speak` | `POST` | Polly MP3 TTS (`en` and `hi` only; 422 for `ta`/`bn`/`mr`) | Falls back to `window.speechSynthesis` |
| `LoanOfferScreen` | `/api/loan/disburse` | `POST` | Create simulated `ActiveLoan` in DB or memory store | Surfaces error + Retry button |
| `RepaymentDashboard` | `/api/repayment/skim` | `POST` | Record QR sale auto-skim or direct repayment | Returns updated `loan` + `skimEvent`; `DEMO_LOAN_EXPIRED` triggers recovery |
| `RepaymentDashboard` | `/api/stream/random-tx` | `GET` | Random simulated customer payment for Auto Live Stream | Local 3-item fallback array |

---

### 1.6 Data Needs of the Five Simple Mode Screens & Existing Field Mapping

| Simple Screen | UI Need | Existing Source / Fields | Gap / Derivation Needed |
| :--- | :--- | :--- | :--- |
| **1. Language** | 5 big script buttons (`हिन्दी`, `தமிழ்`, `বাংলা`, `मराठी`, `English`); tap speaks name & unlocks audio | `SUPPORTED_LANGUAGES` (`code`, `nativeName`, `greeting`) in `src/data/mockData.ts` | Add Simple-mode language greeting phrase + audio unlock state |
| **2. Pick your shop** | 3 big picture cards (Tea stall, Vegetable seller, Mobile repair) + smaller "Use my own statement" card | `SYNTHETIC_DEMO_MERCHANTS` in `UploadScreen.tsx` (`tea-stall`, `vegetable-vendor`, `mobile-repair` + `demo-*.csv` raw CSVs) and `parseStatement` / `parsePdfStatement` | `SYNTHETIC_DEMO_MERCHANTS` is private inside `UploadScreen.tsx`; extract to shared data module. Note: `MERCHANT_PERSONAS` has Priya/Vikram/Ramesh; Simple mode's 3 shops align with the 3 `SYNTHETIC_DEMO_MERCHANTS` (tea stall, vegetable seller, mobile repair) |
| **3. Your shop's health** | Traffic light (`green`/`amber`/`red`) with face + 1 spoken sentence; 3 picture cards (**Money in**, **Money out**, **Safe days**) with big `₹` amount/value + bar | `CashflowReportData`: `avgMonthlyIncome` (Money in), `avgMonthlyExpenses` (Money out), `lowBalanceDays` / `monthsCovered` / `cashBufferDays`, `volatilityScore`, `volatilityLabel` | **No traffic light field exists** on `CashflowReportData`. Derive `green`/`amber`/`red` readiness signal from `volatilityScore` + `lowBalanceDays` + net surplus (`avgMonthlyIncome > avgMonthlyExpenses`). **Note:** `Safe days` can be derived cleanly from `30 - lowBalanceDays` (monthly safe days) or `cashBufferDays` (note: `/api/my-latest-report` sets `cashBufferDays: 0`, whereas `lowBalanceDays` is always persisted and returned by `parseStatement` & `MERCHANT_PERSONAS`!). Also `Safe days` has no rupee amount — verify display: `Money in` & `Money out` show `₹` + bar, while `Safe days` shows days out of 30 + bar (or daily surplus `₹` + safe days) |
| **4. Your loan offer** | One big rupee amount, worked example `'Sale of Rs 100: Rs X goes to your loan, the rest is yours'` using real skim rate, 2 huge buttons (`Yes, I want it` / `Not now`), demonstration disclaimer spoken once | `CashflowReportData`: `eligibleAmount`, `skimRatePercent`, `interestRate`, `tenureMonths`, `persona.name`, `persona.shopName`, analytics fields for `apiService.disburseLoan(...)` | Compute `X = Math.round(skimRatePercent)` (or 1 decimal if fractional) and `rest = 100 - X`. Confirm before calling `disburseLoan` (`big-and-forgiving`). Default lender name (`'Partner lender (simulated)'`) passed without showing lender picker |
| **5. Your repayment** | Bar showing **still to pay**, last 3 sales, 3 preset buttons to try a customer payment | `ActiveLoan`: `outstandingBalance`, `totalRepayable`, `amountRepaid`, `skimPercentage`, `skimHistory` (`slice(0, 3)`), `dbLoanId`, `id`; `apiService.processSkimPayment(...)` | Pick 3 preset amounts (e.g., `₹100`, `₹250`, `₹500`) from shop context; show `outstandingBalance` vs `totalRepayable` progress bar; hide `creditScore/900` (`traffic-light-not-score`) |

---

### 1.7 Bundle Structure and Size

Measured via `npx vite build` (`vite v6.4.3`, 2,724 modules transformed):

| Output Asset | Raw Size | Gzip Size | Notes |
| :--- | :--- | :--- | :--- |
| `index.html` | `1.43 kB` | `0.61 kB` | Entry HTML |
| `assets/index-qWHcXBBs.css` | `61.15 kB` | `10.87 kB` | Tailwind CSS v4 + custom rules |
| `assets/index-1ETXZOG5.js` | `1,304.76 kB` | `343.70 kB` | **Single monolithic JS bundle** |
| `assets/udhaarai-logo-icon-BcVee_Ge.png` | `808.95 kB` | — | Imported in `Navbar.tsx` (also duplicated in `public/udhaarai-logo-icon.png`) |

Vite emits the chunk size warning:
`(!) Some chunks are larger than 500 kB after minification.`

**Root causes of the 1,304.76 kB JS chunk:**
1. **Zero code-splitting (`React.lazy`)**: `App.tsx` statically imports all 4 screens, both modals, `AuthPage`, and `mockData.ts`.
2. **`recharts` + `d3-*` eagerly bundled**: Imported top-level in `CashflowReportScreen.tsx`.
3. **217 KB raw CSV inlined in JS**: `UploadScreen.tsx` imports `sample-transaction-export.csv?raw` (`216,954` bytes) directly into the main bundle.
4. **Heavy `mockData.ts` (`41,476` bytes)**: Includes large `BACKEND_ARCHITECTURE_SPEC` strings and full 5-language transcripts for 4 personas, imported by `App.tsx`, `Navbar.tsx`, `UploadScreen.tsx`, `CashflowReportScreen.tsx`, `LoanOfferScreen.tsx`, `ArchitectureModal.tsx`, and `api.ts`.
5. **Uncompressed 809 KB logo PNG**: `src/assets/udhaarai-logo-icon.png` (`808,948` bytes) is bundled alongside a duplicate in `public/`.

---

### 1.8 What Makes Simple Mode Hard (Coupling & Friction Points)

1. **Tight coupling in `App.tsx`:** Navigation (`currentScreen`), auth gating (`AuthPage`), server restoration (`fetchMyLatestReport`), report generation (`generateFullReport`), and `localStorage` caching are intertwined in one 477-line component.
2. **Auto-redirect on reload conflicts with Simple flow:** `App.tsx` restores saved state and immediately jumps `currentScreen` to `'repayment'` or `'cashflow'`, skipping Language selection (Screen 1) and audio unlock.
3. **Auth gate before Language selection:** When Supabase env vars are configured, `!isAuthenticated` renders `AuthPage` (English-only, small inputs, no voice) before the user even sees Language selection.
4. **`selectedLanguage` triggers `/api/explain` automatically:** In `App.tsx` (line 234), `selectedLanguage` is in the dependency array of the `generateFullReport` `useEffect`, causing a network call + loading screen if language changes, and `/api/explain` returns long LLM paragraphs (> 12 words, financial jargon) that violate `plain-words`.
5. **`SYNTHETIC_DEMO_MERCHANTS` trapped in `UploadScreen.tsx`:** The 3 shop CSV presets (`demo-tea-stall.csv`, `demo-vegetable-vendor.csv`, `demo-mobile-repair.csv`) are defined as a local constant inside `UploadScreen.tsx` instead of a shared data module, while `MERCHANT_PERSONAS` in `mockData.ts` only has 2 of those 3 categories (`ramesh-tea`, `priya-tailor`, `vikram-mobile`, `lakshmi-kirana`).
6. **`RepaymentDashboard.tsx` exposes `creditScore/900`:** Line 218 renders `Trust Score: {activeLoan.creditScore}/900`, directly violating `traffic-light-not-score` if reused.
7. **Polly TTS only supports `en` and `hi`:** `ta`, `bn`, `mr` return HTTP 422 from `/api/speak`, falling back to `window.speechSynthesis`, which may lack `ta-IN`/`bn-IN`/`mr-IN` system voices on budget Android devices unless handled gracefully.
8. **`index.css` light-theme hacks:** Lines 179–211 override `.text-white*` and `.bg-white/*` globally under `[data-theme='light']`, which can cause subtle contrast surprises if Simple mode uses `text-white` on dark/colored buttons (e.g., green/amber/red traffic light or primary buttons).
9. **In-memory loan loss on server restart:** In `memory` persistence mode (`dbLoanId == null`), restarting the server loses active demo loans (`DEMO_LOAN_EXPIRED`), requiring a gentle recovery path in Simple mode.

---

## 2. Proposed Architecture for Simple Mode

### 2.1 File Layout (`src/simple/`)

Keep Simple mode isolated in `src/simple/` and lazy-load Advanced mode (`src/components/*`) so Simple mode loads fast on slow connections.

```text
src/
├── App.tsx                             # Thin root shell: mode switch ('simple' | 'advanced'), shared domain state, lazy Advanced view
├── simple/
│   ├── SimpleApp.tsx                   # 5-screen Simple flow + persistent header/footer + audio lifecycle
│   ├── types.ts                        # SimpleScreen ('language' | 'shop' | 'health' | 'offer' | 'repayment'), TrafficLightState
│   ├── i18n/
│   │   ├── index.ts                    # t(lang, key, params) with automatic English fallback
│   │   ├── en.ts                       # Master plain-word keys (<12 words, docs/PLAIN_WORDS.md)
│   │   ├── hi.ts
│   │   ├── ta.ts
│   │   ├── bn.ts
│   │   └── mr.ts
│   ├── data/
│   │   └── shopPresets.ts              # Shared 3 shop presets (tea stall, vegetable seller, mobile repair) referencing demo-*.csv
│   ├── services/
│   │   └── simpleSpeech.ts             # Session audio unlock, Polly (/api/speak for en/hi) + speechSynthesis fallback, cancel-on-navigate
│   ├── utils/
│   │   ├── formatRupees.ts             # Indian digit grouping (₹1,50,000) & worked Rs 100 skim math
│   │   └── healthSignal.ts             # Maps CashflowReportData -> 'green' | 'amber' | 'red' + plain-word reason key
│   ├── components/
│   │   ├── SimpleHeader.tsx            # Strictly 4 actions: Home, Listen again, Language, Help (icon + label + spoken label)
│   │   ├── SimpleFooter.tsx            # Small 'Advanced view' switch link + demo notice
│   │   ├── PictureWordButton.tsx       # >=56px tap target, >=18px text, icon + word + spoken label on press/focus option
│   │   ├── RupeeBarCard.tsx            # Big ₹ amount + proportional visual bar / coin icon
│   │   ├── TrafficLightCard.tsx        # Green/Amber/Red light + face icon + 1 plain sentence (no numeric score)
│   │   ├── ConfirmModal.tsx            # Confirm before committing money (loan accept / repayment if configured)
│   │   ├── GentleErrorCard.tsx         # Icon + plain words + spoken error + 'Try again' + 'Back'
│   │   ├── HelpSheet.tsx               # Plain-word help overlay (spoken aloud on open)
│   │   └── SkeletonScreen.tsx          # Lightweight skeleton placeholders for loading states
│   └── screens/
│       ├── LanguageScreen.tsx          # Step 1: 5 big native-script buttons; unlocks audio & speaks language name
│       ├── PickShopScreen.tsx          # Step 2: 3 big shop picture cards + smaller 'Use my own statement' card
│       ├── ShopHealthScreen.tsx        # Step 3: Traffic light + 3 cards (Money in, Money out, Safe days) + primary CTA
│       ├── LoanOfferScreenSimple.tsx   # Step 4: Big ₹ offer + 'Sale of Rs 100...' example + 'Yes, I want it' / 'Not now'
│       └── RepaymentScreenSimple.tsx   # Step 5: Still-to-pay bar + last 3 sales + 3 preset customer payment buttons
└── advanced/ (or existing src/components/*)
    └── AdvancedShell.tsx               # Lazy-loaded wrapper holding Navbar, UploadScreen, CashflowReportScreen, LoanOfferScreen, RepaymentDashboard, Modals
```

---

### 2.2 How the Mode Switch Will Work

- **Default:** `uiMode` state in `App.tsx` defaults to `'simple'` (can optionally persist user preference in `localStorage` under `udhaarai-ui-mode`, defaulting to `'simple'` on first visit).
- **Bundle splitting (`light-and-fast`):**
  - `App.tsx` uses `React.lazy(() => import('./advanced/AdvancedShell'))` wrapped in `<Suspense fallback={<SkeletonScreen />}>`.
  - Consequently, `recharts`, `ArchitectureModal`, `EditProfileModal`, `UploadScreen` (including the 217 KB `sample-transaction-export.csv?raw`), and `BACKEND_ARCHITECTURE_SPEC` are **split out of the initial Simple mode bundle**.
  - Move `SUPPORTED_LANGUAGES` to a tiny `src/data/languages.ts` so Simple mode does not pull in the 41 KB `mockData.ts`.
  - Replace the 809 KB `udhaarai-logo-icon.png` import in Simple mode with a lightweight inline SVG or small icon (`lucide-react`), keeping the PNG only in Advanced `Navbar` (or optimizing it later if approved).
- **Switching modes:**
  - Simple mode footer has a small **Advanced view** link (`onSwitchToAdvanced`) that stops active speech (`simpleSpeech.stop()`) and switches `uiMode` to `'advanced'`.
  - Advanced `Navbar` gets a small **Simple view** pill/button to return to Simple mode.
  - Both modes share the same `selectedLanguage`, `reportData`, and `activeLoan` state in `App.tsx` (or a lightweight shared hook/context), so switching to **Advanced view** mid-flow shows the exact same report or active loan without re-uploading.

---

### 2.3 Mapping the Five Simple Screens to Existing State & API Calls

| Simple Screen | Entry / Trigger | State Read / Written | API Calls Made |
| :--- | :--- | :--- | :--- |
| **1. Language** (`LanguageScreen`) | Default entry screen (always shown first if audio not yet unlocked, or remembered language pre-highlighted) | Sets `selectedLanguage` (`localStorage: udhaarai-lang`), sets `audioUnlocked = true`, speaks greeting in chosen language | None (instant zero-network screen) |
| **2. Pick your shop** (`PickShopScreen`) | After tapping a language | Tap Tea stall / Vegetable seller / Mobile repair -> parses bundled CSV; or tap "Use my own statement" -> file picker (`.csv`, `.txt`, `.pdf`) | `POST /api/parse-statement` (or `/api/parse-pdf-statement` for PDF) -> updates `reportData` |
| **3. Your shop's health** (`ShopHealthScreen`) | After statement parse completes | Reads `reportData.avgMonthlyIncome`, `avgMonthlyExpenses`, `lowBalanceDays`, `volatilityScore`; computes traffic light (`green`/`amber`/`red`); speaks 1-sentence health summary + honest-trust demo note once | None on view if `parse-statement` already returned `analytics` + `underwriting` (optional `POST /api/speak` for `en`/`hi` TTS) |
| **4. Your loan offer** (`LoanOfferScreenSimple`) | Tap primary CTA from Screen 3 | Reads `reportData.eligibleAmount`, `skimRatePercent`, `interestRate`, `tenureMonths`; computes `Rs 100 -> Rs X to loan, Rs (100 - X) yours`. Confirm modal -> **Yes, I want it**; **Not now** returns back | `POST /api/loan/disburse` on confirmed **Yes, I want it** -> sets `activeLoan`, advances to Screen 5 |
| **5. Your repayment** (`RepaymentScreenSimple`) | After loan disbursal (or resumed if user chooses from Home) | Reads `activeLoan.outstandingBalance`, `totalRepayable`, `skimPercentage`, `skimHistory.slice(0, 3)`; 3 preset buttons (e.g. `₹100`, `₹250`, `₹500`) | `POST /api/repayment/skim` on preset tap + `SoundboxAudioService.playChime()` + spoken confirmation in `selectedLanguage` |

**Note on skipping `/api/explain` in Simple mode:** `parse-statement` already returns `analytics` and `underwriting`. Skipping `/api/explain` in Simple mode avoids slow LLM round-trips on 2G/3G connections and guarantees all spoken and visible copy strictly obeys `docs/PLAIN_WORDS.md` and the `< 12 words` rule.

---

### 2.4 Reusable Simple Mode Components

1. **`SimpleHeader`** — Strictly 4 buttons: **Home**, **Listen again**, **Language**, **Help** (every button has icon + short local-language label + spoken label).
2. **`SimpleFooter`** — Small **Advanced view** link + short plain-word demonstration reminder.
3. **`PictureWordButton`** — Enforces `min-h-[56px]`, `text-[18px]+`, generous padding, icon + label in chosen language, and optional spoken label announcement.
4. **`TrafficLightCard`** — Renders green / amber / red circle + distinct face icon (`Smile` / `Meh` / `Frown`) + 1 plain-word sentence (never color alone, never numeric score).
5. **`RupeeBarCard`** — Displays big Indian-grouped amount (`₹85,000`) + icon + horizontal fill bar (with proportional width relative to a clear baseline).
6. **`WorkedSkimExample`** — Renders `'Sale of Rs 100: Rs X goes to your loan, the rest is yours'` visually with coin/split bar and speaks it aloud.
7. **`GentleErrorCard`** — Plain-word error message + icon + auto-spoken message (when unlocked) + **Try again** (`>=56px`) + **Back** (`>=56px`); strips all error codes and stack traces.
8. **`ConfirmSheet`** — Two-button confirmation modal (**Yes** / **Not now**) before committing money (`disburseLoan`, and optional payment confirmation).
9. **`SkeletonScreen`** — Pulsing card/bar placeholders during statement parsing, loan creation, or lazy-loading Advanced view.

---

## 3. Effort Estimate (Prompts U2 to U10) & Risks

### 3.1 Effort Estimate

| Step | Scope | Estimate |
| :--- | :--- | :--- |
| **U2** | Extract `src/data/languages.ts` & `src/simple/data/shopPresets.ts`; build `src/simple/i18n/*` key-based dictionaries for all 5 languages using `docs/PLAIN_WORDS.md` (<12 words/sentence) | Small–Medium (1–2 hrs) |
| **U3** | Build `src/simple/services/simpleSpeech.ts` (audio unlock on tap, Polly `/api/speak` for `en`/`hi`, `speechSynthesis` fallback for `ta`/`bn`/`mr`, cancel-on-navigate) + `SimpleHeader`, `SimpleFooter`, `HelpSheet`, `ConfirmSheet`, `GentleErrorCard`, `SkeletonScreen` | Medium (2–3 hrs) |
| **U4** | Build Screen 1 (`LanguageScreen`) + Screen 2 (`PickShopScreen` with 3 shop cards + "Use my own statement" CSV/PDF upload) + wiring to `/api/parse-statement` & `/api/parse-pdf-statement` | Medium (2–3 hrs) |
| **U5** | Build Screen 3 (`ShopHealthScreen`: `TrafficLightCard` + 3 `RupeeBarCard`s for Money in, Money out, Safe days + `honest-trust` demo notice spoken once) | Small–Medium (1.5–2 hrs) |
| **U6** | Build Screen 4 (`LoanOfferScreenSimple`: big ₹ amount, Rs 100 worked example, Confirm modal, **Yes, I want it** / **Not now**, `disburseLoan`) | Small–Medium (1.5–2 hrs) |
| **U7** | Build Screen 5 (`RepaymentScreenSimple`: still-to-pay bar, last 3 sales, 3 preset customer payment buttons, Soundbox chime + voice, `DEMO_LOAN_EXPIRED` gentle recovery) | Medium (2 hrs) |
| **U8** | Refactor `App.tsx` + `AdvancedShell.tsx` with `React.lazy` & `Suspense`, verify Simple mode initial JS chunk size drops sharply (no `recharts` or 217 KB sample CSV in initial chunk) | Medium (1.5–2 hrs) |
| **U9** | Mobile `360px` responsive & accessibility pass (verify `>=56px` tap targets, `>=18px` base font, above-the-fold primary CTA, zero horizontal scroll, system font fallback for all 5 scripts) | Small–Medium (1.5–2 hrs) |
| **U10** | End-to-end verification (typecheck `npm run lint`, unit tests `npm test`, `npm run build` chunk audit, manual walkthrough of all 5 screens + Advanced view toggle + error states) | Medium (2 hrs) |

### 3.2 Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Missing Indic TTS voices on cheap Android phones** | `ta`, `bn`, `mr` return 422 from `/api/speak` and rely on device `speechSynthesis`, which may lack Tamil/Bengali/Marathi voices offline | Always render identical visible text (`voice-first`); fail silently without blocking UI if `speechSynthesis` has no matching voice; play Web Audio chime as tactile feedback |
| **Supabase Auth gate blocks Simple mode entry** | If `isSupabaseConfigured` is true, unauthenticated users land on English-only `AuthPage` before Screen 1 | Decide during U8/U9 whether Simple mode demo works in guest/sandbox mode before sign-in or if `AuthPage` needs a Simple-mode bypass/guest option (requires explicit confirmation before touching auth) |
| **Main bundle still > 500 kB after lazy-loading** | `@supabase/supabase-js` + `motion` + `lucide-react` may still produce a large vendor chunk on slow 2G/3G | Lazy-load `AdvancedShell`, `recharts`, and `sample-transaction-export.csv`; keep Simple mode animations CSS-only instead of importing `motion/react` inside `src/simple/` |
| **Global `[data-theme='light']` CSS overrides in `src/index.css`** | Overrides `.text-white` to `#0F172A`, breaking white text on colored primary/traffic-light buttons | Scope Simple mode styles cleanly or avoid raw `text-white` where `index.css` overrides it (use explicit CSS variables or scoped classes) |
| **In-memory loan expiry on server restart** | `processSkimPayment` throws `DEMO_LOAN_EXPIRED` when `dbLoanId == null` | Catch `DEMO_LOAN_EXPIRED` in `GentleErrorCard` with plain words and a single **Start again** / **Try again** button back to Screen 4 |
| **Translation accuracy & <12-word constraint across 5 scripts** | Machine-translated Hindi/Tamil/Bengali/Marathi copy may use formal banking terms instead of `PLAIN_WORDS.md` | Keep all keys concise, review against `docs/PLAIN_WORDS.md`, and verify no sentence exceeds 12 words |

---

*Awaiting your approval before writing any application code.*
