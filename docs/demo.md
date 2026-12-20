# Reproducible Sahaara demo

## Setup

From the repo root, run `npm ci`, then start `npm run dev:api` and `npm run dev:web` in separate terminals. Open `http://localhost:5173`. No AWS credentials are required. Choose Delhi and let the live forecast and baseline load before presenting. Open a second profile and request a family pairing before the demo. Local server state resets on restart. For a phone, use the [local HTTPS setup](phone-test.md).

## 2 minute 45 second walkthrough

| Time | Show | What to say |
| --- | --- | --- |
| 0:00–0:35 | Show Delhi's advisory, readings and language switch | “When fog and pollution change overnight, deciding when to walk can be difficult. Sahaara explains what the regional forecast sees, in Hindi or English. It can miss local fog.” |
| 0:35–1:00 | Show the walking window and 14-day AQI comparison | “A favourable window needs absolute thresholds to qualify. The comparison shows what is typical for this area. A relatively better hour can still have poor air quality.” |
| 1:00–1:45 | Start a simulated walk, advance to the sustained exit, then the return | “A shaky fix at the boundary is common. The app waits for sustained evidence before one reminder. The live walk uses the same rules.” |
| 1:45–2:15 | Approve status in the adult view, show the paired family profile and revoke | “Pairing requires adult approval. The adult chooses sharing for each live walk. Family sees status and permitted alerts, and either participant can revoke access.” |
| 2:15–2:45 | Open the archive and step to the next observation | “These are real Delhi airport reports. AQI is unavailable in this archive. Our comparison found missed low visibility, so Sahaara keeps that uncertainty visible.” |

If forecast providers are unavailable, show the error state, then continue with the labelled simulation and dated archive. The demo uses local advisory text. The [Telegram guide](telegram.md) and [phone GPS guide](phone-test.md) cover separate tests that require a consenting chat or physical phone.
