# EnZIME design

How the interface is put together, what it is like, and how that was checked. One layout, twenty themes, phone first.

Checked against `master` on 2026-12-09. Per-theme detail is in [`THEMES/`](THEMES/README.md). What the interface needs from each shell is in [`UI_BACKEND_SEAMS.md`](UI_BACKEND_SEAMS.md). Plans and purchases are in [`ENTITLEMENTS.md`](ENTITLEMENTS.md).

## At a glance

```
                ┌────────────── one layout ──────────────┐
  phone  <768   │ top bar · content · 4-tab bottom bar   │
  tablet 768+   │ top bar · wider content · bottom bar   │
  desktop 1024+ │ sidebar · breadcrumbs · content        │
                └───────────────────┬────────────────────┘
                                    │ colour, type, material come from
                                    ▼
                 theme tokens (CSS variables on <html>)
                 20 themes × light / dark  =  40 looks
```

1. The phone is where this is used. Phone, large phone and tablet are designed first; desktop is the same screens with a sidebar.
2. Every screen is built from theme tokens. No screen carries its own colours.
3. A theme changes colour, type, corner, border, shadow and blur. It never changes where things are.
4. Words on screen are for the person holding the phone: sentence case, plain, and true of the build in their hand.

## Screens

| Code | Screen | Reached from |
| --- | --- | --- |
| X01 | Home | Home tab |
| R01 | Library | Library tab |
| R02 | Get offline books | Library, Home |
| R03 | Open a file | Library, menu |
| R04 | Search all books | search button |
| R05 | Reader | Read tab |
| R06 | Notes and highlights | Reader, menu |
| R08 | Bookmarks | menu |
| D01 | DynDon: fit to storage | Storage tab |
| D07 | Where books are kept | menu |
| D08 | Build a book from chosen topics | DynDon, menu |
| T01 | Themes | theme button, Preferences |
| X02 | Offline check | menu |
| S01 | Preferences | menu |
| S03 | Help | menu |
| O01 | Ask across books | hidden unless `VITE_ENABLE_SYNTHESIS_CHATBOT` is on |
| n/a | Pro Lite (dialog) | any Pro Lite button |

Routing has no library. `route` lives in `src/context/EnzimeContext.tsx`; `src/App.tsx` switches on it; `navigate()` mirrors each change into browser history, so the phone's back button walks back through screens.

## Layout

- **Phone:** top bar (logo, theme button, search, menu) and a fixed bottom bar with four tabs: Home, Library, Read, Storage. The bottom bar is 90% opaque with a blur behind it, so glass themes never show page text through it.
- **Tablet:** the same, with content allowed to widen and card grids going to two columns.
- **Desktop (1024px and up):** the bottom bar gives way to a sidebar and breadcrumbs.
- **Touch size:** under `@media (pointer: coarse)` every button, select and text field is at least 44px tall (`src/index.css`). Small round swatches keep their look and gain an invisible larger hit area.
- **Long screens fold on phones.** DynDon is four steps below desktop width (Room, Keep, Topics, Result). Preferences folds into four groups (Look, Text size, Space for books, Reading aloud). On desktop both show everything at once.
- **Dialogs** scroll inside themselves and never squash their contents.

## Themes

Twenty themes in six groups by use. Each has a light and a dark mode, and each mode is designed, not inverted.

| Group | Themes |
| --- | --- |
| Everyday | Daybreak, Daylight Crisp, Midnight Vault, Terra |
| Night and field | Tactical, Night Vision Red |
| Long reading | Archival Parchment, Starched Collar, Kinetic Editorial |
| Touch and glass | Tactile Skeuomorphic, Soft Neumorphic, Frosted Glassmorphic, Fluent Acrylic |
| Loud | Candy, Neo-Brutalist, Architect |
| Seasons | Winter Hearth, Spring Meadow, Midnight Lantern, Harvest Ember |

Daybreak is what a first run wears.

### How a theme reaches the screen

```
BUILTIN_THEMES (src/lib/themes.ts)
      │ resolveThemeById(id, customThemes, 'light' | 'dark' | 'auto')
      ▼
adaptThemePolarity      gives the theme its other mode
      ▼
ensureReadableColors    moves text, outline and accents until they read
      ▼
applyThemeToDocument    writes ~60 CSS variables + material classes on <html>
      ▼
Tailwind utilities (bg-surface-container, text-on-surface, ...) read them
```

People can also make their own theme, save it as a file, or pass it on as a link or a share code (Themes screen). Imported themes go through the same readability step.

### Tokens

| Token family | Used for |
| --- | --- |
| `background`, `surface-container-lowest … highest` | page and card layers |
| `on-surface`, `on-surface-variant`, `outline` | text, quieter text, captions and hairlines |
| `primary`, `on-primary`, `primary-container`, `on-primary-container` | anything you can press |
| `secondary(-container)`, `tertiary(-container)`, `success-container` | selected cards, cautions, done states |
| `error`, `error-container` | failures |
| radius, border width, shadow strength, blur, texture | the theme's material |
| display, body, editorial and mono fonts | headings, interface, article text, numbers |

Sketch pads, the DynDon ring and every checkbox read these tokens too, so nothing keeps a fixed colour when the theme changes. The four highlighter colours (yellow, cyan, amber, rose) are the exception on purpose: a highlight keeps its colour in every theme.

### Readability floor

Applied in code to every theme and mode, built-in or imported:

| What | Floor | Where it is enforced |
| --- | --- | --- |
| Body text on the page | 7:1 | `ensureReadableColors` |
| Quieter text, outline-coloured captions, accent-coloured labels, on all five surface layers | 4.5:1 | `ensureReadableColors` |
| Label on a filled button | 4.5:1; the fill moves if neither black nor white can reach it | `nudgeFillToContrast` |
| Accent and quiet text on tinted cards | 4.5:1; the tint moves | `applyThemeToDocument` |

## How it was checked

A script drives the built app through every screen in the table above plus the Pro Lite dialog, in all 20 themes, light and dark, at 360, 820 and 1280 pixels wide: 1,920 states. In each state it measures every visible run of text against the colour behind it and checks the page for sideways scroll.

| Check | Result on `master` |
| --- | --- |
| Text below 4.5:1 on a solid background | none in 1,920 states |
| Sideways scroll | none in 1,920 states |
| Same two checks repeated at 360 wide after the last wording changes | none in 640 states |
| Looked at by eye, every theme and mode, at 360 wide | Home, Library, Reader, DynDon, Get books, Search, Notes, Themes, Preferences, Build a book, Pro Lite dialog (as small contact-sheet images, enough to catch breakage, not fine detail) |
| Not looked at by eye in every theme | Open a file, Bookmarks, Where books are kept, Offline check, Help; and every screen at tablet and desktop widths, where only the script and a few Daybreak images stand behind the result |

What the script cannot judge, and nobody has yet:

- About one text run in six sits on a see-through or gradient backing (glass themes, the tab bar). The script skips those; they were judged by eye on the contact sheets only.
- It runs in desktop Chromium at phone sizes. No real phone, no Android WebView, no screen reader, no large system font setting.
- A first run holds one small bundled book. Screens were not checked with a full library, long titles, or a 90 GiB Wikipedia.

## Words

What the interface sounds like:

- It says what a thing is for, in the reader's words. "Get offline books", "Open downloaded book", "Read it".
- It states what it does as plain fact and leaves the reader to judge. There are no badges or lines saying a thing is trusted, verified or safe.
- When something fails it says what happened and what to do next. "The connection dropped during the download."
- Nothing on screen refers to how or when the app was built.
- Prices come from the store at the moment of sale. No amount is written into the app, and there are no discount labels, countdowns or struck-through prices.
- Safety steps in books are shown as written.
- DynDon is the name of the fit-to-storage feature and stays as it is.

## Icons

Material Symbols, outlined. Objects and geometric shapes; no people, faces or animals.

## Not built here

Designed in the prototype, absent from the app: drills and the reward loop, the Natally host, the three-step in-app Field Kit flow, earthquake alerts. See [`HANDOFF.md`](HANDOFF.md).
