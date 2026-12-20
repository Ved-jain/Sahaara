# Sahaara (सहारा) — Complete Feature Summary & Video Demo Guide

> Copy and send this document directly to Codex / your video editor to script, record, and narrate the hackathon demo video.

---

## 1. One-Line Pitch
**Sahaara** is a bilingual (Hindi & English) winter morning walking companion for older adults that translates live fog visibility, temperature, and air quality into plain voice guidance spoken in a **loved one’s cloned voice (*Apnapan*)** — while watching park boundaries, vehicular road exposure, and stationary bench rests with consent-first family updates.

---

## 2. Live URLs & Stack
- **Live Web App (AWS Amplify):** `https://main.d21u6a5uaow4az.amplifyapp.com/`
- **Backend API (AWS API Gateway + Lambda, `ap-south-1`):** `https://35tnfaw134.execute-api.ap-south-1.amazonaws.com/v1`
- **AWS Architecture:**
  - **AWS Amplify:** Hosts the React 19 + TypeScript + Tailwind v4 desktop & mobile web app
  - **Amazon API Gateway (HTTP API) + AWS Lambda (`nodejs24.x`):** Forecast, preferences, Apnapan voice endpoints, DynamoDB pairing, and walk tracking
  - **Amazon DynamoDB (`StateTable`):** Ephemeral device tokens, user preferences, transactional family pairing & walk sessions, and Apnapan share grants
  - **Amazon S3 (`AudioBucket`):** Cached Amazon Polly neural `.mp3` clips and permanent cloned Apnapan `.wav` Voice Packs (served via 5-minute presigned URLs)
  - **Amazon Polly (`Kajal` / `Aditi`):** High-clarity Hindi & English neural fallback voice
  - **Amazon EventBridge (`RefreshFunction`):** Hourly scheduled Open-Meteo weather/air refresh
  - **Custom GPU Voice Engine (`Chatterbox-Multilingual`):** Zero-shot Hindi & English voice cloning connected securely over HTTPS

---

## 3. Core Features Implemented

### A. Today Tab — Elder-First Morning Decision
1. **Real-Time Weather & Air Quality (`Open-Meteo`):**
   - Pulls live 15-minute current readings + 72-hour forecast (`temperatureC`, `visibilityM`, `windKmh`, `usAqi`, `pm25UgM3`) and 14-day local US AQI baseline comparisons.
   - Displays dynamic weather photography (`clear`, `fog`, `haze`, `night`) matching live conditions.
2. **4 Clear Advisory States (`ruleVersion: v1`):**
   - **Walk now (`favourable`)**, **Be careful (`caution`)**, **Wait for later (`consider_later`)**, and **Check outside (`uncertain`)** — never over-promising safety.
3. **Actionable Winter Precautions:**
   - Automatically surfaces direct plain-language reminders: **wear a warm jacket** when cold, **wear a mask** when air is heavily polluted, and **avoid main roads / pick sheltered inner parks** during dense fog.
4. **Best Time & Delhi Colony Suggestions:**
   - Computes the best daylight walking window in the user’s timezone (or recommends a gentle 15-minute indoor courtyard walk when no clear window exists) plus nearby sheltered Delhi colonies (`Lodhi Colony`, `Chanakyapuri / Nehru Park`, `Vasant Vihar / Ridge`).
5. **Bilingual Hindi / English Toggle:**
   - Switches all copy, `Noto Sans Devanagari` typography, time-of-day labels (`सुबह / दोपहर / शाम`), and spoken audio between Hindi and English.

### B. Apnapan (अपनापन) — Cloned Loved-One Voice & Permanent 9-Clip Voice Pack
1. **10-Second One-Time Voice Cloning:**
   - A son, daughter, or grandchild records up to 90s (or uploads an audio clip) once in **Family** or **Settings**. The onboarding card auto-collapses once ready.
   - Every daily advisory, precaution, and walk alert on **Today** and **My Walk** is spoken in **that loved one’s cloned voice**.
2. **Cross-Device 6-Character Share Code:**
   - Generates a share code (e.g. `7196DD`) saved in DynamoDB so family can set up the voice on their phone and connect it onto a grandparent’s device in one click.
3. **Permanent 9-Clip Voice Pack (Offline-Resilient):**
   - Pre-generates and caches 9 reusable weather & safety clips in **S3 + browser IndexedDB**, so alerts still play in the cloned voice even if the live GPU cloner goes offline.

### C. My Walk Tab — Geofence, Road Safety & "Still on a Bench?"
1. **One-Tap Walking Park Setup:**
   - Saves current GPS location as the walking park with `100 m`, `150 m`, or `300 m` radius presets.
2. **Park Boundary Geofence:**
   - Foreground-only GPS watch (no silent background tracking) filters jitter and speaks a Hindi/English reminder if the walker steps outside their chosen park zone.
3. **Road-in-Fog & Prolonged Road-Walk Alerts (`OpenStreetMap` Overpass + `roadRisk.ts`):**
   - Detects proximity (`<= 18 m`) to vehicular roads. Tolerates brief road crossings, then raises an audio + visual warning after sustained road walking (`>= 45s`) in fog **or** along busy main roads in clear air, pointing to the nearest safe park.
4. **"Still on a Bench?" Stationary Rest Check (`benchCheck.ts`):**
   - If GPS stays within a ~25 m bubble for **8 minutes**, speaks a calm check-in asking *"Still on a bench?"* with a large **"I’m okay, just resting"** button (pausing prompts for 10 minutes and auto-resuming when walking starts). If unanswered after **2 minutes**, calmly updates family sharing status.
5. **Historical Delhi Airport Replay (`GET /v1/replay/2025-12-24`):**
   - Replays 48 real Dec 24 Delhi (`VIDP`) fog observations alongside walking tools.

### D. Family Tab — Consent-First Sharing & Telegram Alerts
- Separate adult and family device tokens; **nothing is shared without explicit adult approval** (status sharing and departure alerts are separate opt-in checkboxes).
- Supports one-tap revocation, completion cleanup, and optional Telegram bot alerts on sustained park departures.

---

## 4. Suggested 2-Minute Demo Video Script (For Codex / Screen Recording)

1. **0:00 – 0:20 · Hook & Today Screen:**
   - Show `https://main.d21u6a5uaow4az.amplifyapp.com/` at desktop `1440×900`.
   - Highlight the clean high-contrast layout: real weather photo, `19.9 °C`, `US AQI`, **"Wait for later"**, mask precaution, and nearby Delhi parks on the right.
   - Toggle **हिंदी / English** to show crisp Devanagari readability.
2. **0:20 – 0:55 · Apnapan Cloned Voice:**
   - Click **"Connect Apnapan voice →"** (or open **Family** tab).
   - Either record a 10s sample / upload audio OR enter share code `7196DD` -> **"Connect family voice"**.
   - Return to **Today** -> click **"Listen in Ved’s voice"** -> play real cloned voice guidance aloud!
3. **0:55 – 1:35 · My Walk: Road Safety & "Still on a Bench?":**
   - Open **My Walk** -> expand **Manual coordinates & practice walk** -> click **"Start simulated walk"**.
   - Show the live **`Road watch`** and **`Bench rest check`** monitors.
   - Click the compact demo pill **`Test road walk alert`** -> show red road alert + **Hear road safety alert**.
   - Click **`Test "Still on bench?"`** -> show amber prompt -> click **`Simulate no reply (2m)`** -> tap **`I’m okay, just resting`** to confirm green rest state.
4. **1:35 – 2:00 · Family Consent & Settings Demo Presets:**
   - Open **Family** -> click **Manage sharing** -> **Create pairing code** (stored in DynamoDB).
   - Open **Settings** -> click **`6:30 AM · Dense fog`** under **Demo morning view** to demonstrate how Today adapts to severe 6:30 AM winter fog (`fog.jpg` + jacket + park warning) -> wrap up with the pitch!
