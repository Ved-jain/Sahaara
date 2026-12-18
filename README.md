# Sahaara backend

Sahaara is a winter walking companion for older adults. The day-one backend provides real weather and regional US AQI forecasts, an explainable advisory, an optional walking window, and Hindi voice with a text fallback. The forecast is an environmental planning aid. It gives no medical or emergency guidance.

## Team project

Sahaara is a team project for AWS Winter Hacks. Saket leads the backend and AWS infrastructure. Ved leads the frontend, localization, and voice playback. The two tracks share the [API contract](docs/api.md) so each can develop independently. Keep work on feature branches and merge through pull requests to `main`. See [Ved’s integration handoff](PROGRESS.md#ved) for local setup and [Saket’s deployment notes](PROGRESS.md#saket) for AWS status.

## Local development

Requires Node 24 and npm. The local API uses an in-memory store and real Open-Meteo requests. Restarting clears local device sessions and preferences. A local voice request returns the exact fallback text.

```bash
npm ci
npm run check
npm run dev:api
```

The frontend contract is in [docs/api.md](docs/api.md). The development origin defaults to `http://localhost:5173`. Set `FRONTEND_ORIGIN` and `PORT` when using a different dev origin or API port. The local backend supports adult and family devices and uses in-memory pairing and shared walking sessions.

Run `npm run dev:web` in a second terminal and open `http://localhost:5173`. In **Walking zone**, save coordinates and a radius or use **Start simulated walk** to step through a scripted route. A live walk requires browser location permission and HTTPS or localhost. The simulator requires no GPS permission. Private zone settings stay in browser storage. During a shared walk, the local server also holds the zone and evaluates incoming fixes in memory. Departure reminders use an available on-device voice in the selected language with visible text and a manual voice test. Dashboard Polly playback still requires the hosted API.

## Try local family sharing and replay

1. Open **Family sharing → Manage sharing** on the adult device and create a code.
2. Open **Family dashboard** in a separate browser profile or private window. Enter that code. On the adult device, approve status sharing and separately choose whether to share departure alerts.
3. Under **Walking zone**, select the approved link and start a live walk. End the walk or choose **Stop sharing** when done. Either participant can revoke the link. Simulated walks and historical replay never send family alerts.
4. Open **Historical weather replay** to step through real Delhi airport observations from December 24, 2025 UTC. This archive has temperature and approximate visibility, with AQI unavailable.

For the optional local Telegram adapter, set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` in the API process environment, then start `npm run dev:api`. The username excludes the leading `@`. In the family dashboard, choose **Link Telegram**, open the link, and tap **Start** in the private chat. Refresh to see the binding. Use a dedicated test bot without a webhook or another polling client, and test only with a consenting recipient. Keep the bot token out of frontend variables and version control. Both identities and family state reset when the local API restarts.

## Previous hosted demo API

Base URL: `https://9oxnjqwdt3.execute-api.ap-southeast-2.amazonaws.com/v1`

AWS deployment is paused during project verification. The previous Sydney demo allowed browser requests from `http://localhost:5173`. Use the local API while verification is pending. When the frontend is hosted, pass its exact HTTPS origin to the stack as `FrontendOrigin`. See [the API contract](docs/api.md) for onboarding and request examples.

## How it fits together

- **API Gateway HTTP API** provides public HTTPS, browser CORS and aggregate route throttling. It forwards API v2 requests to Lambda. The forecast route uses a deliberately low sustained rate plus a burst allowance for this small demo.
- **Lambda** runs the TypeScript API bundle on demand. Pure advisory and window rules live in `packages/core` so they run without cloud credentials. Known adverse conditions take precedence over unknown data, and unknown data precludes favourable results.
- **DynamoDB** stores token hashes, minimal preferences and coarse forecast cells. Expiry is enforced in code because DynamoDB TTL deletion is asynchronous. Conditional writes prevent stale preference updates and protect cached data during concurrent refreshes. Weather and air quality have independent timestamps and refresh state. The app rounds locations to 0.1 degree before storage or provider use. No walk traces are collected in this slice.
- **EventBridge** runs an hourly refresh Lambda using the same parser and cache as the API. The scheduled list is capped at ten configured cells. Other valid cells can be requested on demand under the gateway throttle.
- **Polly and S3** synthesize a fixed set of voice templates and cache them as private MP3s. Kajal neural is preferred for Hindi, with Aditi standard available. Clients get signed URLs valid for five minutes. Polly needs a wildcard resource for the synthesis action because that action lacks resource-level scope. Audio objects expire after seven days.
- **SAM** declares the API, functions, schedule, data stores and permissions in one CloudFormation stack. CloudWatch log groups retain operational logs for seven days.

The optimizer searches the next 24 hours for a full future UTC hour boundary and at least two contiguous favourable hours. It checks local clock preferences and conservatively requires full daylight hours. It can skip near-sunrise or near-sunset opportunities. Rule version `v1` treats visibility below 500 m or regional US AQI above 100 as adverse, and requires visibility at least 1,000 m and AQI at most 50 for favourable conditions. These are prototype criteria. The US AQI index differs from India's CPCB index. [AirNow AQI categories](https://www.airnow.gov/aqi/aqi-basics/)

Weather and air-quality numbers are forecasts, with separate timestamps for the forecast hour and retrieval. Regional air quality uses CAMS model data and cannot resolve street-level exposure. The 0.1-degree cache grid is a request deduplication choice. [Open-Meteo Weather API](https://open-meteo.com/en/docs) · [Open-Meteo Air Quality API and CAMS attribution](https://open-meteo.com/en/docs/air-quality-api) · [Open-Meteo usage limits](https://open-meteo.com/en/pricing)

## AWS verification and deployment

Install AWS CLI and SAM CLI. Authenticate using your local AWS profile and check the account before deploying. Sahaara's selected AWS project Region is Sydney (`ap-southeast-2`). Confirm the project and budget before deployment. AWS lists Kajal Hindi and neural Polly in Sydney. [Lambda runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html) · [Polly neural voices](https://docs.aws.amazon.com/polly/latest/dg/neural-voices.html)

```bash
export SAHAARA_AWS_PROFILE=sahaara
export SAHAARA_FRONTEND_ORIGIN=https://your-frontend.example
aws sts get-caller-identity --profile "$SAHAARA_AWS_PROFILE"
aws polly describe-voices --profile "$SAHAARA_AWS_PROFILE" --region ap-southeast-2 --language-code hi-IN --engine neural --query 'Voices[].Id'
npm run build
sam validate --lint --template-file infra/template.yaml --region ap-southeast-2
```

Before deploying, price a four-day demo scenario in Sydney and approve a spending budget. For an initial estimate use 10,000 HTTP requests, 10,100 Lambda invocations including the hourly job, a few DynamoDB operations per request, and at most a few thousand synthesized characters for a warm fixed-template cache. Add S3 requests and transfer, CloudWatch and stack artifacts. The suggested budget alert is USD 5 and does not cap charges. Check active pricing and account credits before creating resources. [API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/) · [Lambda pricing](https://aws.amazon.com/lambda/pricing/) · [DynamoDB pricing](https://aws.amazon.com/dynamodb/pricing/) · [Polly pricing](https://aws.amazon.com/polly/pricing/)

```bash
sam deploy --template-file infra/template.yaml --stack-name sahaara-demo \
  --resolve-s3 --capabilities CAPABILITY_IAM --region ap-southeast-2 \
  --profile "$SAHAARA_AWS_PROFILE" --confirm-changeset \
  --parameter-overrides "FrontendOrigin=$SAHAARA_FRONTEND_ORIGIN"
```

Use the stack's `ApiUrl` output as the frontend base URL. Verify both forecast timestamps, play Hindi audio on a phone and have a fluent speaker review the wording. A successful voice request should have `status: available`, a playable signed URL and Hindi text. Use `HindiVoice=Aditi` for an explicit standard-voice deployment if needed.

For teardown, read `VoiceBucket` from the stack outputs. If it contains only Sahaara demo audio, empty that named bucket and delete the stack. SAM's managed deployment bucket is separate and may be shared with other stacks.

```bash
aws s3 rm "s3://$SAHAARA_VOICE_BUCKET/voice/" --recursive --profile "$SAHAARA_AWS_PROFILE" --region ap-southeast-2
sam delete --stack-name sahaara-demo --profile "$SAHAARA_AWS_PROFILE" --region ap-southeast-2
```
