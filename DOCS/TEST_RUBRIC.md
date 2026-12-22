# Test rubric — EnZIME: Prepper Edition (lite)

```yaml
Build under test:  <slug>-v<MAJOR.MINOR.BUILD> from the GitHub release of that tag
Devices:           one Android phone (arm64), one Windows x64 PC, one Linux x64 PC, one desktop browser
Evidence:          dist/v<VERSION>/rubric-runs/<platform>/ (screencast with a timecode table, or screenshots
                   with a table naming the file for each row)
Rules:             Admin-Manual CC14 (gauntlet on every platform's working artifact), SC4, SC9
```

**Verdict.** SHIP-READY only when every applicable row passes on every platform. Any failed row makes the build
DEFECTIVE. A row that needs a person and has not been run makes it INCOMPLETE—pending-operator. Severity sets how
urgently a failure is fixed; it never waives one. A smoke test is not a substitute for a row.

**Drivers.** AUTO rows run by script (`pnpm test`, `cargo test -p reader --lib`, the release workflow's file
check). OPERATOR rows need a person on the installed build. COND rows apply only where the condition holds.

## Release files

| ID | Requirement | Driver | Steps / PASS criteria | Severity |
| --- | --- | --- | --- | --- |
| REL-01 | Every platform's file carries the app's id, name and version | AUTO | Release workflow "Open and check every file" passes; APK/AAB id `mba.robin.enzimeprepperslite`, deb/rpm version, exe ProductName, web manifest name | Critical |
| REL-02 | Android files are signed with the one shared key | AUTO | Same step: APK and AAB certificate SHA-256 equals `APP_ANDROID_SIGNING_CERT_SHA256` | Critical |
| REL-03 | Each file installs or opens | OPERATOR | Install the APK, run the EXE installer, install the DEB or open the AppImage, open the web zip's `index.html` from a local server; the app's name and lantern icon show | Critical |

## Reading offline

| ID | Requirement | Driver | Steps / PASS criteria | Severity |
| --- | --- | --- | --- | --- |
| READ-01 | First launch with no network shows the bundled starter book | OPERATOR | Airplane mode, fresh install, open the app; the starter book is on the shelf and its first article opens | Critical |
| READ-02 | A downloaded catalogue book opens and its titles can be searched | OPERATOR | Download a small Kiwix book, go offline, search a title that was never opened; it is listed and opens | High |
| READ-03 | Read-aloud works offline after the voice is on the device | OPERATOR | Play one paragraph online once, go offline, restart, play again; it speaks | High |

## Shared storage (desktop and Android)

| ID | Requirement | Driver | Steps / PASS criteria | Severity |
| --- | --- | --- | --- | --- |
| SHARE-01 | Imported and cut-to-size books are in the shared folder | OPERATOR | Import a `.zim`; it appears in `<shared root>/zim/` (Android `/storage/emulated/0/mba.robin/zim/`) | High |
| SHARE-02 | Notes are in the shared folder as one file each | OPERATOR | Write a note, a highlight, a sketch, a photo and a voice note; each is a file in `<shared root>/annotations/notes/` | High |
| SHARE-03 | Two apps use one copy | AUTO + OPERATOR | `cargo test -p reader --lib shared_files` and `pnpm test` pass; then on a device with another of our apps installed, the voice and a shared book are not downloaded a second time | High |
| SHARE-04 | Notes from an earlier version move over and are kept | OPERATOR | Install the previous build, write notes, install this build over it; notes show, the files exist, and the private copy is still in the app's settings | High |
| SHARE-05 | Restart keeps everything | OPERATOR | Close the app fully, reopen offline; books, notes and the exact passage of a note are back | Critical |

## Home and purchases

| ID | Requirement | Driver | Steps / PASS criteria | Severity |
| --- | --- | --- | --- | --- |
| HOME-01 | What's New on first-use and returning Home, with history | OPERATOR | Card shows on Home; the header button has an unread mark and lists the history; no fabricated content | Medium |
| HOME-03 | What's New state survives restart, offline | OPERATOR | Press "Got it", restart offline; the card stays gone and the unread mark is cleared | Medium |
| BUY-01 | No offer or upgrade button when the build has no store key | COND (no store key) | No "Upgrade" or "See Pro Lite" anywhere; a locked feature says Pro Lite can't be bought in this version | High |
| BUY-02 | Purchase and restore work | COND (store key set) | Buy and restore with a test account on each platform that sells | Critical |

## Assistant (chatbot edition only)

| ID | Requirement | Driver | Steps / PASS criteria | Severity |
| --- | --- | --- | --- | --- |
| CHAT-01 | Lite carries no assistant | AUTO | Build lite; no "Ask" screen, and its files hold no assistant or engine code | Critical |
| CHAT-02 | Answers use articles never opened, and notes | OPERATOR | Install a ZIM, open nothing, write a note on the same subject; ask; the answer cites both and each number opens its place | Critical |
| CHAT-03 | Follow-up and return | OPERATOR | Ask, open a source, go back, ask "how long does it keep?"; the conversation is there and the answer fits; restart, still there | High |
| CHAT-04 | Sources that disagree are shown | OPERATOR | Write a note that contradicts the ZIM; ask; "Your sources disagree" names both | Critical |
| CHAT-05 | No answer is said plainly | OPERATOR | Ask something no ZIM or note covers; "Your ZIMs and notes don't answer that." | Critical |
| CHAT-06 | Correct, save, discard | OPERATOR | Correct a draft and save it as a checklist; tick a step; discard another draft; notes hold only the first, and the tick survives a restart | High |
| CHAT-07 | A changed note is pointed out | OPERATOR | Edit a cited note; the saved answer shows then and now and keeps its words; "Write it again" gives a draft; only "Replace my saved answer" changes it | Critical |
| CHAT-08 | On-device answers with no signal | COND (on-device assistant bought) | Fetch the model once, airplane mode, restart, ask; an answer comes and nothing is sent | Critical |
| CHAT-09 | Online answers go straight to the provider | COND (service set up) | Watch the traffic: the question goes to the provider's address only | Critical |
| CHAT-10 | Credit limits hold | COND (service set up) | Buy credit; the key's limit at the provider is 40% of the payment; after spending, the credit shown falls | Critical |

## Attestation

```yaml
Build:        
Platforms run:
Operator:     
Date:         
Verdict:      SHIP-READY | DEFECTIVE | INCOMPLETE—pending-operator
Evidence:     dist/v<VERSION>/rubric-runs/
```
