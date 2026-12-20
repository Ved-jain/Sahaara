# Sahaara progress

This is the shared team log. Record backend and AWS work under **Saket** and frontend work under **Ved**. Include what changed, what was verified, and any open blockers. Keep earlier entries and leave the other teammate’s section intact unless you’re recording an agreed handoff.

## Saket

Backend and AWS infrastructure.

### Milestone 0

- Read the full specification from the owner’s pasted prompt. The workspace initially had no tracked app files. Git resolves to the parent coding directory. Stage only Sahaara paths.
- Node 24.22.3 and npm 11.19.1 are available. AWS CLI and SAM were absent from PATH. Account, check-in, credentials and billing remain owner checks. No cloud resources created.
- The [official event clock](https://www.wemakedevs.org/aws/winter) opened at 08:00 IST on December 17. Workspace clock was 14:29 IST.
- The initial candidate region was Mumbai (`ap-south-1`). AWS documents Neural Polly there with Kajal for Hindi. Verify in the selected account before deployment. Authorized network checks reached npm and both Open-Meteo endpoints after sandbox DNS blocked the initial checks.
- Suggested demo budget alert is USD 5, pending owner approval and region-specific estimates. An alert does not cap spending. Teardown and deployment steps are in the README.
- Open-Meteo open access is for non-commercial use, including prototype evaluation within its limits. Source attribution includes CAMS for AQI.

### Milestone 1

#### Implemented

- Frontend handoff in [docs/api.md](docs/api.md). Use `npm run dev:api` and `http://localhost:3001/v1`.
- Workspace and toolchain files are `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.mjs`, `.gitignore`, and the API and core workspace manifests.
- `packages/core/src/index.ts` implements advisory rules and the walking-window search. `apps/api/src/environment.ts` validates provider units, joins UTC timestamps, and independently caches weather and air data.
- `apps/api/src/api.ts`, `local.ts`, and `lambda.ts` implement the routes, a local HTTP adapter, and the AWS adapter. `infra/template.yaml` defines the SAM stack. `README.md` contains setup, deployment, and teardown steps.
- Prototype preferences expire with the 24-hour adult device session. The scheduled job uses one configured Delhi cell by default and caps the configured list at ten. Gateway-level route limits bound aggregate demo traffic. The walking-window optimizer requires complete daylight forecast hours for the continuity buffer, which can skip opportunities near sunrise or sunset.

#### Verified

- Both Open-Meteo endpoints returned HTTP 200 for the approximate Delhi test location. Each supplied 72 hourly UTC entries with expected units. The initial live probe found no nulls in the requested hourly fields. The parser tests cover nulls and incomplete sources.
- Live loopback HTTP smoke on December 17 checked CORS, adult onboarding, a 72-hour joined forecast and the Hindi text fallback. At 09:04 UTC the API returned `consider_later` and `NO_FAVOURABLE_WINDOW` for this demo location.
- `npm run check` passed lint, typecheck, tests and the Lambda bundle build. `node --import tsx tests/backend.test.ts` reported eight passing tests. The built bundle loads and exports the handler.
- `cfn-lint --regions ap-south-1 --template infra/template.yaml` passed offline with cfn-lint 1.63.0. This checks the template and SAM transform locally.

#### Pending owner and integration checks

- Initial deployment is complete. The hosted frontend origin and physical-phone test remain pending.
- After Ved publishes the frontend, update `FrontendOrigin`, test the full flow and Polly playback on a physical phone, and obtain fluent Hindi review.
- Teammate can integrate against the local HTTP contract now. The next milestone adds foreground walking and the labelled simulation after day-one backend integration.

### AWS Agent Toolkit

- Installed AWS CLI 2.44.2 and uv 0.13.17. Signed in with the `sahaara` profile and verified project credentials with STS.
- Installed 28 default skills and configured the generated AWS MCP entries for Codex, Claude Code, Cursor, and Gemini CLI to use `sahaara`. Verified the Toolkit catalog in `us-east-1` with 138 entries returned.
- Installed the new AWS experience rules in the project. The selected AWS project Region is `ap-southeast-2`, superseding the earlier Mumbai candidate. The Toolkit catalog uses `us-east-1`. No app deployment was attempted.

### AWS spending limit

- The owner reports USD 100 in AWS credits and sets a USD 100 ceiling for Sahaara's total AWS charges. Check the available credit, applicable charges, and expected usage before provisioning. Target a demo cost well below the ceiling and pause if projected charges could exceed it. The proposed USD 5 alert is an early warning and does not cap charges.

### GitHub

- Published the initial backend and infrastructure to `main` in commit [`452536b`](https://github.com/sakettt114/Sahaara/commit/452536b782e87185dd771b26df03f1509de597db). Updated the README to describe the team responsibilities and shared API contract, and ran `npm run check` before publishing.

### Sydney deployment · December 17

- Deployed `sahaara-demo` with SAM CLI 1.175.0 in `ap-southeast-2`. The CloudFormation stack reached `CREATE_COMPLETE`.
- API base URL is `https://9oxnjqwdt3.execute-api.ap-southeast-2.amazonaws.com/v1`. Browser CORS currently allows `http://localhost:5173`.
- Verified through the HTTPS API: CORS, protected routes, device creation, 72 forecast hours for the Delhi test cell, advisory and walking-window responses, DynamoDB cache reuse, and a 41,660-byte Hindi MP3 served through a signed S3 URL. The observed result was `consider_later` and `NO_FAVOURABLE_WINDOW`.
- Confirmed the hourly EventBridge rule is enabled and invoked its Lambda once with a scheduled event. It reported one cell and zero failures. AWS reported an active Free plan with USD 100 in remaining credits during preflight. The four-day demo estimate was about USD 3 before credits for 10,000 API requests, including a USD 2 allowance for logs, storage, events, and transfer.

### Day 2 · local integration and walking zone

- GitHub `main` was at `c4ed713`, including Ved’s merged frontend. Preserved rule `v1` and the local deterministic cache-test fix.
- Before walking changes, `npm run check` passed. The local backend returned 72 live Delhi forecast hours, `consider_later`, `NO_FAVOURABLE_WINDOW`, and the Hindi text fallback. The AWS project remains under verification, so live Polly playback was blocked.
- Walking-zone setup keeps the exact centre and radius in browser storage. The shared reducer uses GPS accuracy plus a 20 m buffer, three outside fixes spanning at least 20 s to confirm an exit, and two inside fixes spanning at least 10 s to confirm a return.

#### Foreground walk and simulator

- Added live zone sessions with explicit start/end, permission handling, stale-fix messages, foreground-only GPS, and optional screen wake lock. The reducer discards current fixes when a session ends. No walk data or exact zones are sent to the backend.
- Added a labelled, step-by-step simulation using the same reducer. The route checks boundary jitter, an isolated outside fix, a sustained exit, and a sustained return. Confirmed departures request one on-device Hindi or English reminder per episode, subject to a 60-second cooldown. The app shows text and a manual playback control.
- `npm run check` passed lint, typecheck, 13 backend/core tests, 23 web tests, and both production builds. The Firefox mobile-sized smoke passed its live Delhi dashboard, walking-window, simulated departure, reminder count, and session-end assertions. The browser session and temporary WebDriver process were closed.
- Physical-phone GPS and actual Hindi voice output remain unverified. AWS restoral, hosted integration, and deployment remain blocked while the original Sydney project is under verification. Made no AWS resource changes and kept the USD 100 spending ceiling. Family pairing, sharing consent, and Telegram remain deferred until the P0 device checks pass.

### Day 2 · shared walks, Telegram, forecast comparison, and replay

- Added local adult and family bearer identities, random single-use pairing codes, role and owner checks, explicit status consent, optional alert consent, and revocation by either participant. Each live walk starts private unless the adult selects an approved link.
- The in-memory shared-walk service runs the same geofence reducer as the browser. Family sees active, paused, uncertain, or completed state and update times. The server does not retain GPS trails. Revocation cuts off access and ends sharing. Completion clears the zone and leaves a short-lived status summary.
- The optional server-side Telegram adapter polls a test bot for one-time private-chat links and dispatches one claimed alert per sustained departure episode. Mocked linking, duplicate sends, and failed/uncertain delivery passed. No bot credentials were configured, so no real message was sent.
- The relative hour uses the same v1 classification as the backend and only appears when the favourable-window search finds nothing. It does not alter absolute thresholds, the current advisory, or voice copy.
- Added a local read-only replay of 48 real Delhi airport observations for December 24, 2025 UTC. The fixture came from IEM ASOS on December 18, 2026. The exact source URL is in the response. Visibility is converted from miles and rounded to metres. AQI is unavailable. This is an observation replay, with no live alert path or backtest accuracy claim.
- `npm run check` passed lint, typechecks, 20 backend/core tests, 26 web tests, and both production builds. A two-identity local HTTP smoke passed role isolation, approval, geofence status, completion, revocation, and archive retrieval.
- AWS resources and infrastructure were left untouched during project verification. The selected Region remains Sydney and the USD 100 ceiling still applies. Hosted integration, real Telegram delivery, physical-device GPS and voice, and backtesting remain pending.

### Day 3 · deployment readiness and visibility backtest

- Replaced process-local family state in the Lambda path with scoped DynamoDB transactions. The default development adapter remains in memory. Pairing, consent, GPS state, and dispatch claims survive separate workers. The existing table schema is unchanged and no AWS resources were accessed or modified.
- Validated cross-instance code consumption, alert deduplication, expiry, completion, and revocation on DynamoDB Local. `npm run check` passed lint, types, tests, and both builds. The separate emulator run passed 22 backend/core tests; the web suite passed 26 tests. Offline SAM lint passed for Sydney.
- Verified two isolated Firefox profiles can request pairing, approve consent, share foreground GPS status, show a sustained in-app alert, observe a return and pause, complete a walk, and revoke access. Browser coordinates were injected. The [readiness review](docs/readiness.md) records privacy, permission, error-handling, and accessibility findings.
- [Delhi IGI visibility backtest](docs/backtest.md): 1,482 matched hours, 187 observed low-visibility hours, 104 false-favourable visibility ratings (55.6%), and 117 misses of the adverse tier (62.6%). Fixed-lead visibility was missing, so the comparison uses a stitched archive and does not validate advance forecasts or the complete walking advisory.
- Added the [Telegram setup and delivery test](docs/telegram.md). Webhook authorization and replay handling passed automated tests. Live Telegram delivery remains unverified pending a consenting recipient and configured test bot.
- Sydney project verification and AWS deployment remain pending. The USD 100 ceiling holds. Physical-phone GPS, audible Hindi playback, and a hosted smoke test remain open.

### Final local release preparation

- Reworded the Hindi and English dashboard, outlook, and favourable voice template as forecast estimates. The copy warns that the model can miss local fog. The release preserves rule v1 and the backtest denominators. Stale favourable windows are withheld, and earlier favourable speech is replaced by the applicable advisory.
- Added [local phone HTTPS](docs/phone-test.md) with an IP-bound temporary certificate and same-origin API proxy. Verified from the computer that the test CA validates TLS, default trust rejects the CA, HTTPS onboarding succeeds, and Vite returns HTTP 403 for the private key path. Physical-phone GPS and audible Hindi output still require a phone.
- Firefox verified keyboard skip navigation, narrow layout, reduced-motion mode, and one simulated departure reminder. Axe reported zero WCAG 2/2.1 A/AA violations on the tested dashboard and expanded family/replay screens. This is an automated scan, with manual screen-reader and phone checks still pending.
- Added the [architecture](docs/architecture.md), [reproducible demo](docs/demo.md), and [Sydney deployment runbook](docs/deploy.md). The runbook keeps credentials out of shell arguments, requires change-set review, and retains the USD 100 ceiling. No AWS calls, deployment, or resource changes were made.
- Telegram setup and actual receipt are pending a dedicated test bot and consenting private chat. Webhook checks, linked-chat authorization, delivery failure handling, and deduplication remain covered locally.
- Final verification passed lint, types, 27 web tests, both production builds, and 22 backend/core tests including the separate DynamoDB Local run. Sydney SAM lint passed offline.

### Local hackathon submission · December 20

- Prepared the [architecture](docs/architecture.md), [2 minute 45 second demo](docs/demo.md), [local phone HTTPS setup](docs/phone-test.md), [visibility backtest](docs/backtest.md), [Telegram guide](docs/telegram.md), [readiness review](docs/readiness.md), and [submission writeup](docs/submission.md) from `day3-deployment-readiness` alongside persistent DynamoDB family sharing (`family-store.ts`).

## Ved

Frontend and integration.

- Start with [the API contract](docs/api.md). From the repository root, run `npm ci` and `npm run dev:api`. The local base URL is `http://localhost:3001/v1`. The backend permits the default frontend origin `http://localhost:5173` and can be started with `FRONTEND_ORIGIN` set to a different origin.
- Create an adult device via `POST /devices`, then send its bearer token with preference, forecast, and voice requests. The local API uses real Open-Meteo data and returns the Hindi text fallback for voice. For live AWS audio and integration, set the API base to `https://9oxnjqwdt3.execute-api.ap-southeast-2.amazonaws.com/v1` while serving the frontend from `http://localhost:5173`.
- Develop frontend changes on a branch from `main`. If the UI needs a contract change, record it here and coordinate with Saket before changing shared types or backend routes.

### Milestone 1 · Frontend Day-One Flow (`feat/web-companion`)

#### Implemented

- Added `apps/web` workspace (`@sahaara/web`) with React 19, TypeScript, Vite 7, Tailwind CSS v4, Lucide icons, and self-hosted `Noto Sans` + `Noto Sans Devanagari` fonts. Added `dev:web` and integrated `apps/web` into root `lint`, `typecheck`, `test`, and `build` scripts without modifying `packages/core`, `apps/api`, or `infra`.
- Implemented `apps/web/src/api/client.ts` following [docs/api.md](docs/api.md): `POST /devices` (`{"role":"adult"}`) session onboarding persisted in `sessionStorage`, automatic re-onboarding on `401`, bounded backoff retry on `429`, `409` preference version-conflict reload+retry, in-flight GET coalescing, and typed error handling (`503`, gateway non-envelope errors, network failures).
- Built mobile-first, high-contrast UI (`>= 48px` tap targets, visible `:focus-visible` outlines, skip link, `tabular-nums`, zero-preserving metric formatting):
  - Location selection (`LocationPanel`) with Indian city presets (including New Delhi `28.6,77.2`), browser geolocation, and manual coordinate entry while keeping friendly location labels locally.
  - Primary advisory banner (`AdvisoryCard`) covering `favourable`, `caution`, `consider_later`, and `uncertain` with plain-language wording that avoids false safety guarantees.
  - Integrated Hindi/English voice guidance (`GET /voice/:templateId?lang=hi|en`) that keeps spoken text visible, refreshes expired signed audio URLs, plays/pauses when `audioUrl` is present, and cleanly handles unavailable audio or playback failures.
  - Walking window card (`WalkingWindowCard`) converting UTC boundaries to `preferences.timeZone` via `Intl.DateTimeFormat`, handling `NO_FAVOURABLE_WINDOW` explicitly, and linking to an expandable `PreferencesPanel` (`start`, `end`, `durationMinutes`, `timeZone`, optional `comfort` bounds).
  - Environmental readings and freshness (`EnvironmentMetrics`, `FreshnessAndSources`) displaying visibility, regional US AQI (with US vs India CPCB distinction), temperature, humidity, plain-language `advisory.reasons`, independent `weatherFetchedAt` / `airFetchedAt` timestamps (`> 90 min` stale detection), partial-source alerts, and limitations.

- **Mobile-first UX & elderly-readability pass**:
  - Updated primary advisory hero (`AdvisoryCard`) to lead with unambiguous action guidance (**Walk now / Be careful / Wait for later / Wait — data incomplete** in Hindi & English without false safety guarantees), inline plain-language reasons right inside the first viewport, a larger `>= 58px` Play/Pause button with audio playback progress indicator, and a slimmed area bar (`LocationPanel`).
  - Updated `WalkingWindowCard` to present `Walk after <time>` / `<time> के बाद सैर करें` when current conditions advise waiting, and added `HourlyOutlook` displaying the next 6 upcoming forecast hours in the user’s timezone with suggested-window highlighting.
  - Added explicit scope footer note clarifying Sahaara is an environmental walking aid with no medical, emergency, or background tracking features.

- **14-day local AQI baseline & India calibration context**:
  - Added `apps/web/src/api/baseline.ts` fetching `past_days=14&forecast_days=1` from Open-Meteo Air Quality API (0.1°-rounded, 60-minute `sessionStorage` cell cache, non-blocking graceful fallback).
  - Updated `EnvironmentMetrics` to compare current/today’s US AQI against the local 14-day mean, same-hour mean, and 14-day range (`Cleaner than usual` / `Near typical level` / `Higher than usual`), noting India’s typical `120–150+` winter city levels alongside prototype rule `v1` (`≤ 50` / `> 100`).
  - Updated `WalkingWindowCard` to surface the clearest upcoming daylight hour relative to the 14-day baseline when `v1` returns `NO_FAVOURABLE_WINDOW`, without overriding backend `advisory` or Polly voice templates.
  - **Contract change proposal for Saket (`ruleVersion: 'v2'`)**: Observed 14-day Open-Meteo US AQI averages across Indian cities (`Delhi` avg `184` min `128`, `Lucknow` avg `181` min `93`, `Mumbai` avg `147` min `81`, `Bengaluru` avg `77` min `30`). Under `v1` (`<= 50` favourable, `> 100` adverse), Delhi, Lucknow, and Mumbai stay permanently in `consider_later` / `NO_FAVOURABLE_WINDOW`. Propose adding server-cached `past_days=14` baseline stats to `EnvironmentSnapshot` and calibrating `packages/core` `assess()`/`findWindow()` (`v2`) using India-appropriate thresholds + relative-to-baseline bands so `advisory`, `window`, and Polly audio stay aligned.

#### Verified

- `npm run check` passed: ESLint (`0` errors), root + `apps/web` TypeScript checks, `tests/backend.test.ts` (`8/8` passing), Vitest + Testing Library frontend suite (`apps/web/src/__tests__/baseline.test.ts` `3/3` + `client.test.ts` `5/5` + `app.test.tsx` `12/12` = `20/20` passing), esbuild Lambda bundle (`dist/lambda.cjs`), and Vite production build (`apps/web/dist`).
- Verified live integration with `npm run dev:api` (`http://localhost:3001/v1`) and headless Edge mobile viewport (`390×844`): onboarding, Delhi (`28.6,77.2`) Open-Meteo data (`consider_later`, `NO_FAVOURABLE_WINDOW`), Hindi text fallback without broken audio controls, Hindi/English switching, zero horizontal overflow (`scrollWidth === 390`), and `>= 48px` minimum button heights.
- Verified live integration against Saket’s Sydney demo API (`https://9oxnjqwdt3.execute-api.ap-southeast-2.amazonaws.com/v1`, origin `http://localhost:5173`): onboarding, preference sync, cached forecast retrieval, `available` Hindi Polly response (`41,660`-byte `audio/mpeg` S3 `GET` returning `200 OK`), and rendered `Listen to advisory` control at `390×844`. Note: `HEAD` on S3 presigned `GetObject` URLs returns `403` by design; `<audio>` playback uses `GET`.

#### Blockers and pending checks

- **Frontend hosting & CORS**: Hosting URL is not yet deployed; once deployed, pass its exact HTTPS origin to Saket’s SAM stack (`FrontendOrigin`).
- **Physical phone & interactive Chrome DevTools**: Interactive Chrome DevTools check failed to connect (`DevToolsActivePort` missing; `chrome://inspect/#remote-debugging` not enabled). End-to-end physical-phone verification (including mobile Safari/Android audio playback) and fluent Hindi copy review remain pending deployment.
- **Pull request tooling**: `gh` CLI is not installed in this environment; verify remote push permissions or open the PR on GitHub from branch `feat/web-companion` against `main`.

### Day 2+ — Elder-First 3-Tab Frontend Refactor (`feat/elder-first-ui`)
- **Restructured layout into 3 mobile tabs (`Today / आज`, `My Walk / मेरी सैर`, `Family / परिवार`)** via `BottomTabs.tsx` (`min-h-[54px]` tap targets, `aria-current="page"`).
- **Cleaned main `Today` screen for older adults**:
  - Removed technical location clutter (`Forecast grid: cellKey`) from `LocationPanel.tsx`.
  - Replaced technical metrics tile grid with `EnvironmentDepthCard.tsx` showing plain-language **Fog & how far you can see** and **Air quality & breathing** depth meanings, 3-step equal-height visual meters, single-line 14-day local AQI baseline context, and a non-overlapping Temperature + Humidity row (`whitespace-nowrap` / full-width comfort tip).
  - Simplified `HourlyOutlook.tsx` to `Time`, `Temp`, and plain action badge (`Walk now / Be careful / Wait / Dark`).
  - Moved `Sky`, `Wind`, `Dew point`, `PM2.5`, full 4-metric 14-day baseline stats, extra reason codes, and `FreshnessAndSources` into collapsed-by-default `TechnicalDetailsDrawer.tsx`.
- **Streamlined `My Walk` and `Family` workflows**:
  - Added one-tap GPS `"Save where I am as my park"` setup and `100 m / 150 m / 300 m` zone radius chips in `WalkingZone.tsx`, tucking manual coordinates and the practice walk simulator into a collapsed drawer (`toolsOpen`).
  - Separated walker sharing vs family dashboard into two explicit role cards in `FamilyPanel.tsx`, added explicit `id`/`name` form attributes (eliminating browser autofill warnings), and translated historical archive sources + fog depth hints in `HistoricalReplayPanel.tsx`.
- **Verification**:
  - `npm run check` (`eslint .`, root + `@sahaara/web` `tsc`, `20/20` Node backend/core tests, `28/28` Vitest tests across 5 files including updated `walk.test.tsx` and `app.test.tsx`, `esbuild` + `vite build`) exited with `0`.
  - Verified live in Chrome (`http://localhost:5173/` against `http://localhost:3001/v1`) at `390×844` across Hindi and English (`Today`, `My Walk`, `Family`, expanded/collapsed drawers) with `0` app console errors, `0` autofill warnings, and `0` 4xx/5xx API errors.
  - Known limits: AWS Polly audio returns `status: "unavailable"` locally without AWS deployment (text fallback renders clearly); live GPS inside headless/desktop Chrome is verified via mocked geolocation in `walk.test.tsx` (`Save where I am as my park`) and still needs physical phone GPS field testing.

### Day 2+ — Warm Illustrated Visuals, Hindi Readability & Hackathon Differentiators (`feat/elder-first-ui`)
- **Warm Garden Palette & Crisp Devanagari Typography**:
  - Switched from clinical grey-blue to a warm sunlit sandstone/ivory & calming neem-green palette (`#FAF8F4` / `#FFFFFF` / `#18221D` / `#1B5E4A`) in `apps/web/src/styles/index.css`.
  - Bundled `500` medium weight for both `@fontsource/noto-sans` and `@fontsource/noto-sans-devanagari` in `apps/web/src/main.tsx`, prioritized `Noto Sans Devanagari` under `html[lang='hi']` with `line-height: 1.72` / heading `1.42`, and formatted Hindi timestamps using natural day parts (`सुबह / दोपहर / शाम / रात`) in `apps/web/src/utils/format.ts` instead of English `am/pm`.
- **Visual Graphics & Practical Elder Features (`apps/web/src/`)**:
  - Built geometric SVG winter park illustration (`MorningParkScene`) adapting dynamically to fog visibility, air haze, and daylight/nighttime, plus interactive 4-stop park sightline diagram (`SightlineDiagram`: `0m -> 50m -> 200m -> 500m+`) in `MorningSceneIllustration.tsx`.
  - Added Web Speech API (`hi-IN` / `en-IN`) spoken fallback in `AdvisoryCard.tsx` when local `/v1/voice` returns `audioUrl: null`, alongside temperature/AQI clothing & mask chips.
  - Surfaced dew-point ground-fog thickening alerts (`T - Td <= 2.5 °C` in calm humid air) via `weatherInsights.ts` inside `EnvironmentDepthCard.tsx`.
  - Added gentle indoor/courtyard mobility plan (`IndoorAlternativeCard.tsx`) under `NO_FAVOURABLE_WINDOW`, 1-tap balcony gate fog check (`GroundTruthCheck.tsx`), anchored morning Demo Preview presets (`DemoPreviewBar.tsx` + `demoScenarios.ts` clearly labeled as simulated), and safe-return completion tracking with a 7-day walk badge in `WalkingZone.tsx`.
- **Verification**:
  - `npm run check` (`eslint .`, root + `@sahaara/web` `tsc`, `20/20` Node backend/core tests, `35/35` Vitest tests across `6` files including `weatherInsights.test.ts`, `esbuild` + `vite build`) exited with `0`.
  - Verified live in Chrome (`http://localhost:5173/` against `http://localhost:3001/v1`) at `390×844` across live Hindi (`आज`), anchored `सुबह 6:30 · घना कोहरा` demo (`सुबह 9:30 के बाद सैर करें`), English dense fog, and `My Walk`, with `0` app console errors and `0` failed API calls.

### Day 2+ — Uber Monochrome Redesign, Real Weather Photography, Delhi Colonies & Apnapan Voice (`feat/elder-first-ui`)
- **Uber-Inspired Monochrome UI & Decluttered Elder Home**:
  - Updated [styles/index.css](apps/web/src/styles/index.css) and [index.html](apps/web/index.html) to a crisp black-and-white (`#FFFFFF` / `#F3F3F3` / `#000000`) high-contrast surface while retaining semantic status pills.
  - Replaced heavy technical home cards with [WeatherPhotoHero.tsx](apps/web/src/components/WeatherPhotoHero.tsx) using real non-AI Wikimedia Commons photography (`apps/web/public/weather/{clear,fog,haze,night}.jpg`, attribution in `ATTRIBUTION.md`).
  - Rebuilt `AdvisoryCard.tsx` and added [WhereAndWhenCard.tsx](apps/web/src/components/WhereAndWhenCard.tsx) so opening `Today` immediately shows direct precautions (**wear jacket/sweater when cold**, **wear mask when polluted**, **choose clearer inner-colony park or wait when foggy**) alongside best walking time and 1-tap Delhi colony switching ([delhiColonies.ts](apps/web/src/data/delhiColonies.ts)).
  - Tucked detailed numerical meters, hourly timeline, 14-day baseline, demo mode, and sources cleanly inside the collapsed `"More weather details, hourly view & demo"` drawer in [App.tsx](apps/web/src/App.tsx).
- **Apnapan — Loved One’s Voice & ElevenLabs Integration**:
  - Added [apnapanVoice.ts](apps/web/src/utils/apnapanVoice.ts) and [ApnapanStudio.tsx](apps/web/src/components/ApnapanStudio.tsx) inside the `Family` tab so distant relatives can choose relationship + name, record up to 90s (`MediaRecorder`) or upload a 1–2 min audio clip, optionally connect **ElevenLabs Instant Voice Cloning** (`eleven_multilingual_v2`), and personalize daily spoken home precautions (`"Listen in <Name>’s voice"`).
- **Verification**:
  - `npm run check` (`eslint .`, root + `@sahaara/web` `tsc`, `20/20` Node backend/core tests, `37/37` Vitest tests across `7` files including `apnapanAndColonies.test.ts`, `esbuild` + `vite build`) exited with `0`.
  - Verified live in Chrome (`http://localhost:5173/` against `http://localhost:3001/v1`) at `390×844` across live Hindi (`आज`, `haze.jpg`, jacket + mask + Delhi colonies), `सुबह 6:30 · घना कोहरा` demo (`fog.jpg`, `सुबह 9:30 के बाद सैर करें`), and `परिवार` Apnapan flow (`अपनापन · वेद`), with `0` app console errors and `0` failed HTTP/image requests.

### Day 2+ — Settings Tab, Auto-Vanish Apnapan Onboarding & CORS-Free ElevenLabs Proxy (`feat/elder-first-ui`)
- **4-Tab Navigation & Dedicated `Settings` Tab**:
  - Added [BottomTabs.tsx](apps/web/src/components/BottomTabs.tsx) `Settings / सेटिंग्स` tab alongside `Today`, `My Walk`, and `Family`.
  - Split [ApnapanStudio.tsx](apps/web/src/components/ApnapanStudio.tsx) into `onboarding` (auto-vanishes into a concise `"अपनापन आवाज़ सक्रिय है"` status + `"सेटिंग्स में आवाज़ बदलें"` link after setup) and `settings` (always available inside `Settings` to re-record/upload/remove audio or manage ElevenLabs API cloning).
  - Consolidated `PreferencesPanel` and `DemoPreviewBar` cleanly inside the `Settings` tab in [App.tsx](apps/web/src/App.tsx).
- **CORS-Free ElevenLabs Voice Cloning & Transparent Feedback**:
  - Added `/elevenlabs-api` Vite dev proxy in [vite.config.ts](apps/web/vite.config.ts), documented `VITE_ELEVENLABS_API_KEY` in [apps/web/.env.example](apps/web/.env.example), added `getEffectiveElevenLabsKey` + clear ElevenLabs status errors in [apnapanVoice.ts](apps/web/src/utils/apnapanVoice.ts), and updated [AdvisoryCard.tsx](apps/web/src/components/AdvisoryCard.tsx) to clearly distinguish full ElevenLabs cloned synthesis from intro-clip + device-voice fallback.
- **Verification**:
  - `npm run check` (`eslint .`, root + `@sahaara/web` `tsc`, `20/20` Node tests, `37/37` Vitest tests across `7` files, `esbuild` + `vite build`) exited `0`.
  - Verified live in Chrome (`390×844` on `http://localhost:5173/`) across `आज`, auto-vanishing `परिवार` onboarding, `सेटिंग्स` audio management, `0` app console errors, and `0` password-form DOM warnings.

### Day 2+ — Server-Side ElevenLabs SDK Integration (`feat/elder-first-ui`)
- **Moved ElevenLabs Voice Cloning & TTS Strictly Server-Side**:
  - Installed official `@elevenlabs/elevenlabs-js` (`^2.85.0`), initialized `ELEVENLABS_API_KEY` via `@elevenlabs/cli` onboarding into gitignored `.env`, and updated `dev:api` in [package.json](package.json) to load `.env` (`node --env-file-if-exists=.env --import tsx apps/api/src/local.ts`).
  - Added [apps/api/src/elevenlabs.ts](apps/api/src/elevenlabs.ts) (`client.voices.ivc.create` and `client.textToSpeech.convert` with `eleven_multilingual_v2`) and wired authenticated routes `GET /v1/apnapan/status`, `POST /v1/apnapan/clone` (5 MiB multipart limit), and `POST /v1/apnapan/speak` in [apps/api/src/api.ts](apps/api/src/api.ts) and [apps/api/src/local.ts](apps/api/src/local.ts).
  - Removed all client-side ElevenLabs keys, `VITE_ELEVENLABS_API_KEY`, password key inputs, and Vite dev proxy from [apps/web/vite.config.ts](apps/web/vite.config.ts), [apps/web/.env.example](apps/web/.env.example), [apnapanVoice.ts](apps/web/src/utils/apnapanVoice.ts), [ApnapanStudio.tsx](apps/web/src/components/ApnapanStudio.tsx), and [AdvisoryCard.tsx](apps/web/src/components/AdvisoryCard.tsx); wired [apps/web/src/api/client.ts](apps/web/src/api/client.ts) to call the backend endpoints using the authenticated device bearer token.
- **Verification**:
  - `npm run check` passed: ESLint (`0` errors), root + `@sahaara/web` `tsc`, `21/21` Node tests (`tests/backend.test.ts` includes mocked `/v1/apnapan/*` auth/clone/speak coverage), `38/38` Vitest tests across `7` files (zero live ElevenLabs calls during tests), `dist/lambda.cjs`, and Vite production build (`apps/web/dist`).
  - Ran `npx -y @elevenlabs/cli@latest onboard test --env-path .env` (`status: 200`), fixed a React StrictMode `coalesceGet` abort race in [client.ts](apps/web/src/api/client.ts), added Free-tier ElevenLabs premade narrator fallback + personal recorded intro in [elevenlabs.ts](apps/api/src/elevenlabs.ts) / [ApnapanStudio.tsx](apps/web/src/components/ApnapanStudio.tsx), and fixed Pause/Resume re-fetching in [AdvisoryCard.tsx](apps/web/src/components/AdvisoryCard.tsx).

### Day 2+ — Live AWS Mumbai (`ap-south-1`) Deployment (`feat/elder-first-ui`)
- **AWS Lambda & SAM Wiring ([apps/api/src/lambda.ts](apps/api/src/lambda.ts), [infra/template.yaml](infra/template.yaml))**:
  - Wired `elevenLabsService()` into [apps/api/src/lambda.ts](apps/api/src/lambda.ts) with `/v1/apnapan/status`, `/v1/apnapan/clone` (multipart upload limit up to 5 MiB), and `/v1/apnapan/speak` HTTP API events plus a `NoEcho` `ElevenLabsApiKey` parameter in [infra/template.yaml](infra/template.yaml).
  - Ran `npm run check` after final code changes: ESLint (`0` errors), TypeScript (`tsc --noEmit` + `@sahaara/web`), `21/21` Node tests, `40/40` Vitest tests across `7` files, `dist/lambda.cjs` (`16.6mb`), and Vite production build all passed.
- **Deployed Stack (`ap-south-1`, project `vedjain_1`)**:
  - Installed `Amazon.AWSCLI` (`2.44.5`) and `Amazon.SAM-CLI` (`1.175.0`), validated [infra/template.yaml](infra/template.yaml) (`sam validate --lint --region ap-south-1`), created **AWS Amplify** app `sahaara-web` (`https://main.d21u6a5uaow4az.amplifyapp.com`), and deployed CloudFormation stack `sahaara-demo` (`ApiUrl`: `https://35tnfaw134.execute-api.ap-south-1.amazonaws.com/v1`, `VoiceBucket`: `sahaara-demo-audiobucket-zvrzqum2ahgl`, DynamoDB, EventBridge hourly refresh, CloudWatch Logs, Amazon Polly `Kajal` neural Hindi voice, and `NoEcho` `ElevenLabsApiKey`).
- **Live Verification**:
  - Invoked `RefreshFunction` Lambda (`StatusCode: 200`), verified `GET /v1/environment` (`200`, 72 forecast hours), `GET /v1/voice/consider_later?lang=hi` (`200`, S3 presigned `41,660`-byte Hindi Polly MP3 returning `200`/`206`), and `GET /v1/apnapan/status` (`200`, `configured: true`).
  - Verified live hosted `https://main.d21u6a5uaow4az.amplifyapp.com` in Chrome (`390×844`): New Delhi load, Polly S3 Hindi audio playback (`206`, `41,660` B), **Family** Apnapan setup + auto-vanish, and **Today** ElevenLabs `POST /v1/apnapan/speak` (`200 OK`, `294,704`-byte MP3 playback + Pause/Resume without duplicate API calls), with `0` console errors and `0` failed requests.

### Day 2+ — True Custom Voice Cloning (`Chatterbox-Multilingual` on CUDA) & Live AWS Redeploy (`feat/elder-first-ui`)
- **Custom Voice Cloning Architecture (`apps/voice-cloner/`, `apps/api/src/chatterbox.ts`, `apps/api/src/lambda.ts`, `infra/template.yaml`)**:
  - Replaced free-tier narrator-only ElevenLabs behavior (`canClone: false`) with [apps/voice-cloner/server.py](apps/voice-cloner/server.py) running `ChatterboxMultilingualTTS` locally on CUDA (`NVIDIA GeForce RTX 4050 Laptop GPU`) with startup warmup, `POST /prepare` reference speaker conditioning, and `POST /speak` Hindi/English synthesis.
  - Added [apps/api/src/chatterbox.ts](apps/api/src/chatterbox.ts) (`chunkTtsText`, `concatWavBuffers`, `CUSTOM_VOICE_URL` integration, and shared reference + synthesized audio caching) wired into both [local.ts](apps/api/src/local.ts) (`http://127.0.0.1:8008`) and [lambda.ts](apps/api/src/lambda.ts) (persisting `voice/apnapan/*` objects in S3 `AudioBucket`), with `CustomVoiceUrl`, `MemorySize: 512`, and `Timeout: 29` added in [infra/template.yaml](infra/template.yaml).
  - Updated [apnapanVoice.ts](apps/web/src/utils/apnapanVoice.ts), [client.ts](apps/web/src/api/client.ts), [ApnapanStudio.tsx](apps/web/src/components/ApnapanStudio.tsx), and [AdvisoryCard.tsx](apps/web/src/components/AdvisoryCard.tsx) to resample browser mic/uploaded audio into compact <= 18s 16 kHz mono PCM WAV before cloning, hold onboarding open until `!cloning`, add Settings `"Test cloned voice"`, and reuse cached WAV audio on Pause/Replay without re-requesting `/apnapan/speak`.
- **Verification & Live AWS Redeploy (`ap-south-1`, `vedjain_1`)**:
  - `npm run check` passed: ESLint (`0` errors), root + `@sahaara/web` TypeScript checks, `22/22` Node tests (`tests/*.test.ts` including Chatterbox chunking/WAV concat tests), `40/40` Vitest tests across `7` files, `dist/lambda.cjs` (`16.6mb`), and Vite production build (`apps/web/dist`).
  - Verified local integration (`http://localhost:3001/v1` + RTX 4050 `dev:voice` `loaded: true`): `GET /v1/apnapan/status` (`200`, `canClone: true`, `tier: "custom"`), `POST /v1/apnapan/clone` (`201`), cold Hindi synthesis (`200`, `audio/wav`, `269,804` B in `4.74s`), and cached replay (`6ms`).
  - Exposed local GPU cloner over Cloudflare quick tunnel (`cloudflared`), redeployed SAM stack `sahaara-demo` (`https://35tnfaw134.execute-api.ap-south-1.amazonaws.com/v1`) and Amplify `sahaara-web` (`https://main.d21u6a5uaow4az.amplifyapp.com/`, Job 4 `SUCCEED`).
  - Verified live AWS end-to-end: `POST /v1/apnapan/clone` (`201`, `927ms`), `POST /v1/apnapan/speak` cold WAV (`200`, `290,924` B in `6.19s` via Lambda -> tunnel -> CUDA) and S3-cached repeat (`1.06s` without hitting GPU), `GET /v1/voice/consider_later?lang=hi` (`200` Polly + S3), and Chrome (`390×844`) across English & Hindi (`0` console errors, `0` 4xx/5xx responses). Notes: `cloudflared` quick-tunnel URLs are ephemeral per workstation session while `dev:voice` runs.
