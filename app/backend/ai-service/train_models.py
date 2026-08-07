from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

try:
    import joblib
except ImportError:  # pragma: no cover
    joblib = None


ARTIFACTS_DIR = Path(__file__).resolve().parent / 'artifacts'
HEALTH_MODEL = {
    'weights': {'hr': 0.29, 'temp': 0.31, 'chronic': 0.41},
    'thresholds': {'alpha1': 0.3, 'alpha2': 0.7},
    'ranges': {'heart_rate': {'min': 40.0, 'max': 180.0}, 'temperature': {'min': 35.0, 'max': 42.0}},
    'labels': {1: 'LOW', 2: 'MODERATE', 3: 'HIGH'},
}


def main() -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

    artifact_path = ARTIFACTS_DIR / 'health_risk.joblib'
    json_artifact_path = ARTIFACTS_DIR / 'health_risk.json'
    summary_path = ARTIFACTS_DIR / 'training_summary.json'

    artifacts = []
    if joblib is not None:
        joblib.dump(HEALTH_MODEL, artifact_path)
        artifacts.append('health_risk.joblib')

    json_artifact_path.write_text(json.dumps(HEALTH_MODEL, indent=2), encoding='utf-8')
    artifacts.append('health_risk.json')

    summary = {
        'generatedAt': datetime.now().isoformat(),
        'artifacts': artifacts,
        'notes': 'Mulabbi AI service uses a lightweight saved configuration for health risk scoring.',
    }
    summary_path.write_text(json.dumps(summary, indent=2), encoding='utf-8')

    if joblib is not None:
        print(f'Saved health model artifact to: {artifact_path}')
    else:
        print('joblib is not installed yet, so a JSON artifact was created instead.')
    print(f'Saved JSON health model artifact to: {json_artifact_path}')
    print(f'Saved training summary to: {summary_path}')


if __name__ == '__main__':
    main()
