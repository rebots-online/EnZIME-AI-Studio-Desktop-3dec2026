#!/usr/bin/env python3
"""The app's configuration as every build step sees it.

Order: process environment, then the private `.env`, then secret values in
the files that `*_CREDENTIALS` keys point to (the private Admin-Manual
repository holds the secrets; `.env` holds only the pointers), then the
edition file `.env.<APP_EDITION>`, then the committed public defaults in
`.env.example`. `python3 scripts/app_env.py KEY` prints one
value, so shell scripts read the same configuration without a generate step.
"""
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _parse(path: Path) -> dict:
    values = {}
    if not path.is_file():
        return values
    for line in path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in '"\'':
            value = value[1:-1]
        values[key.strip()] = value
    return values


def _pointer(value: str) -> Path:
    """A pointer like ~/Admin-Manual/CREDENTIALS/App/client-build.env; ADMIN_MANUAL_ROOT moves the manual."""
    manual = os.getenv('ADMIN_MANUAL_ROOT')
    if manual and value.startswith('~/Admin-Manual/'):
        return Path(manual) / value[len('~/Admin-Manual/'):]
    return Path(os.path.expanduser(value))


def load() -> dict:
    values = _parse(ROOT / '.env.example')
    local = {k: v for k, v in _parse(ROOT / '.env').items() if v != ''}
    env = {k: v for k, v in os.environ.items() if v != ''}
    edition = env.get('APP_EDITION') or local.get('APP_EDITION') or values.get('APP_EDITION', '')
    if edition:
        overlay = ROOT / f'.env.{edition}'
        if not re.fullmatch(r'[a-z0-9-]+', edition) or not overlay.is_file():
            raise SystemExit(f'APP_EDITION={edition}: there is no .env.{edition}')
        values.update({k: v for k, v in _parse(overlay).items() if v != ''})
    pointers = {**values, **local, **env}
    for key, value in pointers.items():
        if key.endswith('_CREDENTIALS') and value:
            values.update({k: v for k, v in _parse(_pointer(value)).items() if v != ''})
    values.update(local)
    values.update({k: v for k, v in env.items() if k in values})
    return values


def android_id(namespace: str) -> str:
    """Android application ids allow letters, digits and underscores per segment."""
    return namespace.replace('-', '_')


def file_safe(name: str) -> str:
    """The display name without characters some file systems refuse (Windows: <>:"/\\|?*)."""
    return re.sub(r'\s+', ' ', re.sub(r'[<>:"/\\|?*]', '', name)).strip()


if __name__ == '__main__':
    config = load()
    for key in sys.argv[1:]:
        print(config.get(key, ''))
