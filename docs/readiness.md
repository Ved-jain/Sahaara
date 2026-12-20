# Deployment readiness review

## State and permissions

The default local API still uses memory. Lambda family sharing is opt-in with a stable server-side secret. The DynamoDB adapter uses the existing `pk` table, namespaces family records under `FAMILY#`, uses bounded per-device indexes, and validates all read revisions before applying mutations. A code consumption, consent change, walk update, or notification claim is atomic across Lambda instances. The adapter also validates the read snapshot before returning family status. Conditional conflicts are retried within a bounded window.

The app checks adult and family roles independently of browser CORS. Family access uses an active link and returns status and timestamps only. Pairing and bot Start tokens are time-limited, single-use, and stored as keyed digests. Attempts are throttled by the relevant device and, for claims and onboarding, the request source. The webhook verifies its dedicated secret before reading the update. Keys and route access are validated on the server. [DynamoDB transaction authorization](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis-iam.html)

Exact zones have their own expiring items and are explicitly removed on end or revoke. An automatic expiry makes an item inaccessible to the application immediately. DynamoDB’s background deletion can lag, so expired physical records may still exist until TTL cleanup. Raw fixes are used once by the geofence reducer, and the retained state contains only derived values, counters, and times. Family responses and Telegram messages exclude coordinates and preferences. [DynamoDB TTL](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html)

## Failure handling and accessibility

The sender commits its alert claim before calling Telegram and rechecks current consent, freshness, and chat ownership immediately before delivery. Telegram calls occur outside the transaction. A crash after the claim or a network ambiguity can leave delivery unconfirmed. The service never blindly resends or claims provider-level exactly-once delivery. An already in-flight message cannot be recalled by revoking consent. The dashboard shows delivery state, and stale status loses its active location label.

The dashboard uses labelled controls, explicit approval checkboxes, visible focus styles, minimum 48-pixel buttons, and text for session and alert states. Phase changes are announced in a polite live region separate from timestamp updates. Firefox checks used two independent browser profiles at a narrow window width, with injected coordinates. The release Firefox run also verified keyboard skip navigation, narrow layout, reduced-motion preference, and a simulated reminder. Axe reported zero WCAG 2/2.1 A/AA violations across the tested dashboard and expanded family/replay states. Desktop TLS validation and key isolation passed. Real GPS, mobile assistive technology and audible Hindi playback on a physical phone remain pending.

## Cloud readiness

The SAM file includes future routing, scoped transaction permissions, and optional secret parameters for the existing Sydney stack. Both local adapters and production bundles were checked without accessing the AWS project. Project verification, hosted CORS, the first live IAM and Lambda integration test, and a consenting Telegram receipt remain outstanding. Keep the USD 100 spending ceiling when re-estimating the deployment.
