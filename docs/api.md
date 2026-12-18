# Day-one API contract

Local base URL is `http://localhost:3001/v1`. The Sydney demo base URL is `https://9oxnjqwdt3.execute-api.ap-southeast-2.amazonaws.com/v1`. Both URLs already end in `/v1`. The Sydney demo allows browser requests from `http://localhost:5173` during frontend development. Request and response bodies are JSON. Success is `{data, requestId}`. Errors are `{error:{code,message}, requestId}`. Onboard on 401. Retry 429 with backoff. Gateway-generated responses, including throttling, may have a different envelope.

| Request | Input | Success data |
| --- | --- | --- |
| POST /devices | JSON `{"role":"adult"}` | `{principalId,token,expiresAt}` |
| GET /me | Bearer token | `{principalId,role,scopes}` |
| GET /preferences | Bearer token | Preferences below |
| PUT /preferences | Bearer token, partial preference fields plus required `expectedVersion` | Updated preferences. On 409 reload before saving again. |
| GET /environment | Bearer token, optional paired `lat` and `lon` query fields | `{snapshot,current,advisory,window,voiceTemplateId}` |
| GET /voice/:templateId | Bearer token, optional `lang=hi\|en` (Hindi default) | `{status,text,audioUrl,expiresAt}` |

Preferences default to `{version:0,language:"hi",location:null,timeZone:"Asia/Kolkata",start:"06:00",end:"12:00",durationMinutes:30,comfort:null}`. Writes accept `location:null` or `{lat,lon}` (rounded to 0.1 degree), and `comfort:null` or `{minC,maxC}`. Set location or pass coordinates before requesting environment. The dashboard can keep its own friendly location name. Tokens expire after 24 hours. Hold the token in sessionStorage and send `Authorization: Bearer <token>`.

Environment and reason types live in `packages/core/src/index.ts`. `current` is the current UTC hourly reading or null. `advisory.validAt` is the forecast hour, while `weatherFetchedAt` and `airFetchedAt` in the snapshot are retrieval timestamps. Treat missing values as unavailable and preserve valid zeroes. Display the two source times independently. A timestamp over 90 minutes old means stale. An environment response may contain only one source. A 503 means neither source was usable and no cached snapshot could be recovered. Data mode is `live` forecast.

The window is either `{status:"FOUND",start,end,runStart,runEnd,evaluatedAt,mode,ruleVersion,reasons}` or `{status:"NO_FAVOURABLE_WINDOW",evaluatedAt,mode,ruleVersion,reasons}`. Convert UTC times using the preference timezone. Forecast hourly sampling cannot establish conditions throughout the walk.

Pass the returned `voiceTemplateId` to the voice route and use the selected language. `status` is `available` or `unavailable`. Always render `text` and show playback only when `audioUrl` is present. Signed audio expires after five minutes. Local mode always returns text. Voice IDs are the four advisory statuses plus `zone_exit` and `zone_uncertain`.

## Day-two walking sessions

Walking-zone setup, foreground GPS, and simulated walking run on the device. These flows require no API calls and send no GPS fixes, zone coordinates, or simulation events to the backend. The zone is separate from the coarse forecast location. Walk reminders use on-device speech when a matching local voice is available.
