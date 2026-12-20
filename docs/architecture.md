# Sahaara architecture

```mermaid
flowchart LR
    W["Adult web app"] -->|"forecast and voice requests"| A["API routes"]
    F["Family web app"] -->|"approved session summaries"| A
    W -->|"explicit shared live walk only"| A
    W --> G["Shared geofence reducer"]
    A --> G
    A --> O["Open-Meteo forecasts"]
    A --> D["Local memory or DynamoDB"]
    A --> T["Telegram adapter"]
    A --> P["Polly and private S3 in hosted mode"]
```

## Request and data boundaries

- The browser asks for GPS after an explicit live start, uses the common geofence reducer, and stops or marks the walk paused when tracking becomes unavailable. The browser keeps private location on-device. A shared walk sends current fixes over HTTPS only after adult approval and a separate per-walk choice. No GPS trail is stored.
- The server checks the device role, link, consent, expiry, and walk ownership. A family device receives status, times, and approved alerts. The shared reducer stores derived values and counters. An exact zone uses a separate expiring item.
- The forecast service rounds its location cell, joins Open-Meteo weather with regional US AQI by UTC hour, and evaluates rule v1. Weather and air-quality freshness are tracked independently. Visibility is a model estimate and can miss local fog. The comparison and replay never initiate notifications.
- The local HTTP server uses memory and can poll a dedicated Telegram test bot. The prepared Lambda adapter uses DynamoDB conditional transactions across workers and consumes Telegram Start updates through an authenticated webhook. Notification claims are committed before contacting Telegram. An ambiguous result stays unconfirmed.
- Hosted dashboard speech uses Polly and a short-lived signed URL for a private S3 audio object. The local dashboard shows the text fallback. Live walk reminders can use an installed on-device voice. Browser availability and phone audio still need device-specific checks.

## Local submission and historical AWS evidence

The demo runs the React UI and the Node HTTP adapter with in-memory state. It needs internet access for Open-Meteo and optional Telegram. The archive and walking simulation can be demonstrated when a forecast provider is unavailable. Local DynamoDB is an optional adapter test.

The December 17 Sydney deployment used SAM and CloudFormation, with API Gateway and Lambda verified through HTTPS, DynamoDB verified through forecast-cache reuse, and Hindi Polly plus private S3 verified through a signed MP3 download. The EventBridge rule was enabled and the refresh Lambda processed a test invocation with a scheduled-event payload. CloudWatch log groups were provisioned. This evidence applies to the earlier release. The latest DynamoDB family adapter is verified locally, and the hackathon demo uses the local HTTP adapter. [Progress and historical evidence](../PROGRESS.md#sydney-deployment--december-17)
