#!/usr/bin/env python3
"""Folder or zip of Markdown notes in, a flyable knowledge space out.

Each note gets the three forms of the hKG triplet under one index: its verbatim text,
its place in the explicit graph (links and tags), and a vector. Credentials are taken
out of the text before anything is indexed, embedded or written. Prints counts only.

  import_markdown.py SOURCE --out DIR [--embed ollama:MODEL | lexical] [--dims 256]

Preview tooling for the thinking pysanky view; not part of the release build.
"""
import argparse, base64, collections, json, os, posixpath, re, sys, urllib.request, zipfile
from urllib.parse import unquote
import numpy as np

CREDENTIALS = [
    ('private key', re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----')),
    ('aws key', re.compile(r'\b(?:AKIA|ASIA)[0-9A-Z]{16}\b')),
    ('github token', re.compile(r'\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b')),
    ('sk- key', re.compile(r'\bsk-[A-Za-z0-9_-]{20,}')),
    ('jwt', re.compile(r'\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}(?:\.[A-Za-z0-9_-]+)?')),
    ('slack token', re.compile(r'\bxox[baprs]-[A-Za-z0-9-]{10,}')),
    ('google key', re.compile(r'\bAIza[0-9A-Za-z_-]{30,}')),
    ('url with password', re.compile(r'\b[a-z][a-z0-9+.-]*://[^\s/:@]+:[^\s/@]+@')),
    ('named secret', re.compile(r'(?i)\b((?:[a-z0-9_]*(?:password|passwd|secret|api[_-]?key|token|private[_-]?key|credential)[a-z0-9_]*)["\']?\s*[:=]\s*)(?:"[^"\n]{6,}"|\'[^\'\n]{6,}\'|`[^`\n]{6,}`|[^\s"\'`,;]{6,})')),
    ('long random string', re.compile(r'(?<![A-Za-z0-9/+_-])(?=[A-Za-z0-9/+_-]*[0-9])(?=[A-Za-z0-9/+_-]*[a-z])(?=[A-Za-z0-9/+_-]*[A-Z])[A-Za-z0-9/+_-]{40,}(?![A-Za-z0-9/+_-])')),
]


def scrub(text, counts):
    """Replaces anything that looks like a credential. Counts what was removed, by kind."""
    for kind, pattern in CREDENTIALS:
        def swap(match, kind=kind):
            if kind == 'long random string' and ('/' in match.group(0)[:8] or match.group(0).startswith('http')):
                return match.group(0)
            counts[kind] += 1
            return (match.group(1) if kind == 'named secret' else '') + '[removed]'
        text = pattern.sub(swap, text)
    return text


def read_notes(source):
    if os.path.isdir(source):
        for root, _, files in os.walk(source):
            for name in sorted(files):
                if name.lower().endswith('.md'):
                    with open(os.path.join(root, name), encoding='utf-8', errors='replace') as fh:
                        yield os.path.relpath(os.path.join(root, name), source), fh.read()
    else:
        with zipfile.ZipFile(source) as z:
            for info in z.infolist():
                if info.filename.lower().endswith('.md'):
                    # Same line endings as the folder reader, whose text mode turns CRLF and CR into LF.
                    yield info.filename, z.read(info).decode('utf-8', 'replace').replace('\r\n', '\n').replace('\r', '\n')


def parse(path, raw):
    title, tags, created, body = os.path.splitext(os.path.basename(path))[0], [], '', raw
    if re.match(r'---[ \t]*\n[A-Za-z_][\w-]*:', raw):
        end = raw.find('\n---', 3)
        if end > 0:
            front, body = raw[3:end], raw[end + 4:]
            m = re.search(r'^title:\s*(.*)$', front, re.M)
            if m and m.group(1).strip().strip('"\''):
                title = m.group(1).strip().strip('"\'')
            m = re.search(r'^tags:(.*(?:\n[ \t]+.*)*)', front, re.M)
            if m:
                block = m.group(1)
                found = re.findall(r'^\s*-\s*(.+)$', block, re.M) or block.strip().strip('[]').split(',')
                tags = [t.strip().strip('"\'') for t in found if t.strip().strip('"\'')]
            m = re.search(r'^createdAt:\s*(.*)$', front, re.M)
            created = m.group(1).strip() if m else ''
    return {'path': path, 'stem': os.path.splitext(os.path.basename(path))[0], 'title': title, 'tags': tags, 'created': created, 'body': body.strip()}


def embed_ollama(texts, model, dims, host):
    rows = []
    for at in range(0, len(texts), 32):
        req = urllib.request.Request(host + '/api/embed', json.dumps({'model': model, 'input': texts[at:at + 32], 'truncate': True}).encode(), {'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=600) as res:
            rows.extend(json.load(res)['embeddings'])
        print(f'  embedded {min(at + 32, len(texts))} of {len(texts)}', flush=True)
    return np.asarray(rows, dtype=np.float32)[:, :dims]


def embed_lexical(texts, dims):
    """Stand-in when no model is at hand: TF-IDF reduced by SVD. Wording, not meaning."""
    docs = [collections.Counter(re.findall(r'[a-z][a-z-]{2,}', t.lower())) for t in texts]
    df = collections.Counter(w for d in docs for w in d)
    vocab = {w: i for i, w in enumerate([w for w, c in df.most_common(6000) if 1 < c < len(texts) * 0.5])}
    m = np.zeros((len(texts), max(1, len(vocab))), dtype=np.float32)
    for r, d in enumerate(docs):
        for w, c in d.items():
            if w in vocab:
                m[r, vocab[w]] = (1 + np.log(c)) * np.log(len(texts) / df[w])
    u, s, _ = np.linalg.svd(m, full_matrices=False)
    k = min(dims, len(s))
    return (u[:, :k] * s[:k]).astype(np.float32)


def nearest(vectors, k):
    idx = np.zeros((len(vectors), k), dtype=np.int32)
    sim = np.zeros((len(vectors), k), dtype=np.float32)
    if k == 0: return idx, sim
    for at in range(0, len(vectors), 1024):
        scores = vectors[at:at + 1024] @ vectors.T
        scores[np.arange(len(scores)), np.arange(at, at + len(scores))] = -2
        top = np.argpartition(-scores, k - 1, axis=1)[:, :k]
        order = np.argsort(-np.take_along_axis(scores, top, 1), axis=1)
        idx[at:at + 1024] = np.take_along_axis(top, order, 1)
        sim[at:at + 1024] = np.take_along_axis(scores, idx[at:at + 1024], 1)
    return idx, sim


def lay_out(vectors, idx, sim, steps=400):
    """Three-dimensional positions: neighbours by meaning pull together, random others push apart."""
    rng = np.random.default_rng(20261226)
    centred = vectors - vectors.mean(0)
    _, _, vt = np.linalg.svd(centred[rng.choice(len(vectors), min(len(vectors), 2000), replace=False)], full_matrices=False)
    pos = centred @ vt[:3].T
    lay_out.axes = centred @ vt[:12].T
    if pos.shape[1] < 3: pos = np.hstack([pos, np.zeros((len(pos), 3 - pos.shape[1]), dtype=pos.dtype)])
    if pos.std() < 1e-6: pos = rng.normal(size=pos.shape).astype(np.float32)
    pos = pos / (pos.std() + 1e-9) * 10
    n, k = idx.shape
    if k == 0: return pos - pos.mean(0)
    weight = np.clip(sim, 0.05, 1)[:, :, None]
    for step in range(steps):
        rate = 0.25 * (1 - step / steps) + 0.02
        delta = pos[idx] - pos[:, None, :]
        pull = (delta * weight).sum(1) * 0.12
        back = np.zeros_like(pos)
        np.add.at(back, idx.reshape(-1), (-delta * weight).reshape(-1, 3) * 0.12)
        others = rng.integers(0, n, size=(n, 12))
        away = pos[:, None, :] - pos[others]
        dist2 = (away ** 2).sum(2, keepdims=True) + 0.5
        push = (away / dist2).sum(1) * 2.2
        pos += np.clip(pull + back + push, -4, 4) * rate
    pos -= pos.mean(0)
    near = np.linalg.norm(pos[idx[:, 0]] - pos, axis=1).mean() + 1e-9
    return pos * (55 / near)


def kmeans(vectors, k, rounds=25):
    rng = np.random.default_rng(7)
    k = max(1, min(k, len(vectors)))
    centres = vectors[rng.choice(len(vectors), k, replace=False)].copy()
    for _ in range(rounds):
        label = np.argmax(vectors @ centres.T, axis=1)
        for c in range(k):
            members = vectors[label == c]
            if len(members):
                centres[c] = members.mean(0) / (np.linalg.norm(members.mean(0)) + 1e-9)
    return np.argmax(vectors @ centres.T, axis=1)


STOP = set('the and for with from that this are was not you your how what why into about using use via new can has have its our out all one two more most'.split())


def name_regions(label, notes, pos, depth):
    regions = []
    for c in sorted(set(label.tolist())):
        members = np.flatnonzero(label == c)
        tags = collections.Counter('/'.join(t.split('/')[:depth]).strip() for i in members for t in notes[i]['tags'][:1])
        words = collections.Counter(w for i in members for w in set(re.findall(r'[A-Za-z][A-Za-z-]{3,}', notes[i]['title'])) if w.lower() not in STOP)
        tag, tag_n = (tags.most_common(1) or [('', 0)])[0]
        name = tag if tag and tag_n >= len(members) * 0.3 else ' · '.join(w for w, _ in words.most_common(2)) or tag or 'Untitled'
        regions.append({'name': name, 'count': int(len(members)), 'at': [round(float(v), 1) for v in pos[members].mean(0)]})
    return regions


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('source'); ap.add_argument('--out', required=True)
    ap.add_argument('--embed', default='lexical'); ap.add_argument('--dims', type=int, default=256)
    ap.add_argument('--ollama', default='http://127.0.0.1:11434'); ap.add_argument('--name', default='Imported library')
    args = ap.parse_args()

    removed = collections.Counter()
    notes = []
    for path, raw in read_notes(args.source):
        note = parse(path, raw)
        before = sum(removed.values())
        note['body'] = scrub(note['body'], removed)
        note['title'] = scrub(note['title'], removed)
        note['tags'] = [scrub(t, removed) for t in note['tags']]
        note['scrubbed'] = sum(removed.values()) > before
        notes.append(note)
    print(f'notes read: {len(notes)}')
    print(f'credentials removed before indexing: {sum(removed.values())} in {sum(n["scrubbed"] for n in notes)} notes, by kind: {dict(removed)}')

    by_name, by_path = {}, {}
    for i, n in enumerate(notes):
        by_name.setdefault(n['title'].lower(), i); by_name.setdefault(n['stem'].lower(), i)
        by_path[os.path.splitext(n['path'].replace(os.sep, '/'))[0].lower()] = i

    def find(target, source):
        target = target.strip().replace('\\', '/')
        if target.lower().endswith('.md'): target = target[:-3]
        here = posixpath.normpath(posixpath.join(posixpath.dirname(source.replace(os.sep, '/')), target)).lower()
        for key in (here, target.lower().lstrip('/')):
            if key in by_path: return by_path[key]
        # A folder-qualified target that matches no path is missing; a same-named note elsewhere is not it.
        return by_name.get(target.lower())

    # link_targets[i] maps each link as written in note i ('w:' wikilink target, 'm:' Markdown
    # href path) to the note it resolves to, so a later step never has to resolve it again.
    links, unresolved, link_targets = set(), 0, []
    for i, n in enumerate(notes):
        written = [('w:' + t, t) for t in re.findall(r'\[\[([^\]|#]+)', n['body'])]
        written += [('m:' + t, unquote(t)) for t in re.findall(r'\]\((?![a-z][a-z0-9+.-]*:)([^)#\s]+\.md)(?:#[^)]*)?\)', n['body'], re.I)]
        resolved = {}
        for key, target in written:
            j = find(target, n['path'])
            if j is None: unresolved += 1
            else:
                resolved[key] = j
                if j != i: links.add((min(i, j), max(i, j)))
        link_targets.append(resolved)
    links = sorted(links)
    tag_names = sorted({t for n in notes for t in n['tags']})
    print(f'explicit structure: {len(links)} links between notes ({unresolved} link targets not in the export), {len(tag_names)} distinct tags')

    texts = [(n['title'] + '\n' + n['body'])[:2000] for n in notes]
    if args.embed.startswith('ollama:'):
        vectors = embed_ollama(texts, args.embed.split(':', 1)[1], args.dims, args.ollama); how = args.embed
    else:
        vectors = embed_lexical(texts, args.dims); how = 'lexical stand-in (TF-IDF, SVD): wording, not meaning'
    vectors /= np.linalg.norm(vectors, axis=1, keepdims=True) + 1e-9
    print(f'vectors: {vectors.shape[0]} x {vectors.shape[1]} by {how}')

    if not notes: sys.exit('no Markdown notes found in the source')
    idx, sim = nearest(vectors, max(0, min(12, len(notes) - 1)))
    pos = lay_out(vectors, idx, sim)
    coarse = kmeans(vectors, max(4, round(len(notes) ** 0.5 / 5)))
    fine = kmeans(vectors, max(8, round(len(notes) ** 0.5)))
    tops = sorted({(n['tags'][0].split('/')[0].strip() if n['tags'] else '') for n in notes})
    space = {
        'name': args.name, 'embedding': how, 'dims': int(vectors.shape[1]),
        'titles': [n['title'] for n in notes], 'tags': [n['tags'] for n in notes],
        'groups': tops, 'group': [tops.index(n['tags'][0].split('/')[0].strip() if n['tags'] else '') for n in notes],
        'pos': [round(float(v), 1) for v in pos.reshape(-1)],
        'knn': idx.reshape(-1).tolist(), 'knnSim': [round(float(v), 3) for v in sim.reshape(-1)], 'k': int(idx.shape[1]),
        'links': [v for pair in links for v in pair], 'linkTargets': link_targets,
        'vectors': base64.b64encode(np.clip(np.round(vectors * 127), -127, 127).astype(np.int8).tobytes()).decode(),
        'axes': [round(float(v), 3) for v in lay_out.axes.reshape(-1)], 'axesDims': int(lay_out.axes.shape[1]),
        'regions': [name_regions(coarse, notes, pos, 1), name_regions(fine, notes, pos, 3)],
        'texts': [n['body'] for n in notes],
    }
    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, 'space-data.js'), 'w', encoding='utf-8') as fh:
        fh.write('window.SPACE = ' + json.dumps(space, ensure_ascii=False).replace('</', '<\\/') + ';\n')
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, 'viewer.html'), encoding='utf-8') as src, open(os.path.join(args.out, 'index.html'), 'w', encoding='utf-8') as dst:
        dst.write(src.read())
    print(f'regions: {len(space["regions"][0])} wide, {len(space["regions"][1])} close')
    print(f'written: {os.path.join(args.out, "index.html")} and space-data.js ({os.path.getsize(os.path.join(args.out, "space-data.js")) // 1024} KB)')


if __name__ == '__main__':
    sys.exit(main())
