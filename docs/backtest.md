# Delhi IGI visibility backtest

## Result

For December 2025 through January 2026, the visibility check rated **104 of 187 observed low-visibility hours as favourable (55.6%)**. It missed the adverse tier in **117 of 187 low-visibility hours (62.6%)**. Thirteen of those misses still received a caution rating. This comparison is retrospective and covers the visibility component of Sahaara rule v1.

| Delhi IGI observation | Forecast <500 m (adverse) | Forecast 500 to <1,000 m (caution) | Forecast ≥1,000 m (favourable) | Total |
| --- | ---: | ---: | ---: | ---: |
| <500 m | 70 | 13 | 104 | 187 |
| ≥500 m | 47 | 10 | 1,238 | 1,295 |

1,482 of 1,488 expected hours matched. Six hours lacked an exact-hour airport reading. The stitched forecast had a value for every expected hour. The matched low-visibility hours spanned 32 UTC dates and 32 consecutive-hour runs. The adverse forecast flagged 47 matched hours whose observations were at least 500 m.

## Method and provenance

- Observation station VIDP, Delhi Indira Gandhi International Airport. The interval starts 2025-12-01 00:00 UTC and ends just before 2026-02-01 00:00 UTC. We used routine and special reports with timestamps exactly on the hour. Reports between exact hourly timestamps were excluded from the comparison. The script converts IEM `vsby` from statute miles to metres using 1,609.344 m per mile. Missing values stay missing. If multiple valid reports shared an exact timestamp, the script would use the lowest value. None did. [IEM ASOS/METAR archive](https://mesonet.agron.iastate.edu/request/download.phtml?network=IN__ASOS)
- Forecast input is Open-Meteo Historical Forecast API visibility at the requested airport coordinates 28.5562, 77.1000, using the API’s default model selection, matched on UTC valid time. Both inputs were retrieved on December 19, 2026. The fixed 24-hour Previous Runs query for visibility returned 1,488 null values in each of four checks using GFS seamless, GFS global, ECMWF IFS 0.25°, and ICON Global. The table therefore uses the stitched archive. [Open-Meteo Historical Forecast API](https://open-meteo.com/en/docs/historical-forecast-api) · [Previous Runs API](https://open-meteo.com/en/docs/previous-runs-api)
- The comparison applies Sahaara’s existing thresholds before scoring. A false favourable hour is an observed value below 500 m with a forecast at least 1,000 m. A missed adverse hour is an observed value below 500 m with a forecast at least 500 m.

Run `python3 scripts/backtest/visibility.py` to fetch the inputs and produce the table counts. Pass `--observations` and `--forecast` to use previously saved raw files. The script contains both exact request URLs.

| Download | SHA-256 of response bytes used |
| --- | --- |
| IEM CSV | `5175d56e30a43a6b443166173e1f893fc09155e8f574404671ae7a730f6d0ad7` |
| Open-Meteo JSON | `8318847b9d707f415329d1f75ae4e8779f3e1ba5832182710c6d00c0ab076e22` |

## Limitations

The stitched archive does not establish a fixed lead time or an issue timestamp for each forecast. The comparison measures retrospective agreement on one fixed sample. Airport readings are a point measurement and may differ from conditions where someone walks. Reported visibility is rounded, observations between hours can capture low visibility missed by this join, and consecutive hours within a run are correlated. AQI, daylight, comfort preferences, and the two-hour walking-window rule are outside this comparison. The results do not validate a combined Sahaara advisory or a safe walking recommendation.

## Release wording

The dashboard and spoken advisory describe what the forecast estimates instead of telling someone to walk. A favourable visibility estimate can miss local fog, as the comparison above demonstrates. The app asks users to check current conditions around them and replaces expired favourable guidance with a refreshed forecast prompt. Rule v1 cutoffs are unchanged.
