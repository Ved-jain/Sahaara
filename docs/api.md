# Sahaara API contract

Local base URL is `http://localhost:3001/v1`. The previous Sydney demo base URL was `https://9oxnjqwdt3.execute-api.ap-southeast-2.amazonaws.com/v1`. Both URLs already end in `/v1`. AWS deployment is paused while project verification is pending. The previous Sydney demo allowed browser requests from `http://localhost:5173` during frontend development. Request and response bodies are JSON. Success is `{data, requestId}`. Errors are `{error:{code,message}, requestId}`. Onboard on 401. Retry 429 with backoff. Gateway-generated responses, including throttling, may have a different envelope.

| Request | Input | Success data |
| --- | --- | --- |
| POST /devices | JSON `{"role":"adult"}` or `{"role":"family"}` (family is local only) | `{principalId,token,expiresAt}` |
| GET /me | Bearer token | `{principalId,role,scopes}` |
| GET /preferences | Bearer token | Preferences below |
| PUT /preferences | Bearer token, partial preference fields plus required `expectedVersion` | Updated preferences. On 409 reload before saving again. |
| GET /environment | Bearer token, optional paired `lat` and `lon` query fields | `{snapshot,current,advisory,window,relativeForecast,voiceTemplateId}` |
| GET /voice/:templateId | Bearer token, optional `lang=hi\|en` (Hindi default) | `{status,text,audioUrl,expiresAt}` |

Preferences default to `{version:0,language:"hi",location:null,timeZone:"Asia/Kolkata",start:"06:00",end:"12:00",durationMinutes:30,comfort:null}`. Writes accept `location:null` or `{lat,lon}` (rounded to 0.1 degree), and `comfort:null` or `{minC,maxC}`. Set location or pass coordinates before requesting environment. The dashboard can keep its own friendly location name. Tokens expire after 24 hours. Hold the token in sessionStorage and send `Authorization: Bearer <token>`.

Environment and reason types live in `packages/core/src/index.ts`. `current` is the current UTC hourly reading or null. `advisory.validAt` is the forecast hour, while `weatherFetchedAt` and `airFetchedAt` in the snapshot are retrieval timestamps. Treat missing values as unavailable and preserve valid zeroes. Display the two source times independently. A timestamp over 90 minutes old means stale. An environment response may contain only one source. A 503 means neither source was usable and no cached snapshot could be recovered. Data mode is `live` forecast.

The window is either `{status:"FOUND",start,end,runStart,runEnd,evaluatedAt,mode,ruleVersion,reasons}` or `{status:"NO_FAVOURABLE_WINDOW",evaluatedAt,mode,ruleVersion,reasons}`. Convert UTC times using the preference timezone. Forecast hourly sampling cannot establish conditions throughout the walk.

Pass the returned `voiceTemplateId` to the voice route and use the selected language. `status` is `available` or `unavailable`. Always render `text` and show playback only when `audioUrl` is present. Signed audio expires after five minutes. Local mode always returns text. Voice IDs are the four advisory statuses plus `zone_exit` and `zone_uncertain`.

## Walking and family sharing

Private and simulated walks keep fixes on the device. A live walk can explicitly share with one approved link. The server holds its zone in memory, applies the common geofence reducer, and keeps counters and the most recent derived fix without retaining a GPS trail. Family devices receive only a walking state, update and end times, and permissioned alert status. A valid fix can move the walk back into an active state after a pause. Updates are stale after 30 seconds, and a walk expires at two hours or device or link expiry, whichever comes first. Completed summaries remain visible for 30 minutes unless the link is revoked sooner.

| Request | Authorization and payload |
| --- | --- |
| POST /pairing/codes | Adult. Returns `{code,expiresAt}`. The code expires after 10 minutes, is single-use, and a new code replaces the previous one. |
| POST /pairing/claim | Family. `{code}` requests a pending link. No walk data is visible before adult approval. |
| GET /pairing/requests | Either role. Returns links for the calling device only. |
| POST /pairing/:id/approve | Linked adult. Requires `{shareStatus:true,shareAlerts:boolean}`. Alerts are a separate opt-in. |
| POST /pairing/:id/revoke | Either participant. Revokes access and immediately ends sharing through the link. |
| POST /walks | Adult. `{mode:"live",linkId,zone:{lat,lon,radiusM}}` starts a shared walk and returns `{id,startedAt}`. |
| POST /walks/:id/samples | Adult owner. `{lat,lon,accuracyM,at,sequence}`. Send current fixes about every 5–10 seconds. Never buffer GPS for retries. |
| POST /walks/:id/pause or /end | Adult owner. Pause clears certainty and departure dwell. End clears the zone and rejects further tracking updates. |
| GET /walks/:id/status | Owner or approved family device. |
| GET /family/status | Family. Returns permitted active, paused, uncertain, and recent completed walk summaries. |

The default local adapters keep state in memory, so a process restart clears it. The prepared Lambda adapter uses the existing DynamoDB table with a stable `FAMILY_STATE_SECRET` when enabled. Pairing claims, consent checks, state transitions, and alert claims use conditional transactions against bounded device indexes. Each link exposes its latest walk summary. On completion or revocation the exact zone is deleted in the same transaction. Automatic expiry enforces access at read time, independently of asynchronous TTL cleanup. The family browser token uses a separate session storage key from the adult token.

## Telegram

Family devices can request a single-use Start link with `POST /telegram/link`, inspect binding with `GET /telegram/status`, and disconnect with `POST /telegram/unlink`. The local server polls the configured bot for private-chat Start commands. The prepared Lambda adapter accepts private-chat Start updates at `POST /telegram/webhook` after validating Telegram’s secret header. Credentials are server-side. A confirmed outside episode must remain outside for 30 additional seconds with fresh fixes before it can create an alert. Delivery is attempted once when adult alert consent is active and the family chat is linked. The dashboard distinguishes in-app only, pending, sent, failed, and uncertain delivery. A timeout is never automatically resent.

## Relative forecast and historical replay

`relativeForecast` is either null or `{validAt,usAqi,visibilityM,advisory}`. It is a separate, single daylight forecast hour from the next 24 hours, offered only when no favourable window exists and both sources are fresh. The candidate improves one of AQI or visibility without worsening the other and has visibility of at least 1,000 m. Its absolute advisory uses rule v1. The current advisory, favourable-window decision, and voice template are independent of this comparison.

`GET /replay/2025-12-24` is adult-only and available when the family API is enabled or in Lambda replay mode. It serves 48 actual Delhi airport (`VIDP`) observations on December 24, 2025 UTC from the [Iowa Environmental Mesonet archive](https://mesonet.agron.iastate.edu/request/download.phtml?network=IN__ASOS), with the exact request URL in the response. IEM visibility in miles is converted to approximate metres. The display uses IST, leaves AQI unavailable, and has no live advisory or alert integration.
