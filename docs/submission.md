# Sahaara · AWS Winter Hacks submission

Sahaara helps older adults plan a winter walk when fog, pollution, and changing weather make timing difficult. It brings forecast visibility, regional US AQI and weather into one Hindi or English advisory. It suggests a walking window only when the forecast meets the prototype's absolute thresholds. A local AQI comparison gives context when conditions are poor.

On a foreground walk, Sahaara waits for sustained GPS evidence before issuing a departure reminder. The adult can explicitly approve and revoke family sharing. Paired family members see walk status and permitted alerts. The app stores no GPS trail. A labelled simulator demonstrates the same geofence rules, and a historical replay lets judges examine actual Delhi airport observations.

Built by Saket Shah and Ved with React, TypeScript and a shared geofence engine. The local demo combines Open-Meteo forecasts with an in-memory Node API. The AWS implementation uses SAM, API Gateway, Lambda, DynamoDB, EventBridge, Polly and private S3. The earlier Sydney deployment verified the forecast path and Hindi audio retrieval. This submission runs locally.

Forecast visibility can miss street-level fog. The Delhi archive comparison uses stitched forecast data and cannot validate advance forecast accuracy. The local dashboard provides advisory text in both languages. Physical-phone GPS, audible device speech and actual Telegram receipt remain unverified.

[Repository](https://github.com/sakettt114/Sahaara) · [Local startup](../README.md#run-the-hackathon-demo-locally) · [Demo script](demo.md) · [Architecture](architecture.md)
