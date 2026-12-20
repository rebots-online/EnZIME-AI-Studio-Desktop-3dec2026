# Lite release operation

Owner: release engineering | RA-20261220B | Toronto 2026-12-20 | Scope: master | Policy: Admin-Manual CC2, CC4, CC11, CC12, CC14, TC10

## Commands

From a master checkout with its existing origin, use Python 3.12, Node 24 and Git. The product toolchains must be installed locally. The hosted workflow prepares its own toolchains.

- `bash build_all.sh --doctor` checks version mirrors and production signing inputs without stamping, printing secrets or compiling.
- `bash build_all.sh` reserves and pushes a fresh version. Linux builds web, Linux and Android ARM64. Windows builds web and standalone EXE plus NSIS setup EXE; a macOS host may build web only.
- `bash build_all.sh --platform android` limits a fresh invocation to production Android. Use web, windows or linux for the other individual targets. Run desktop targets on the matching OS.
- `bash build_all.sh --hosted` dispatches the four-platform matrix via authenticated GitHub CLI. It starts the run only. The same operation is available from Actions → Hosted native releases → Run workflow. Run from master. The older Actions entry points delegate to this matrix. No push triggers, deployments or store submissions.
- After a failure, correct its cause and start a new invocation. Re-running an old GitHub job is refused to prevent version reuse. Fetches and pushes have bounded retries. Builds and signing are never silently repeated. Failed receipts remain marked failed. Independent platform jobs continue.


## Four-platform inventory (RA-20261220B)

- Web: production frontend ZIP including generated PWA resources when enabled.
- Linux x64: AppImage, DEB, RPM.
- Windows x64: standalone EXE and NSIS setup EXE by default.
- Android ARM64: production-signed APK and AAB, native debug symbols ZIP.

An optional future MSI is disabled unless explicitly requested. On native Windows only, set `ENZIME_WINDOWS_MSI=1`, `ENZIME_WINDOWS_MSI_CERT_SHA1` to the SHA-1 thumbprint of an installed, valid signing certificate, and `ENZIME_WINDOWS_DEVELOPER_ACCOUNT` to the configured developer-account identifier. For hosted runs, the `windows_msi` boolean workflow input defaults to false; a future provisioned runner must already hold that certificate, and the corresponding two nonsecret repository variables must be set. Signing and signer verification precede artifact inventory; the optional MSI appears only when the receipt records verified signing. No other platform or historical output is removed.

## Inputs and trust

Use the approved local Admin-Manual at `$ADMIN_MANUAL_ROOT`, in the home directory, next to the project, or at /workspace/Admin-Manual. The PlayStore directory under CREDENTIALS supplies production.keystore plus signing.env or keystore.properties. Never commit these into the product. Hosted jobs cannot access private workstation files. They require Actions secrets ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD for the same key. The workflow has no operation to copy secrets to GitHub. Android refuses to proceed without signing inputs. Only use trusted code on master. Preserve the app's private billing configuration separately.

Only the version reservation job has repository write permission. The build jobs check out its pushed revision. No build job gets permission to commit or deploy. The inactive Forgejo definition assumes a separately provisioned local Linux host. No Forgejo installation is created.

## Output and acceptance

Each current artifact is linked at `dist/<stamped-name>`, backed by `dist/v<version>/<stamped-name>`. Native toolchains retain internal paths. The controller hard-links their files without copying finished packages. Native outputs and dist must be on the same filesystem. Symbols and web archives are written directly to the version directory. Manifests include hashes, byte counts, revision, working-tree flag and pending acceptance. Preserve the version directories. Windows standalone EXE and NSIS setup are not Store-signed. The current EnZIME matrix excludes macOS and MSIX.

For a hosted build, retain the artifacts before GitHub expires them. Extract each platform inventory and its files into the same root version directory in a checkout at the stamped commit. Put the separately downloaded APK alongside them. Run `bash build_all.sh --accept evidence.json`. It checks all four manifests, recreates missing current links for intact files and rejects conflicting files. The evidence JSON has top-level `version`, `revision` and one object each for `installation`, `functionality`, `purchase`, and `deployment`. Each object requires `passed` set to true, a relative `file` and its `sha256`. Store evidence outside the public repo. Retain device captures, rubric results, redacted payment confirmation and entitlement, and live version checks. Review the actual evidence before declaring success. The command cannot prove the truth of an attestation or publish anything.

## Validation record · 2026-12-20

Exercised the release controller in isolated master repositories with local Git remotes using the product version surfaces. Sequential fresh stamps advanced the minor and Play code, pushed the scoped metadata and refused reuse on a GitHub retry. Missing credentials produced a failed Android receipt without starting a compiler. Missing manifests prevented acceptance. GitHub workflow files passed actionlint 1.7.7. No new production stamp was consumed.

The existing EnZIME 1.29.08988 ARM64 signed APK and AAB passed the artifact checks for application ID, version, non-debuggable APK, 16 KiB ZIP alignment, signatures and matching ARM64 app payloads. Symbols and current links were produced in isolation. EnZIME Windows MSIX remains outside this workflow pending its Store identity and signing process. Historical build inventories are retained.

Pending: a fresh end-to-end native run on provisioned hosts, device installation, feature checks, a live purchase and entitlement, deployment and acceptance evidence. No production key was uploaded to GitHub. No release was published.
