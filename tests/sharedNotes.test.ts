// Fast checks for notes in the shared folder: two apps, restart and offline.
// Run: pnpm test
import assert from 'node:assert/strict';
import test from 'node:test';
import type { SharedNoteRecord } from '../src/platform/ports';
import type { AnchoredNote } from '../src/types/enzime';
import {
  changesSince,
  copiedIntact,
  deletedRecord,
  liveNotes,
  noteRecord,
  notYetShared,
  snapshot,
} from '../src/lib/sharedNotes';

const note = (id: string, text: string): AnchoredNote =>
  ({
    id,
    zimId: 'field.zim',
    articleId: 'field.zim::a',
    articleTitle: 'A',
    semanticAnchor: 'p1',
    semanticLabel: 'First paragraph',
    badges: [],
    kind: 'type',
    htmlContent: text,
    updatedAt: '10:00',
  }) as AnchoredNote;

/** A shared folder: newest record per id wins, like the shell's note_put. */
class Folder {
  records = new Map<string, SharedNoteRecord>();
  reachable = true;
  async list() {
    if (!this.reachable) throw new Error('shared_storage_access_required');
    return [...this.records.values()];
  }
  async put(id: string, r: SharedNoteRecord) {
    if (!this.reachable) throw new Error('shared_storage_access_required');
    const have = this.records.get(id);
    if (have && have.savedAt > r.savedAt) return false;
    this.records.set(id, r);
    return true;
  }
}

test('notes kept privately by an earlier version are copied and checked, originals untouched', async () => {
  const folder = new Folder();
  const privateNotes = [note('n1', 'water'), note('n2', 'wound')];
  const missing = notYetShared(privateNotes, await folder.list());
  assert.equal(missing.length, 2);
  for (const n of missing) await folder.put(n.id, noteRecord(n, 'app.one', '2026-12-22T10:00:00Z'));
  assert.ok(copiedIntact(missing, await folder.list()));
  assert.equal(privateNotes.length, 2);
});

test('two apps: a note one app writes, the other reads; a deletion does not come back', async () => {
  const folder = new Folder();
  await folder.put('n1', noteRecord(note('n1', 'from app one'), 'app.one', '2026-12-22T10:00:00Z'));
  const seenByTwo = liveNotes(await folder.list());
  assert.deepEqual(seenByTwo.map((n) => n.htmlContent), ['from app one']);
  await folder.put('n1', deletedRecord('n1', 'app.two', '2026-12-22T11:00:00Z'));
  // App one still holds the old copy privately; it is known in the folder, so it is not pushed back.
  assert.equal(notYetShared([note('n1', 'from app one')], await folder.list()).length, 0);
  assert.equal(liveNotes(await folder.list()).length, 0);
  // An older write from app one cannot overwrite the newer deletion.
  assert.equal(await folder.put('n1', noteRecord(note('n1', 'stale'), 'app.one', '2026-12-22T10:30:00Z')), false);
});

test('edits and deletions since the last sync are found', () => {
  const before = snapshot([note('n1', 'a'), note('n2', 'b')]);
  const { changed, removed } = changesSince(before, [note('n1', 'a edited'), note('n3', 'c')]);
  assert.deepEqual(changed.map((n) => n.id), ['n1', 'n3']);
  assert.deepEqual(removed, ['n2']);
});

test('restart: the folder is read back as it was left', async () => {
  const folder = new Folder();
  await folder.put('n1', noteRecord(note('n1', 'kept'), 'app.one', '2026-12-22T10:00:00Z'));
  const afterRestart = liveNotes(await folder.list());
  assert.deepEqual(snapshot(afterRestart), snapshot([note('n1', 'kept')]));
});

test('offline or no file access: the folder is out of reach and nothing is lost', async () => {
  const folder = new Folder();
  folder.reachable = false;
  await assert.rejects(folder.list());
  // The app keeps the note privately; once the folder is back it is copied over.
  folder.reachable = true;
  const pending = notYetShared([note('n9', 'written offline')], await folder.list());
  assert.deepEqual(pending.map((n) => n.id), ['n9']);
});
