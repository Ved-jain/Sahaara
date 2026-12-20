"""Match Delhi IGI hourly observations with the archived visibility model in UTC."""
import argparse
import csv
import hashlib
import io
import json
from collections import defaultdict
from datetime import datetime, timedelta
from math import isfinite
from pathlib import Path
from urllib.request import urlopen

BEGIN = datetime(2025, 12, 1)
END = datetime(2026, 2, 1)
OBS_URL = (
    'https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?station=VIDP&data=vsby'
    '&year1=2025&month1=12&day1=1&year2=2026&month2=2&day2=1&tz=Etc%2FUTC'
    '&format=onlycomma&missing=empty&trace=empty&report_type=3&report_type=4'
)
FORECAST_URL = (
    'https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=28.5562&longitude=77.1000'
    '&start_date=2025-12-01&end_date=2026-01-31&hourly=visibility&timezone=GMT'
)


def get(url, path):
    if path:
        return path.read_bytes()
    with urlopen(url, timeout=30) as response:
        return response.read()


def valid(value):
    try:
        number = float(value)
    except (ValueError, TypeError):
        return None
    return number if isfinite(number) and number >= 0 else None


def backtest(observed_body, model_body):
    observed = defaultdict(list)
    report_count = 0
    for row in csv.DictReader(io.StringIO(observed_body.decode())):
        if row['station'] != 'VIDP':
            raise ValueError('Unexpected station')
        at = datetime.fromisoformat(row['valid'])
        if at.tzinfo or not BEGIN <= at < END or at.minute != 0 or at.second != 0:
            continue
        report_count += 1
        value = valid(row['vsby'])
        if value is not None:
            observed[at].append(value * 1609.344)

    model = json.loads(model_body)
    if model['utc_offset_seconds'] != 0 or model['hourly_units']['visibility'] != 'm':
        raise ValueError('Unexpected UTC offset or forecast units')
    predictions = {}
    for time, value in zip(model['hourly']['time'], model['hourly']['visibility'], strict=True):
        at = datetime.fromisoformat(time)
        if at.tzinfo or not BEGIN <= at < END or at.minute != 0 or at.second != 0 or at in predictions:
            raise ValueError('Unexpected or duplicate forecast hour')
        predictions[at] = valid(value)

    counts = {actual: {forecast: 0 for forecast in ('adverse', 'caution', 'favourable')}
              for actual in ('low', 'other')}
    missing_observed = missing_forecast = matched = 0
    low_days = set()
    low_hours = []
    at = BEGIN
    while at < END:
        hours = observed.get(at, [])
        prediction = predictions.get(at)
        missing_observed += not hours
        missing_forecast += prediction is None
        if hours and prediction is not None:
            matched += 1
            # In a duplicate exact-hour report, keep the more conservative valid observation.
            low = min(hours) < 500
            bucket = 'adverse' if prediction < 500 else 'caution' if prediction < 1000 else 'favourable'
            counts['low' if low else 'other'][bucket] += 1
            if low:
                low_days.add(at.date())
                low_hours.append(at)
        at += timedelta(hours=1)
    return {
        'hours_expected': int((END - BEGIN).total_seconds() // 3600),
        'observed_exact_hour_reports': report_count,
        'duplicate_valid_exact_hour_reports': sum(len(v) - 1 for v in observed.values()),
        'missing_observed_hours': missing_observed, 'missing_forecast_hours': missing_forecast,
        'matched_hours': matched, 'low_visibility_dates_utc': len(low_days),
        'consecutive_low_visibility_runs': sum(
            i == 0 or at - low_hours[i - 1] > timedelta(hours=1) for i, at in enumerate(low_hours)
        ),
        'matrix': counts,
        'observed_low_hours': sum(counts['low'].values()),
        'false_favourable_low_hours': counts['low']['favourable'],
        'missed_adverse_low_hours': counts['low']['caution'] + counts['low']['favourable'],
        'sha256': {
            'observations': hashlib.sha256(observed_body).hexdigest(),
            'forecast': hashlib.sha256(model_body).hexdigest(),
        },
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--observations', type=Path)
    parser.add_argument('--forecast', type=Path)
    args = parser.parse_args()
    print(json.dumps(backtest(get(OBS_URL, args.observations), get(FORECAST_URL, args.forecast)), indent=2))
