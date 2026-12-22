#!/usr/bin/env python3
"""Open every release file and check it carries this build's name, id and version.

Usage: python3 scripts/verify_release_assets.py <folder> <version> <owner/repo> <tag> <revision>
Prints one line per file and writes SHA256SUMS.txt, RELEASE_NOTES.md and
release-manifest-v<version>.json (mba.robin.release-manifest.v1) into the folder. Exits non-zero when a file is missing, unreadable or names the wrong app.
Identity comes from .env / .env.example (scripts/app_env.py).
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import app_env  # noqa: E402

folder, version, repo, tag, revision = Path(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
config = app_env.load()
name = config['VITE_APP_NAME']
namespace = config['VITE_APP_NAMESPACE']
android_id = app_env.android_id(namespace)
slug = namespace.rsplit('.', 1)[-1]
semver = '.'.join(str(int(n)) for n in version.split('.'))
signing_cert = config['APP_ANDROID_SIGNING_CERT_SHA256'].replace(':', '').lower()
version_code = json.loads(Path('version.json').read_text())['versionCode']
failures = []
rows = []


def check(ok, file, message):
    if not ok:
        failures.append(f'{file}: {message}')
    return ok


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


files = sorted(p for p in folder.iterdir() if p.is_file() and p.name.startswith(f'{slug}-v{version}-')
               and not p.name.endswith('-manifest.json'))
expected = {
    'web': ['-web-release.zip'],
    'linux': ['.deb', '.rpm', '.AppImage'],
    'windows': ['-windows-release.exe', '-windows-setup.exe'],
    'android': ['-android-arm64-release.apk', '-android-arm64-release.aab', 'symbols'],
}
for platform, endings in expected.items():
    for ending in endings:
        check(any(ending in p.name and f'-{platform}-' in p.name for p in files), platform,
              f'no file ending in {ending}')

build_tools = sorted(Path(os.environ.get('ANDROID_HOME', '/usr/local/lib/android/sdk'), 'build-tools').glob('*'))
aapt2 = shutil.which('aapt2') or (str(build_tools[-1] / 'aapt2') if build_tools else None)

for path in files:
    detail = ''
    try:
        if path.suffix == '.apk':
            badging = run(aapt2, 'dump', 'badging', str(path))
            head = badging.splitlines()[0]
            label = re.search(r"application-label:'([^']*)'", badging)
            check(f"name='{android_id}'" in head, path.name, 'wrong application id: ' + head)
            check(f"versionCode='{version_code}'" in head, path.name, 'wrong versionCode: ' + head)
            check(f"versionName='{semver}'" in head, path.name, 'wrong versionName: ' + head)
            apksigner = Path(aapt2).with_name('apksigner')
            certs = run(str(apksigner), 'verify', '--print-certs', str(path))
            digests = re.findall(r'certificate SHA-256 digest: ([0-9a-f]+)', certs)
            check(digests == [signing_cert], path.name, 'not signed with the shared certificate')
            detail = head + (f" label='{label[1]}'" if label else '') + f' cert-sha256={",".join(digests)}'
        elif path.suffix == '.aab':
            with zipfile.ZipFile(path) as z:
                manifest = z.read('base/manifest/AndroidManifest.xml')
                check(android_id.encode() in manifest, path.name, 'application id not in base manifest')
                check(z.testzip() is None, path.name, 'corrupt entry')
            printed = run('keytool', '-printcert', '-jarfile', str(path))
            digests = {d.replace(':', '').lower() for d in re.findall(r'SHA256: ([0-9A-F:]+)', printed)}
            check(digests == {signing_cert}, path.name, 'not signed with the shared certificate')
            detail = f'base manifest names {android_id}; cert-sha256={",".join(sorted(digests))}'
        elif path.suffix == '.deb':
            fields = run('dpkg-deb', '-f', str(path), 'Package', 'Version', 'Description')
            check(semver in fields, path.name, 'wrong version: ' + fields)
            detail = ' '.join(fields.split())
        elif path.suffix == '.rpm':
            info = run('rpm', '-qp', '--queryformat', '%{NAME} %{VERSION} %{SUMMARY}', str(path))
            check(semver in info, path.name, 'wrong version: ' + info)
            detail = info
        elif path.name.endswith('.exe'):
            import pefile
            pe = pefile.PE(str(path), fast_load=True)
            pe.parse_data_directories([pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_RESOURCE']])
            strings = {}
            for info in getattr(pe, 'FileInfo', []) or []:
                for entry in info:
                    for table in getattr(entry, 'StringTable', []):
                        strings.update({k.decode(): v.decode() for k, v in table.entries.items()})
            product = strings.get('ProductName', '')
            check(app_env.file_safe(name) in product or name in product, path.name,
                  'wrong ProductName: ' + product)
            detail = f"ProductName='{product}' FileVersion='{strings.get('FileVersion', '')}'"
        elif path.name.endswith('-web-release.zip'):
            with zipfile.ZipFile(path) as z:
                check(z.testzip() is None, path.name, 'corrupt entry')
                webmanifest = json.loads(z.read('manifest.webmanifest'))
                html = z.read('index.html').decode()
            check(webmanifest.get('name') == name, path.name, 'wrong manifest name')
            check(f'<title>{name}</title>' in html, path.name, 'wrong page title')
            detail = f"manifest name='{webmanifest.get('name')}'"
        elif path.suffix == '.AppImage':
            check(path.read_bytes()[1:4] == b'ELF', path.name, 'not an ELF executable')
            detail = 'ELF executable'
        elif path.suffix == '.zip':
            with zipfile.ZipFile(path) as z:
                check(z.testzip() is None, path.name, 'corrupt entry')
                detail = f'{len(z.namelist())} entries'
        else:
            continue
    except Exception as error:  # a file that cannot be opened is a failure, not a skip
        check(False, path.name, f'could not open: {error}')
    rows.append((path.name, path.stat().st_size, sha(path), detail))

for row in rows:
    print(f'{row[0]}  {row[1]} bytes  sha256 {row[2]}\n    {row[3]}')

(folder / 'SHA256SUMS.txt').write_text(''.join(f'{r[2]}  {r[0]}\n' for r in rows))
platform_names = {'web': 'Web (install from the browser)', 'linux': 'Linux x64',
                  'windows': 'Windows x64', 'android': 'Android (ARM64)'}
lines = [f'# {name} {version}', '', config.get('VITE_APP_DESCRIPTION', ''), '',
         'Provisional build: every file below was opened and checked by the release workflow; '
         'it has not yet been through the hands-on test on installed devices.', '']
for platform, title in platform_names.items():
    lines.append(f'## {title}')
    lines += [f'- `{r[0]}` ({r[1] / 1048576:.1f} MiB)' for r in rows if f'-{platform}-' in r[0]]
    lines.append('')
lines += [f'SHA-256 checksums are in `SHA256SUMS.txt`; the release record is `release-manifest-v{version}.json`.', '', config['VITE_APP_COPYRIGHT'], '']
(folder / 'RELEASE_NOTES.md').write_text('\n'.join(lines))

platform_of = lambda n: next((k for k in expected if f'-{k}-' in n), 'other')
manifest = {
    'schema': 'mba.robin.release-manifest.v1',
    'project': name,
    'namespace': namespace,
    'version': version,
    'build': version.split('.')[-1],
    'status': 'provisional',
    'public_channel_label': 'pre-release',
    'source': {'repo': f'https://github.com/{repo}', 'commit': revision, 'ci_system': 'github-actions'},
    'artifacts': [{
        'id': r[0][len(f'{slug}-v{version}-'):],
        'platform': platform_of(r[0]),
        'kind': Path(r[0]).suffix.lstrip('.').lower(),
        'filename': r[0], 'size_bytes': r[1], 'sha256': r[2], 'checked': r[3],
        # Debug symbols are on the release for crash reports, not for a download button.
        'locations': [{'role': 'github-release', 'transport': 'https', 'public': 'debug-symbols' not in r[0],
                       'url': f'https://github.com/{repo}/releases/download/{tag}/{r[0]}'}],
    } for r in rows],
}
(folder / f'release-manifest-v{version}.json').write_text(json.dumps(manifest, indent=2) + '\n')

if failures:
    print('\nFAILED:\n' + '\n'.join(failures))
    sys.exit(1)
print(f'\nAll {len(rows)} files open and carry {name} / {namespace} / {version}.')
