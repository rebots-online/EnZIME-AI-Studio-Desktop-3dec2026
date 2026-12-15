#!/usr/bin/env node
// CHECKLIST A1-09 acceptance on the built desktop app, through WebDriver (tauri-driver):
// open a book, read an article, attach a note, close, reopen, tap the note, land on the passage.
//
//   tauri-driver --port 4444 &                 (it starts WebKitWebDriver itself)
//   node scripts/accept-desktop-roundtrip.mjs <app binary> <evidence dir> [http://127.0.0.1:4444]
//
// The caller chooses where the app keeps its data (XDG_DATA_HOME and friends) and whether the
// network is reachable; this script only drives the window and records what it saw.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [application, evidenceArg, driver = 'http://127.0.0.1:4444'] = process.argv.slice(2);
if (!application || !evidenceArg) {
  console.error('Usage: accept-desktop-roundtrip.mjs <app binary> <evidence dir> [webdriver url]');
  process.exit(64);
}
const evidence = resolve(evidenceArg);
mkdirSync(evidence, { recursive: true });
const noteText = `Launch check ${new Date().toISOString()}`;
const steps = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function wd(method, path, body) {
  const response = await fetch(driver + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok || data.value?.error) {
    throw new Error(`${method} ${path}: ${data.value?.message ?? response.status}`);
  }
  return data.value;
}

async function open() {
  const value = await wd('POST', '/session', {
    capabilities: { alwaysMatch: { browserName: 'wry', 'tauri:options': { application: resolve(application) } } },
  });
  const id = value.sessionId;
  const run = (script, ...args) => wd('POST', `/session/${id}/execute/sync`, { script, args });
  const session = {
    run,
    text: () => run('return document.body.innerText'),
    async until(label, script, ...args) {
      for (let attempt = 0; attempt < 80; attempt += 1) {
        const result = await run(script, ...args);
        if (result) return result;
        await sleep(250);
      }
      throw new Error(`Timed out waiting for: ${label}`);
    },
    // Clicks the first visible button whose text contains the label.
    click(label) {
      return session.until(`button "${label}"`, `
        const wanted = arguments[0];
        const button = [...document.querySelectorAll('button')].find((b) =>
          b.offsetParent !== null && !b.disabled && b.innerText.replace(/\\s+/g, ' ').includes(wanted));
        if (!button) return false;
        button.scrollIntoView({ block: 'center' });
        button.click();
        return true;`, label);
    },
    async shot(name) {
      const png = await wd('GET', `/session/${id}/screenshot`);
      writeFileSync(join(evidence, name), Buffer.from(png, 'base64'));
    },
    async type(text) {
      const active = await wd('GET', `/session/${id}/element/active`);
      const element = Object.values(active)[0];
      await wd('POST', `/session/${id}/element/${element}/value`, { text });
    },
    close: () => wd('DELETE', `/session/${id}`),
  };
  await session.until('the library to load', `
    const text = document.body.innerText;
    return text.length > 40 && !text.includes('Mounting offline');`);
  return session;
}

function pass(step, detail) {
  steps.push({ step, result: 'pass', detail });
  console.log(`pass  ${step}: ${detail}`);
}

let failure = null;
try {
  // First launch: open the book, read an article, attach a note to a passage.
  let app = await open();
  await app.click('Library');
  await app.click('Open in Reader');
  const title = await app.until('an article heading', `
    const heading = document.querySelector('main h1');
    return heading && document.querySelector('[data-semantic-anchor]') ? heading.innerText.trim() : '';`);
  const paragraphs = await app.run(`return document.querySelectorAll('p[data-semantic-anchor]').length`);
  pass('open a book, read an article', `"${title}", ${paragraphs} passages`);
  await app.shot('1-article-open.png');

  await app.click('Add a note');
  await app.until('the note editor to take focus', `
    return document.activeElement && document.activeElement.isContentEditable;`);
  await app.type(noteText);
  const anchor = await app.run(`
    const editor = document.activeElement;
    editor.blur();
    const card = editor.closest('[data-margin-note-id]');
    return card ? card.getAttribute('data-margin-note-id') : '';`);
  await app.until('the note text on the page', `return document.body.innerText.includes(arguments[0])`, noteText);
  pass('attach a note', `"${noteText}" (note ${anchor || 'id not exposed'})`);
  await app.shot('2-note-attached.png');
  await sleep(1500); // the workspace is written at most once per 120 ms; let it land
  await app.close();
  pass('close', 'window closed, session ended');
  await sleep(1500);

  // Second launch: the note is still there, and tapping it lands on its passage.
  app = await open();
  await app.click('Notes');
  await app.until('the saved note in Notes', `return document.body.innerText.includes(arguments[0])`, noteText);
  pass('reopen', 'the note is listed in Notes after a restart');
  await app.shot('3-notes-after-restart.png');
  await app.click('Jump to passage');
  const landed = await app.until('the passage to be marked in the Reader', `
    const heading = document.querySelector('main h1');
    const marked = document.querySelector('[data-semantic-anchor].ring-2, [data-semantic-anchor].border-primary');
    return heading && marked
      ? { title: heading.innerText.trim(), anchor: marked.getAttribute('data-semantic-anchor'),
          passage: marked.innerText.trim().slice(0, 80) }
      : null;`);
  if (landed.title !== title) throw new Error(`Landed on "${landed.title}", expected "${title}"`);
  pass('tap the note, land on the passage', `${landed.anchor}: "${landed.passage}…"`);
  await app.shot('4-landed-on-passage.png');
  await app.close();
} catch (error) {
  failure = String(error.message ?? error);
  steps.push({ step: 'stopped', result: 'fail', detail: failure });
  console.error(`FAIL  ${failure}`);
}

writeFileSync(join(evidence, 'roundtrip.json'), JSON.stringify({
  check: 'CHECKLIST A1-09 desktop round trip', application: resolve(application),
  finishedAt: new Date().toISOString(), result: failure ? 'fail' : 'pass', steps,
}, null, 2) + '\n');
process.exit(failure ? 1 : 0);
