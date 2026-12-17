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

## Ved

Frontend and integration.

- Start with [the API contract](docs/api.md). From the repository root, run `npm ci` and `npm run dev:api`. The local base URL is `http://localhost:3001/v1`. The backend permits the default frontend origin `http://localhost:5173` and can be started with `FRONTEND_ORIGIN` set to a different origin.
- Create an adult device via `POST /devices`, then send its bearer token with preference, forecast, and voice requests. The local API uses real Open-Meteo data and returns the Hindi text fallback for voice. For live AWS audio and integration, set the API base to `https://9oxnjqwdt3.execute-api.ap-southeast-2.amazonaws.com/v1` while serving the frontend from `http://localhost:5173`.
- Develop frontend changes on a branch from `main`. If the UI needs a contract change, record it here and coordinate with Saket before changing shared types or backend routes.

Log frontend progress here as work is completed.
