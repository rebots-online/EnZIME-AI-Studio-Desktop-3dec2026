"""Release controller shared by both Lite apps. Run from the repository root."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import contextlib
import time
import zipfile

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
SAM = (ROOT / 'scripts/stamp-version.mjs').is_file()
sys.path.insert(0, str(ROOT / 'scripts'))
import app_env  # noqa: E402  (configuration from .env / .env.example)
CONFIG = {} if SAM else app_env.load()
# File-name prefix of every artifact: the last segment of the app id from .env.
SLUG = 'sanctissimissa' if SAM else CONFIG['VITE_APP_NAMESPACE'].rsplit('.', 1)[-1]
# Package id as written in version.json, and the id an Android package carries.
APP = 'mba.robin.helloword' if SAM else CONFIG['VITE_APP_NAMESPACE']
ANDROID_APP = APP if SAM else app_env.android_id(APP)
PLATFORMS = ('web', 'linux', 'windows', 'macos', 'android') if SAM else ('web', 'linux', 'windows', 'android')
DIST = ROOT / 'dist'
GRADLE = ROOT / 'src-tauri/gen/android'
CREDENTIAL_NAMES = ('ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD',
                    'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD')
SECRETS = {k: os.environ.pop(k, '') for k in CREDENTIAL_NAMES}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def run(*args, read=False, env=None, network=False):
    if os.name == 'nt':
        # CreateProcess ignores PATHEXT, so npm-installed shims (tauri.cmd,
        # pnpm.cmd, npx.cmd) must be launched by their resolved full path.
        args = (shutil.which(args[0]) or args[0], *args[1:])
    for attempt in range(3 if network else 1):
        try:
            return subprocess.run(args, check=True, text=True, env=env,
                                  stdout=subprocess.PIPE if read else None).stdout
        except subprocess.CalledProcessError:
            if not network or attempt == 2:
                raise
            time.sleep(2 ** attempt)


def git(*args):
    return run('git', *args, read=True).strip()


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def meta(check_package=True):
    data = json.loads(Path('version.json').read_text())
    v = data['version']
    require(re.fullmatch(r'\d+\.\d+\.\d+', v) and
            Path('version.txt').read_text().strip() == v, 'Version mirrors disagree')
    major, minor, _ = map(int, v.split('.'))
    require(data['versionCode'] == major * (1000000 if SAM else 100000) + minor,
            'Unexpected version code')
    # The stamp rewrites packageName from .env, so the pre-stamp file may carry an older id.
    require(not check_package or data['packageName'] == APP,
            'version.json names package ' + str(data['packageName']) + ', .env names ' + APP)
    return data


def stamp():
    require(git('branch', '--show-current') == 'master', 'Allocate stamps on master')
    require(os.environ.get('GITHUB_RUN_ATTEMPT', '1') == '1',
            'Dispatch a fresh workflow for retries')
    for mirror in ('version.txt', 'version.json'):
        if not Path(mirror).exists():
            Path(mirror).write_bytes(subprocess.check_output(['git','show','HEAD:'+mirror]))
    old = meta(check_package=False)
    lock = 'src-tauri/Cargo.lock' if SAM else 'Cargo.lock'
    files = ['version.txt', 'version.json', 'package.json', 'src-tauri/tauri.conf.json', lock]
    files += (['src-tauri/Cargo.toml', 'package-lock.json', 'Package.appxmanifest']
              if SAM else ['Cargo.toml', 'src-tauri/gen/android/tauri.properties'])
    files = [p for p in files if git('ls-files', '--', p)]
    # Do not let a scoped stamp commit sweep up an operator's manifest edits.
    conflicts = git('status', '--porcelain', '--', *files)
    require(not conflicts, 'Conflicting edits in managed stamp files: ' + conflicts)
    # Preserve a legacy freeze for diagnosis. Never source a checkout as shell code.
    freeze = Path('release.lock')
    if freeze.exists():
        require(not git('ls-files', '--', 'release.lock'), 'Resolve tracked release lock first')
        outbox = Path.home() / 'outbox' / SLUG
        outbox.mkdir(parents=True, exist_ok=True)
        shutil.move(freeze, outbox / ('release.lock.' + str(time.time_ns())))
    if SAM:
        run('node', 'scripts/stamp-version.mjs')
    else:
        run('bash', 'scripts/update-version.sh')
    data = meta()
    require(data['versionCode'] > old['versionCode'], 'Stamp failed to advance')
    semver = '.'.join(str(int(x)) for x in data['version'].split('.'))
    # Keep display padding in version.txt; Cargo, npm and Tauri require valid SemVer.
    for name in ('package.json', 'src-tauri/tauri.conf.json', 'package-lock.json'):
        if name not in files:
            continue
        path = Path(name)
        obj = json.loads(path.read_text())
        obj['version'] = semver
        if name == 'package-lock.json' and '' in obj.get('packages', {}):
            obj['packages']['']['version'] = semver
        if name.endswith('tauri.conf.json'):
            obj.setdefault('bundle', {}).setdefault('android', {}).update(
                versionCode=data['versionCode'], autoIncrementVersionCode=False)
        path.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + '\n')
    toml = Path('src-tauri/Cargo.toml' if SAM else 'Cargo.toml')
    toml.write_text(re.sub(r'(?m)^version\s*=\s*"[^"]+"', 'version = "' + semver + '"',
                           toml.read_text(), count=1))
    path = Path(lock)
    name = 'sanctissimissa' if SAM else 'reader'
    updated, count = re.subn(r'(?m)(^name = "' + name + r'"\nversion = ")[^"]+"',
                             lambda m: m[1] + semver + '"', path.read_text())
    require(count == 1, 'Expected exactly one application Cargo.lock entry')
    if not SAM:
        old_workspace = re.search(r'(?m)^name = "reader"\nversion = "([^"]+)"', path.read_text())[1]
        updated = re.sub(r'(?m)(^name = "[^"]+"\nversion = ")' + re.escape(old_workspace) +
                         r'"(?!\nsource = )', lambda m: m[1] + semver + '"', updated)
    path.write_text(updated)
    run('git', 'commit', '--only', '-m', 'build: reserve release stamp [skip ci]', '--', *files)
    run('git', 'push', 'origin', 'HEAD:refs/heads/master', network=True)
    revision = git('rev-parse', 'HEAD')
    print('Release stamp', data['version'], revision)
    if os.getenv('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as out:
            print('revision=' + revision, file=out)
            print('version=' + data['version'], file=out)
    return revision


def signing():
    root = Path(os.getenv('ADMIN_MANUAL_ROOT', Path.home() / 'Admin-Manual'))
    candidates = [root, ROOT.parent / 'Admin-Manual', Path('/workspace/Admin-Manual')]
    vals = {k: v for k, v in SECRETS.items() if v}
    path = os.getenv('ANDROID_KEYSTORE_PATH', '')
    if vals.get('ANDROID_KEYSTORE_BASE64'):
        require(os.getenv('RUNNER_TEMP') and os.getenv('GITHUB_ACTIONS') == 'true',
                'Base64 signing input is for ephemeral Actions hosts only')
        key = Path(os.environ['RUNNER_TEMP']) / ('play-' + str(os.getpid()) + '.keystore')
        with os.fdopen(os.open(key, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'wb') as f:
            f.write(base64.b64decode(''.join(vals.pop('ANDROID_KEYSTORE_BASE64').split()), validate=True))
        path = str(key)
    if not path:
        for manual in candidates:
            directory = manual / 'CREDENTIALS/PlayStore'
            if not (directory / 'production.keystore').is_file():
                continue
            path = str(directory / 'production.keystore')
            for fn in ('signing.env', 'keystore.properties'):
                source = directory / fn
                if not source.is_file():
                    continue
                for line in source.read_text().splitlines():
                    k, sep, value = line.removeprefix('export ').partition('=')
                    k = dict(storePassword='ANDROID_KEYSTORE_PASSWORD', keyAlias='ANDROID_KEY_ALIAS',
                             keyPassword='ANDROID_KEY_PASSWORD').get(k.strip(), k.strip())
                    if sep and k in CREDENTIAL_NAMES[1:]:
                        vals.setdefault(k, value.strip().strip('"').strip("'"))
            break
    require(Path(path).is_file() and all(vals.get(k) for k in CREDENTIAL_NAMES[1:]),
            'Missing production PlayStore credentials. No unsigned Android output permitted.')
    require('debug' not in Path(path).name.lower() and 'debug' not in vals['ANDROID_KEY_ALIAS'].lower(),
            'Debug signing is prohibited')
    return dict(vals, ANDROID_KEYSTORE_PATH=str(Path(path).resolve()))


def current(path):
    link = DIST / path.name
    if not link.is_symlink() and not link.exists():
        try:
            link.symlink_to(path.relative_to(DIST))
        except OSError:
            if os.name != 'nt':
                raise
            os.link(path, link)
    require(link.is_file() and link.samefile(path), 'Invalid current link: ' + str(link))


def single(folder, pattern, since):
    files = [p for p in folder.glob(pattern) if p.is_file() and p.stat().st_mtime >= since - 2]
    require(len(files) == 1, f'Expected one fresh {pattern}, found {len(files)}')
    return files[0]


def android(data, folder, prefix, started, env):
    sdk = Path(os.getenv('ANDROID_HOME') or os.environ['ANDROID_SDK_ROOT'])
    tools = max((p for p in (sdk / 'build-tools').iterdir() if re.fullmatch(r'\d+(\.\d+)+', p.name)),
                key=lambda p: tuple(map(int, p.name.split('.'))))
    outputs = GRADLE / 'app/build/outputs'
    apk = single(outputs / 'apk', '**/release/*.apk', started)
    aab = single(outputs / 'bundle', '**/*.aab', started)
    label = run(tools / 'aapt', 'dump', 'badging', apk, read=True)
    header = label.splitlines()[0]
    names = [data['version'], '.'.join(str(int(n)) for n in data['version'].split('.'))]
    require(any("versionName='" + n + "'" in header for n in names), 'APK version name mismatch')
    require("name='" + ANDROID_APP + "'" in label.splitlines()[0] and
            "versionCode='" + str(data['versionCode']) + "'" in label.splitlines()[0] and
            'application-debuggable' not in label, 'Android identity mismatch')
    run(tools / 'zipalign', '-c', '-P', '16', '4', apk)
    run(tools / 'apksigner', 'verify', apk)
    verifier = (['jarsigner', '-J-Duser.language=en'] if shutil.which('jarsigner') else
                ['java','-Duser.language=en','-m','jdk.jartool/sun.security.tools.jarsigner.Main'])
    sig = run(*verifier, '-verify', aab, read=True)
    require('jar verified.' in sig and 'unsigned entries' not in sig, 'Bundle signing failed')
    symbols = folder / (prefix + 'native-debug-symbols.zip')
    with zipfile.ZipFile(apk) as package, zipfile.ZipFile(aab) as bundle:
        libs = [n for n in package.namelist() if n.startswith('lib/arm64-v8a/')
                and n.endswith(('/libsanctissimissa_lib.so', '/libenzime_reader_lib.so'))]
        require(len(libs) == 1, 'Expected ARM64 application library')
        payload = package.read(libs[0])
        require(payload == bundle.read('base/' + libs[0]), 'APK/AAB native payload mismatch')
        sym = 'BUNDLE-METADATA/com.android.tools.build.debugsymbols/' + libs[0][4:] + '.dbg'
        if sym in bundle.namelist():
            payload = bundle.read(sym)
        require(b'.debug_info' in payload, 'Missing native symbol information')
        with zipfile.ZipFile(symbols, 'x', zipfile.ZIP_DEFLATED) as z:
            z.writestr(libs[0][4:], payload)
    files = [symbols]
    for native in (apk, aab):
        out = folder / (prefix + 'arm64-release' + native.suffix)
        os.link(native, out)
        files.append(out)
    return files


def msix(folder, prefix, exe, data):
    import xml.etree.ElementTree as ET
    manifest = ROOT / 'Package.appxmanifest'
    identity = ET.parse(manifest).find('{*}Identity')
    require(identity.get('Name') == APP and identity.get('Version') == data['versionBase']+'.0.0',
            'MSIX identity mismatch')
    sdk = Path(os.environ['ProgramFiles(x86)']) / 'Windows Kits/10/bin'
    tool = max(sdk.glob('*/x64/makeappx.exe'), key=lambda p: p.parts[-3])
    mapping = folder / (prefix + 'makeappx.map')
    files = [(exe, 'sanctissimissa.exe'), (manifest, 'AppxManifest.xml'), (ROOT/'version.json','version.json')]
    for logo in ('StoreLogo','Square44x44Logo','Square150x150Logo','Square310x310Logo','Square71x71Logo'):
        files.append((ROOT/'src-tauri/icons'/(logo+'.png'), 'Assets\\'+logo+'.png'))
    mapping.write_text('[Files]\n'+''.join(f'"{src}" "{dest}"\n' for src,dest in files))
    out = folder / (prefix + 'unsigned.msix')
    run(tool, 'pack', '/f', mapping, '/p', out)
    with zipfile.ZipFile(out) as z:
        require(hashlib.sha256(z.read('sanctissimissa.exe')).hexdigest() == sha(exe), 'MSIX mismatch')
    return out


def windows_msi_signer():
    """EnZIME MSI is explicitly opt-in; the certificate must already be installed."""
    if os.getenv('ENZIME_WINDOWS_MSI', '0') != '1':
        return None
    require(platform.system() == 'Windows', 'MSI requires native Windows')
    thumbprint = os.getenv('ENZIME_WINDOWS_MSI_CERT_SHA1', '').replace(' ', '').upper()
    require(re.fullmatch(r'[0-9A-F]{40}', thumbprint) and
            os.getenv('ENZIME_WINDOWS_DEVELOPER_ACCOUNT', '').strip(),
            'MSI requires an installed signing certificate and developer-account configuration')
    sdk = Path(os.environ['ProgramFiles(x86)']) / 'Windows Kits/10/bin'
    tools = list(sdk.glob('*/x64/signtool.exe'))
    require(bool(tools), 'Windows SDK SignTool is required for MSI signing')
    return max(tools, key=lambda p: p.parts[-3]), thumbprint


def sign_windows_msi(path, signer):
    tool, thumbprint = signer
    run(tool, 'sign', '/sha1', thumbprint, '/fd', 'SHA256', path)
    run(tool, 'verify', '/pa', '/all', path)
    # Verify the specific expected certificate, not merely any valid signature.
    env = dict(os.environ, ENZIME_MSI_CHECK_PATH=str(path), ENZIME_MSI_CHECK_CERT=thumbprint)
    run('powershell.exe', '-NoProfile', '-NonInteractive', '-Command',
        "$s=Get-AuthenticodeSignature -LiteralPath $env:ENZIME_MSI_CHECK_PATH; "
        "if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Thumbprint -ne $env:ENZIME_MSI_CHECK_CERT) { exit 1 }",
        env=env)


def lane(target, revision):
    require(git('rev-parse', 'HEAD') == revision, 'Wrong source revision')
    data = meta()
    v = data['version']
    folder = DIST / ('v' + v)
    folder.mkdir(parents=True, exist_ok=True)
    prefix = f'{SLUG}-v{v}-{target}-'
    record = folder / (prefix + 'manifest.json')
    start = time.time()
    report = dict(product=SLUG, platform=target, version=v, versionCode=data['versionCode'],
                  revision=revision, builtAt=int(start), status='building', artifacts=[],
                  acceptance='pending', dirty=bool(git('status','--porcelain','-uno')))
    with record.open('x') as f:
        json.dump(report, f)
    try:
        env = dict(os.environ, CI='true', VITE_COMMERCE_CHANNEL='play' if target=='android' else 'web',
                   CARGO_TARGET_DIR=str(ROOT / 'target' / ('v'+v) / target))
        credentials = signing() if target == 'android' else {}
        msi_signer = windows_msi_signer() if target == 'windows' and not SAM else None
        if SAM:
            run('npm', 'ci', env=env, network=True)
            run('node', 'scripts/generate-storage-config.mjs', env=env)
            run('npm', 'run', 'build:vite', env=env)
        else:
            run('pnpm', 'install', '--frozen-lockfile', env=env, network=True)
            run('pnpm', 'exec', 'vite', 'build', env=env)
        web = ROOT / 'dist-web'
        require((web / 'index.html').is_file(), 'Frontend missing')
        if SAM:
            require(sha(web/'missal.db') == '9c35b030e7c228660d77acc1e82d7dbac2e4ba0e03e54ac9b0265d11ee05f57b',
                    'Unexpected missal')
        if target == 'web':
            package = folder / (prefix + 'release.zip')
            with zipfile.ZipFile(package, 'x', zipfile.ZIP_DEFLATED) as z:
                for p in sorted(web.rglob('*')):
                    if p.is_file():
                        require(not p.is_symlink() and not p.name.startswith('.env'), 'Invalid web asset')
                        z.write(p, p.relative_to(web))
            artifacts = [package]
        else:
            semver = '.'.join(str(int(n)) for n in v.split('.'))
            config = {'version':semver, 'build':{'beforeBuildCommand':'echo Frontend prepared'},
                      'bundle':{'android':{'versionCode':data['versionCode'],'autoIncrementVersionCode':False}}}
            if not SAM:
                # Identity from .env: the display name in the app and window, a
                # file-safe form for package and installer names, and the id.
                # Android keeps the code package as the Tauri identifier; Gradle
                # reads the installable application id from the same .env.
                base = json.loads((ROOT/'src-tauri/tauri.conf.json').read_text())
                windows = [dict(w, title=CONFIG['VITE_APP_NAME']) for w in base['app']['windows']]
                config['productName'] = app_env.file_safe(CONFIG['VITE_APP_NAME'])
                config['app'] = {'windows': windows}
                if target != 'android':
                    config['identifier'] = APP
                bundle = config['bundle']
                bundle['copyright'] = CONFIG['VITE_APP_COPYRIGHT']
                if CONFIG.get('VITE_APP_PUBLISHER'):
                    bundle['publisher'] = CONFIG['VITE_APP_PUBLISHER']
                if CONFIG.get('VITE_APP_DESCRIPTION'):
                    bundle['shortDescription'] = CONFIG['VITE_APP_DESCRIPTION']
                if CONFIG.get('VITE_APP_URL'):
                    bundle['homepage'] = CONFIG['VITE_APP_URL']
            if target == 'windows':
                config['bundle']['icon'] = ['icons/icon.ico','icons/icon.png']
                config['bundle']['windows'] = {'wix':{'version': data['versionBase']+'.0'}}
            config_path = folder / (prefix + 'tauri.json')
            config_path.write_text(json.dumps(config))
            cli = ['npx','--no-install','tauri'] if SAM else (['tauri'] if shutil.which('tauri') else ['cargo','tauri'])
            if target == 'android':
                # Keep prior hard-linked release bytes immutable if Gradle reuses filenames.
                previous = GRADLE / 'app/build/outputs'
                if previous.exists():
                    saved = Path.home() / 'outbox' / SLUG / str(time.time_ns())
                    saved.parent.mkdir(parents=True, exist_ok=True)
                    shutil.move(previous, saved)
                env.update(credentials, LITE_SIGN_RELEASE='1', LITE_ANDROID_CLI=cli[0], CARGO_PROFILE_RELEASE_DEBUG='1',
                           CARGO_PROFILE_RELEASE_STRIP='none')
                (GRADLE/'gradlew').chmod(0o755)
                run(*cli, 'android', 'build', '--ci', '--target', 'aarch64', '--config',
                    config_path, '--apk', '--aab', env=env)
                artifacts = android(data, folder, prefix, start, env)
            else:
                bundles = dict(windows='nsis,msi' if SAM or msi_signer else 'nsis',
                               linux='deb,rpm,appimage',macos='app,dmg')[target]
                run(*cli, 'build', '--ci', '--bundles', bundles, '--config', config_path, env=env)
                base = Path(env['CARGO_TARGET_DIR']) / 'release'
                patterns = dict(windows=['sanctissimissa.exe' if SAM else 'reader.exe',
                                         'bundle/nsis/*.exe'] +
                                        (['bundle/msi/*.msi'] if SAM or msi_signer else []),
                                linux=['bundle/deb/*.deb','bundle/rpm/*.rpm','bundle/appimage/*.AppImage'],
                                macos=['bundle/dmg/*.dmg'])[target]
                artifacts = []
                for pattern in patterns:
                    native = single(base, pattern, start)
                    if not SAM and pattern == 'bundle/msi/*.msi':
                        sign_windows_msi(native, msi_signer)
                        report['msiSignatureVerified'] = True
                    label = 'setup' if 'nsis' in pattern else 'release'
                    out = folder / (prefix + label + native.suffix)
                    os.link(native, out)
                    artifacts.append(out)
                if SAM and target == 'windows':
                    artifacts.append(msix(folder,prefix,artifacts[0],data))
        for path in artifacts:
            require(path.stat().st_size > 0, 'Empty artifact')
            report['artifacts'].append(dict(name=path.name, bytes=path.stat().st_size, sha256=sha(path)))
        for path in artifacts:
            current(path)
            print(path.relative_to(ROOT), flush=True)
        report['status'] = 'built'
        current(record)
    except BaseException as error:
        report.update(status='failed', failure=type(error).__name__)
        raise
    finally:
        record.write_text(json.dumps(report, indent=2) + '\n')


def accept(evidence):
    data = meta()
    folder = DIST / ('v'+data['version'])
    proof = json.loads(evidence.read_text())
    require(proof['version'] == data['version'], 'Evidence is for another version')
    require(re.fullmatch(r'[0-9a-f]{40}', proof['revision']), 'Missing source revision')
    for target in PLATFORMS:
        report = json.loads((folder / (SLUG+'-v'+data['version']+'-'+target+'-manifest.json')).read_text())
        require(report['version']==data['version'] and report['product']==SLUG
                and report['versionCode']==data['versionCode'], 'Mismatched build identity')
        expected = {'android':3,'linux':3,'windows':4 if SAM else 2,'macos':1,'web':1}
        if not SAM and target == 'windows' and report.get('msiSignatureVerified') is True:
            expected['windows'] = 3
            require(sum(item['name'].endswith('.msi') for item in report['artifacts']) == 1,
                    'Missing verified optional MSI')
        require(len({a['name'] for a in report['artifacts']}) == expected[target],
                'Incomplete platform artifact inventory')
        require(report['status']=='built' and report['revision']==proof['revision']
                and report['platform']==target and report['artifacts'], 'Incomplete build set')
        for item in report['artifacts']:
            path = folder / item['name']
            require(path.parent == folder and not path.is_symlink() and path.is_file()
                    and path.name.startswith(SLUG+'-v'+data['version']+'-'+target+'-')
                    and path.stat().st_size == item['bytes'] and sha(path) == item['sha256'],
                    'Artifact changed')
            current(path)
        current(folder / (SLUG+'-v'+data['version']+'-'+target+'-manifest.json'))
    for step in ('installation','functionality','purchase','deployment'):
        check = proof[step]
        require(check['file'] and not Path(check['file']).is_absolute(), 'Use relative evidence paths')
        path = (evidence.parent / check['file']).resolve()
        require(path.is_relative_to(evidence.parent.resolve()), 'Evidence outside review directory')
        require(check['passed'] is True and path.is_file() and path.stat().st_size
                and sha(path)==check['sha256'], 'Missing or mismatched evidence: '+step)
    print('Build set and evidence files agree. Operator review required before publication.')


@contextlib.contextmanager
def reservation_lock():
    # The OS releases this lock after an interrupt. Concurrent processes cannot share a stamp.
    path = Path(git('rev-parse', '--git-path', 'lite-release.lock'))
    with path.open('a+b') as guard:
        if os.name == 'nt':
            import msvcrt
            guard.seek(0)
            msvcrt.locking(guard.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(guard.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--platform', choices=PLATFORMS)
    parser.add_argument('--build-only', action='store_true', help='Default. Never publishes.')
    parser.add_argument('--accept', type=Path, metavar='EVIDENCE_JSON')
    parser.add_argument('--doctor', action='store_true')
    parser.add_argument('--hosted', action='store_true')
    parser.add_argument('--reserve', action='store_true', help=argparse.SUPPRESS)
    parser.add_argument('--revision', help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.doctor:
        print(SLUG, meta()['version'], 'metadata available')
        signing()
        print('Production signing inputs located. Credentials were not displayed.')
        return
    if args.accept:
        return accept(args.accept)
    if args.hosted:
        require(not args.platform, 'Hosted dispatch builds the full matrix')
        return run('gh','workflow','run','hosted-native.yml','--ref','master')
    if args.revision:
        require(args.platform and os.getenv('GITHUB_ACTIONS') == 'true' and
                os.getenv('GITHUB_RUN_ATTEMPT') == '1' and
                git('log','-1','--format=%s') == 'build: reserve release stamp [skip ci]',
                'Use a new manual dispatch for a fresh attempt')
        return lane(args.platform, args.revision)
    with reservation_lock():
        revision = stamp()
        if args.reserve:
            return
        local_build(args, revision)


def local_build(args, revision):
    native = {'Linux':['linux','android'], 'Windows':['windows'], 'Darwin':['macos'] if SAM else []}
    targets = [args.platform] if args.platform else ['web', *native[platform.system()]]
    failures = []
    for target in targets:
        try:
            lane(target, revision)
        except Exception as error:
            print(target, 'failed:', error, file=sys.stderr)
            failures.append(target)
    if failures:
        sys.exit('Unfinished: ' + ', '.join(failures))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, RuntimeError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit('Release incomplete: ' + str(error))
