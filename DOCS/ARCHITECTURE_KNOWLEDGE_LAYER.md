# EnZIME — Knowledge Layer Architecture (`DOCS/ARCHITECTURE_KNOWLEDGE_LAYER.md`)

Date 2026-12-24 | Branch master | Roadmap: Phase 1b rows "ZIMs that carry their own search index", "Knowledge Pysanky
6-DOF navigator", "Improvise mode" | Checklist: none yet.

**Status: proposed, not in force.** This document describes work that comes after launch. It does not change
`DOCS/ARCHITECTURE.md`, so the launch build and its rubric (`DOCS/TEST_RUBRIC.md`) are unaffected. Adopting it means
folding it into `DOCS/ARCHITECTURE.md`, re-forming the rubric against the result, and only then writing
`CHECKLIST.md` rows and code.

It has three kinds of statement, and each is marked:

- **Decided** — the owner said it; the date is given.
- **Exists** — it is in the repository today; the file is named.
- **Proposed** — a concrete default written here so the design is complete. Each one is listed in section 9 for the
  owner to confirm or change. None is a placeholder: every proposed name, format and rule is specific enough to build.

---

## 1. What this adds, in one paragraph

A ZIM can carry a **knowledge bundle**: its text cut into passages, one or more sets of embeddings (one set per
embedding model), and a graph of triples that state how passages and concepts relate. The bundle can sit inside the
ZIM, in a sidecar file beside it, or both (decided 2026-12-24); the author chooses in the creator studio. A ZIM with no
bundle works exactly as it does today (decided 2026-12-22). The bundle feeds four things: related passages in the
reader, the Knowledge Pysanky navigator with relatedness figures in its HUD, the assistant's retrieval, and Improvise
mode. EnZIME can also take in a ZIM made elsewhere and rewrite it with a bundle inside (decided 2026-12-24).

---

## 2. Whole system, with the new parts marked

Solid boxes exist today. Boxes whose label starts with `NEW` are added by this document.

```mermaid
flowchart TB
  subgraph UI["Interface (React, Vite, Tailwind)"]
    Home["Home, Library, DynDon, Theme Studio"]
    Reader["Reader and anchored notes"]
    Assistant["Assistant (chatbot edition)"]
    Editor["ZimEditor (basic article editor)"]
    Studio["NEW Creator Studio: thinkspace editor, knowledge panel"]
    Nav["NEW Knowledge Pysanky navigator (6-DOF, HUD figures)"]
    Related["NEW Related passages panel"]
    Improvise["NEW Improvise mode (camera scan, found items, plan)"]
  end

  subgraph Core["Shared TypeScript core (src/lib, src/chat)"]
    ZimBin["zimBinary.ts: build and parse a ZIM"]
    Store["storageDb.ts: HTML to blocks with stable anchors"]
    ZimEdit["zimEdit.ts: edited and derived ZIMs"]
    Retr["chat/retrieval.ts: keyword search over ZIMs and notes"]
    Engine["chat engines: hosted, on-device, passages"]
    Know["NEW src/knowledge: bundle codec, resolver, similarity, parallax, graph"]
    Embed["NEW src/knowledge/embedder.ts: embedding model runner"]
    Vision["NEW src/improvise: detector and item list"]
  end

  subgraph Ports["Platform ports (src/platform/ports.ts)"]
    Books["BookStorePort"]
    Lib["LibraryPort"]
    KV["KeyValuePort"]
    Models["LocalModelPort"]
    KPort["NEW KnowledgePort: sidecar files, native bundle read"]
    Cap["CapturePort"]
  end

  subgraph Shells["Shells"]
    Browser["Browser and PWA: IndexedDB"]
    Tauri["Tauri 2: Android, Windows, Linux"]
  end

  subgraph Disk["On the device"]
    Zim[("ZIM file")]
    Inside[("NEW bundle entries inside the ZIM")]
    Side[("NEW sidecar file beside the ZIM")]
    Notes[("Notes")]
    Gguf[("Model files in shared storage")]
  end

  Reader --> Store
  Reader --> Related
  Reader --> Nav
  Editor --> ZimEdit
  Studio --> ZimEdit
  Studio --> Know
  Studio --> Embed
  Assistant --> Retr
  Assistant --> Engine
  Improvise --> Vision
  Improvise --> Engine
  Related --> Know
  Nav --> Know
  Retr --> Know
  Know --> ZimBin
  Know --> KPort
  Embed --> Models
  Vision --> Cap
  Vision --> Models
  ZimEdit --> ZimBin
  Store --> ZimBin
  ZimBin --> Books
  Retr --> Lib
  Books --> Browser
  Books --> Tauri
  Lib --> Tauri
  KPort --> Browser
  KPort --> Tauri
  Models --> Tauri
  Tauri --> Zim
  Tauri --> Side
  Tauri --> Gguf
  Tauri --> Notes
  Browser --> Zim
  Zim --- Inside
```

---

## 3. The knowledge bundle

### 3.1 What is in it

```mermaid
classDiagram
  class KnowledgeManifest {
    format : "mba.robin.enzime.knowledge.v1"
    zimUuid : string
    zimSha256 : string or null
    builtAtIso : string
    builtBy : string
    passageCount : number
    sets : EmbeddingSetInfo[]
    hasTriples : boolean
  }
  class Passage {
    id : string
    articleUrl : string
    anchor : string
    fingerprint : string
    kind : paragraph, heading, caution, diagram
    chars : number
  }
  class EmbeddingSetInfo {
    setId : string
    modelId : string
    modelRevision : string
    dims : number
    quantization : "int8"
    scale : number
    normalized : true
    file : string
  }
  class VectorFile {
    rows : passageCount
    bytesPerRow : dims
    order : same as passages
  }
  class Triple {
    s : string
    p : Predicate
    o : string
    passage : string or null
    by : author or model
    confidence : number
  }
  class Predicate {
    <<enumeration>>
    limits
    substitutes_for
    is_a
    part_of
    causes
    prevents
    requires
    contradicts
    see_also
  }
  KnowledgeManifest "1" --> "many" EmbeddingSetInfo
  KnowledgeManifest "1" --> "many" Passage
  EmbeddingSetInfo "1" --> "1" VectorFile
  VectorFile "1" --> "many" Passage : one row each
  Triple --> Predicate
  Triple --> Passage : evidence
```

- **Passage** (exists, reused). A passage is one block that `htmlToArticleBlocks` in `src/lib/storageDb.ts` already
  produces: a paragraph, heading, caution box or pictorial. Its `anchor` is the block's `semanticAnchor`
  (`slug::fingerprint`), the same id notes attach to. So a note, a vector and a triple can all point at one passage.
- **Fingerprint** (exists, reused). The anchor's fingerprint is made from the passage's text. If the text changes, the
  fingerprint changes, and the old vector and triples no longer match any passage. That is how stale entries are found
  one at a time without rebuilding everything.
- **Embedding set** (proposed). One set per embedding model. A bundle may hold several. Vectors are 256 numbers each,
  stored as one signed byte per number, already normalised, so similarity is a dot product. Sets from different models
  are never compared with each other.
- **Triple** (proposed). Subject, predicate, object. Subject and object are either a passage id or a concept label
  written `concept:<label>`. `passage` is the passage that supports the triple, when there is one. `by` says whether an
  author wrote it or a model suggested it; model suggestions are shown as such until an author accepts them.

Known limit to fix on adoption: `htmlToArticleBlocks` stops at 60 blocks per article, so a long article's later
passages have no anchor today. Section 9 lists this.

### 3.2 Where it is stored

The same four kinds of entry are used in both places, so one codec reads and writes both.

| Entry path | Type | Content |
| :--- | :--- | :--- |
| `enzime/knowledge.json` | `application/vnd.enzime.knowledge+json` | `KnowledgeManifest` |
| `enzime/passages.json` | `application/json` | `Passage[]`, in vector row order |
| `enzime/vec/<setId>.i8` | `application/octet-stream` | `passageCount × dims` signed bytes, row-major |
| `enzime/triples.jsonl` | `application/x-ndjson` | one `Triple` per line |

```mermaid
flowchart LR
  subgraph Z["book.zim"]
    M["M namespace: metadata"]
    C["C namespace: articles and media"]
    X["X namespace: enzime/knowledge.json, passages.json, vec/setA.i8, vec/setB.i8, triples.jsonl"]
  end
  subgraph S["book.zim.knowledge.zim (sidecar)"]
    SM["M namespace: Name, Title, Relation = source zimUuid"]
    SX["X namespace: the same four entry kinds"]
  end
  Z -. "bound by zimUuid and sha256" .-> S
```

- **Inside the ZIM** (decided 2026-12-24 as an option; layout proposed). The entries go in the `X` namespace, which the
  ZIM format keeps for indexes, under the path prefix `enzime/`. Other readers skip entries they do not know. To be
  checked against the openZIM specification before adoption: that readers in use (Kiwix apps, libzim) ignore unknown
  `X` entries, and that they are kept out of title listings and random-article picks.
- **Sidecar** (decided 2026-12-22 as an option; layout proposed). The sidecar is itself a small ZIM, named
  `<zim filename>.knowledge.zim`, holding only metadata and the same `X` entries. Its manifest carries the source ZIM's
  UUID (from the ZIM header) and, when known, its SHA-256. A sidecar whose UUID does not match the ZIM beside it is
  ignored.
- **Both** (decided 2026-12-24). A ZIM may ship with a bundle inside and gain a sidecar later.
- **Which wins** (proposed). Sets are merged by `modelId`. For the same model, the sidecar's set replaces the inside
  one, because it is the later and deliberately added one. Triples are joined, and a sidecar triple replaces an inside
  triple with the same subject, predicate and object.

### 3.3 Building, reading and going stale

```mermaid
sequenceDiagram
  participant A as Author
  participant St as Creator Studio
  participant K as src/knowledge
  participant E as Embedder
  participant W as zimBinary writer
  participant D as Device storage
  A->>St: choose models, triples, and where to store (inside, sidecar, both)
  St->>K: passagesOf(articles)
  K-->>St: Passage[]
  loop each chosen model
    St->>E: embed(passage texts, modelId)
    E-->>St: vectors
    St->>K: quantize(vectors) to int8 set
  end
  A->>St: write, accept or reject triples
  St->>K: encodeBundle(manifest, passages, sets, triples)
  alt inside
    St->>W: buildZimBinary(articles + extra entries)
    W->>D: book.zim
  else sidecar
    St->>W: buildZimBinary(extra entries only)
    W->>D: book.zim.knowledge.zim
  end
```

```mermaid
sequenceDiagram
  participant R as Reader, navigator or assistant
  participant K as src/knowledge resolver
  participant P as KnowledgePort
  participant D as Device storage
  R->>K: openBundle(zimId)
  K->>P: readInside(zimId)
  P->>D: X/enzime entries of the ZIM
  D-->>K: bundle or nothing
  K->>P: readSidecar(zimId)
  P->>D: the sidecar file beside the ZIM
  D-->>K: bundle or nothing
  K->>K: check zimUuid, merge sets by model, drop passages whose fingerprint is gone
  alt no bundle, or no usable set
    K-->>R: none (everything behaves as today)
  else usable
    K-->>R: KnowledgeBundle
  end
```

Going stale:

| Event | What happens to the bundle |
| :--- | :--- |
| An article is edited in the studio | Passages whose fingerprint changed lose their vectors and triples; the studio offers to rebuild just those |
| DynDon trims a ZIM | Passages that were removed are dropped; the rest stay valid, since their fingerprints are unchanged |
| A ZIM is replaced by a newer download | Its UUID differs, so the old sidecar is ignored and reported as out of date |
| The app lacks the model a set was made with | Passage-to-passage uses still work (section 4.1); typed questions fall back to keyword search |

---

## 4. What uses the bundle

### 4.1 What needs a model on the device, and what does not

This decides how much of the feature works on a phone with no embedding model installed.

| Use | Needs stored vectors | Needs the embedding model on the device |
| :--- | :--- | :--- |
| Related passages for the passage being read | yes | no |
| Navigator positions, distances and HUD figures | yes | no |
| Walking the graph of triples | no | no |
| Semantic parallax position against anchors | yes | no |
| Searching by a typed question | yes | yes, to embed the question |
| Embedding the user's own notes | no | yes |
| Building or rebuilding a bundle | no | yes |

### 4.2 Related passages and the assistant

```mermaid
flowchart LR
  Q["Passage being read, or a typed question"] --> H{"Usable set for this ZIM?"}
  H -- no --> KW["Keyword search (chat/retrieval.ts, exists)"]
  H -- yes --> V["Nearest passages by dot product"]
  V --> X["Same model in other installed ZIMs: search them too"]
  X --> T["Attach triples that link the pair"]
  KW --> M["Merge and rank"]
  T --> M
  M --> O["Related passages panel, or numbered sources for the assistant"]
```

- **Cross-library** (decided 2026-12-22 as the selling point of full EnZIME). Passages from different ZIMs are compared
  only when both have a set from the same model.
- **Shown as evidence** (proposed). Each related passage shows the two passages side by side, the similarity figure,
  and the triple that links them when one exists. For safety-related content a suggested analogy is labelled "see
  also" and is never worded as an instruction.
- **The assistant** (exists, extended). `gatherSources` in `src/chat/retrieval.ts` keeps its signature and gains vector
  candidates beside its keyword candidates. With no bundle its results are unchanged.

### 4.3 Knowledge Pysanky navigator

```mermaid
flowchart TB
  B["KnowledgeBundle(s) of the ZIMs in view"] --> L["layout.ts: project vectors to 3 dimensions"]
  B --> G["graph.ts: triples as edges"]
  L --> Scene["Scene: nodes at projected positions"]
  G --> Scene
  Scene --> Fly["Flight: 6-DOF, wheel is forward thrust"]
  Fly --> Ret["Reticle and egg launcher: hold to charge, overcharge glitch"]
  Ret --> HUD["HUD: true similarity to current node, relation name, nearest neighbours"]
  B --> HUD
  Ret --> Open["Open the targeted passage in the reader"]
```

- **Lineage** (decided 2026-12-24). The navigator descends from the ThinkSpace Navigator
  (`VENDORED/rebots-online/EnZIME-v4/VENDOR/knowledge-pysanky/thinkspace-navigatorv1107.tsx`) by way of
  `knowledgepysanky-v102.tsx`. The reticle, the egg launcher and the overcharge glitch are carried over faithfully. The
  egg is the navigator's personality and signature and is not decoration.
- **Where it lives** (decided 2026-11-10, v4 `DOCS/TODO-LEDGER.md`). It is one of two viewer modes for ZIM content,
  switched by a toggle, shown beside the reader or inset in a small window.
- **HUD figures** (decided 2026-12-24). The HUD shows quantitative relatedness. The figure is always the true
  similarity from the vectors, never the on-screen distance, because three dimensions cannot hold the real distances.
- **Projection** (proposed). Positions come from the first three principal components of the vectors in view,
  recomputed when the set of ZIMs in view changes. The projection is a guide; the HUD is the measurement.
- **Semantic parallax** (owner's idea, unproven). "It's just the tension using intersecting vectors from the
  embedding." A passage's position is fixed by where its relations to several other passages cross, which can be
  sharper than any single distance. `parallax.ts` computes a passage's profile against a set of anchor passages.
  Nothing else depends on it until the experiment in section 8 has been run.

### 4.4 Creator Studio

```mermaid
flowchart LR
  subgraph In["Sources"]
    New["A new ZIM"]
    Own["A ZIM made here"]
    Other["A ZIM from elsewhere (for example a reduced-size Wikipedia)"]
  end
  subgraph Studio["Creator Studio"]
    Art["Article editing (ZimEditor, exists)"]
    Think["Thinkspace canvas: concepts and links, drawn"]
    Pic["Pictorials"]
    KP["Knowledge panel: models, triples, placement"]
    Lic["Licence check before rewriting"]
  end
  subgraph Out["Results"]
    Z1["ZIM with bundle inside"]
    Z2["ZIM untouched, plus sidecar"]
    Z3["Both"]
  end
  New --> Art
  Own --> Art
  Other --> Lic --> Art
  Art --> Think
  Art --> Pic
  Think --> KP
  KP --> Z1
  KP --> Z2
  KP --> Z3
```

- **What it is** (decided 2026-12-24; owner: "think Inkscape, but for thinkspaces"). A WYSIWYG editor in which the
  author arranges concepts and links visually and decides what ships where. It belongs with Phase 1's ZIM Authoring
  Studio and extends `src/components/ZimEditor.tsx`.
- **The canvas writes triples** (proposed). A link drawn between two concepts or passages on the canvas is a triple
  with `by: "author"`. The canvas is the editor for `triples.jsonl`.
- **Rewriting a ZIM from elsewhere** (decided 2026-12-24). The result is a new file. It no longer matches the
  original's checksum, and the original's licence terms for modified copies apply. `src/lib/zimLicense.ts` (exists)
  is where that check sits.
- **Large ZIMs** (to design on adoption). `buildZimBinary` and `parseZimBinary` hold the whole file in memory, which
  suits authored ZIMs. Native shells already read large ZIMs without passing them through the web view
  (`LibraryPort`) and already write a resized ZIM for cut-to-size. Rewriting a multi-gigabyte ZIM with a bundle needs
  that native writer to accept added entries; this has not been read in detail and is listed in section 9.

### 4.5 Improvise mode

```mermaid
sequenceDiagram
  participant U as Person
  participant C as Camera (CapturePort)
  participant D as Detector (small, fast)
  participant L as Found-items list
  participant G as Assistant engine (multimodal, on device)
  participant K as Installed ZIMs
  U->>C: slowly scan the room
  loop each frame
    C->>D: frame
    D-->>U: boxes drawn over what it sees
    D->>L: add item if new
  end
  U->>L: remove wrong items, add missed ones
  U->>G: say what is needed
  G->>K: find passages that bear on it
  K-->>G: numbered sources
  G-->>U: steps that use only the listed items, each linked to its source, or a plain "these are not enough"
```

- **What it is** (owner, 2026-12-22 and 2026-12-23). "Point your camera and slowly scan the room, bounding boxes
  appear and instructions how to use only" what was found. Chatbot edition only.
- **Two models** (proposed). A small detector draws boxes while the camera moves; the multimodal model writes the plan
  afterwards from the corrected list.
- **Hard rule** (proposed). The plan may use only listed items and must say so plainly when they are not enough.
- **Open** (roadmap). The shipped name ("MacGyver" is a registered trademark), the models, and how unsafe suggestions
  are kept out. Earlier work is in the owner's "find my sh*" project, whose location is not recorded.

---

## 5. AST — every new module, type and function

Paths are under the repository root. `+` marks a new file, `~` an existing file that changes. Everything under `+` is
proposed; everything under `~` names what exists and what is added.

```text
src/
├─ knowledge/                                   + the bundle and everything computed from it
│  ├─ types.ts                                  +
│  │  ├─ const KNOWLEDGE_FORMAT = 'mba.robin.enzime.knowledge.v1'
│  │  ├─ type Predicate = 'limits' | 'substitutes_for' | 'is_a' | 'part_of' | 'causes'
│  │  │                 | 'prevents' | 'requires' | 'contradicts' | 'see_also'
│  │  ├─ interface Passage { id; articleUrl; anchor; fingerprint; kind; chars }
│  │  ├─ interface EmbeddingSetInfo { setId; modelId; modelRevision; dims; quantization: 'int8';
│  │  │                               scale; normalized: true; file }
│  │  ├─ interface EmbeddingSet { info: EmbeddingSetInfo; rows: Int8Array }
│  │  ├─ interface Triple { s; p: Predicate; o; passage: string | null; by: 'author' | 'model'; confidence }
│  │  ├─ interface KnowledgeManifest { format; zimUuid; zimSha256: string | null; builtAtIso; builtBy;
│  │  │                                passageCount; sets: EmbeddingSetInfo[]; hasTriples }
│  │  ├─ interface KnowledgeBundle { manifest; passages: Passage[]; sets: EmbeddingSet[]; triples: Triple[];
│  │  │                              origin: 'inside' | 'sidecar' | 'merged' }
│  │  ├─ type Placement = 'inside' | 'sidecar' | 'both'
│  │  └─ interface Neighbour { zimId; passageId; similarity; via: Triple[] }
│  ├─ passages.ts                               +
│  │  ├─ passagesOf(articleUrl: string, blocks: ArticleBlock[]): Passage[]
│  │  └─ passageText(block: ArticleBlock): string
│  ├─ codec.ts                                  +
│  │  ├─ const ENTRY = { manifest: 'enzime/knowledge.json', passages: 'enzime/passages.json',
│  │  │                  vectors: (setId) => `enzime/vec/${setId}.i8`, triples: 'enzime/triples.jsonl' }
│  │  ├─ encodeBundle(bundle: KnowledgeBundle): ZimExtraEntry[]
│  │  ├─ decodeBundle(entries: ParsedZimExtraEntry[], origin: 'inside' | 'sidecar'): KnowledgeBundle | null
│  │  ├─ quantize(vectors: Float32Array[], dims: number): { rows: Int8Array; scale: number }
│  │  └─ sidecarFilename(zimFilename: string): string
│  ├─ resolver.ts                               +
│  │  ├─ openBundle(zimId: string, port: KnowledgePort, live: Passage[]): Promise<KnowledgeBundle | null>
│  │  ├─ mergeBundles(inside: KnowledgeBundle | null, sidecar: KnowledgeBundle | null): KnowledgeBundle | null
│  │  ├─ dropStale(bundle: KnowledgeBundle, live: Passage[]): KnowledgeBundle
│  │  └─ usableSets(bundle: KnowledgeBundle, haveModels: string[]): EmbeddingSet[]
│  ├─ similarity.ts                             +
│  │  ├─ similarity(set: EmbeddingSet, a: number, b: number): number            // -1 to 1
│  │  ├─ nearest(set: EmbeddingSet, row: number, k: number): { row: number; similarity: number }[]
│  │  ├─ nearestToVector(set: EmbeddingSet, query: Int8Array, k: number): { row; similarity }[]
│  │  └─ relatedAcross(bundles: Map<string, KnowledgeBundle>, zimId, passageId, k): Neighbour[]
│  ├─ graph.ts                                  +
│  │  ├─ edgesOf(triples: Triple[], node: string): Triple[]
│  │  ├─ linking(triples: Triple[], a: string, b: string): Triple[]
│  │  └─ pathBetween(triples: Triple[], a: string, b: string, maxHops: number): Triple[] | null
│  ├─ parallax.ts                               + unproven; used by nothing until section 8 is run
│  │  ├─ anchorProfile(set: EmbeddingSet, row: number, anchors: number[]): Float32Array
│  │  ├─ parallaxSimilarity(set: EmbeddingSet, a: number, b: number, anchors: number[]): number
│  │  └─ pickAnchors(set: EmbeddingSet, count: number): number[]
│  └─ embedder.ts                               + chatbot edition and studio only; loaded when used
│     ├─ interface EmbeddingModel { modelId; modelRevision; dims; file }
│     ├─ listEmbeddingModels(): EmbeddingModel[]                                // from configuration
│     ├─ ensureEmbeddingModel(model: EmbeddingModel, models: LocalModelPort): Promise<PortResult>
│     └─ embed(texts: string[], model: EmbeddingModel): Promise<Float32Array[]>
│
├─ navigator/                                   + Knowledge Pysanky
│  ├─ layout.ts                                 +
│  │  ├─ interface NodePosition { zimId; passageId; x; y; z }
│  │  └─ projectTo3d(sets: { zimId: string; set: EmbeddingSet }[]): NodePosition[]
│  ├─ hud.ts                                    +
│  │  ├─ interface HudReading { similarity: number; relation: Predicate | null; neighbours: Neighbour[] }
│  │  └─ readHud(bundles, current: { zimId; passageId }, target: { zimId; passageId }): HudReading
│  ├─ flight.ts                                 + 6-DOF camera; wheel is forward thrust
│  ├─ reticle.ts                                + charge, jitter past 2.4 s, overcharge glitch past 3.2 s,
│  │                                              release fires 2 to 4 scattered eggs (carried over as written)
│  ├─ eggs.ts                                   + pysanky and Fabergé variants; launch travels to a node
│  └─ NavigatorView.tsx                         + scene, HUD, "open in reader"
│
├─ studio/                                      + Creator Studio
│  ├─ StudioView.tsx                            + hosts ZimEditor, canvas, pictorials, knowledge panel
│  ├─ ThinkspaceCanvas.tsx                      + concepts and links drawn; a link is a Triple by 'author'
│  ├─ KnowledgePanel.tsx                        + pick models, review model-suggested triples, pick Placement
│  ├─ buildKnowledge.ts                         +
│  │  ├─ buildBundle(req: { zimUuid; articles: ZimArticle[]; models: EmbeddingModel[]; triples: Triple[] },
│  │  │              onProgress): Promise<KnowledgeBundle>
│  │  ├─ rebuildStale(bundle: KnowledgeBundle, articles: ZimArticle[], models): Promise<KnowledgeBundle>
│  │  └─ writeKnowledge(bundle, placement: Placement, target: EditedZimRequest):
│  │                    { zim?: { filename; bytes }; sidecar?: { filename; bytes } }
│  └─ suggestTriples.ts                         + chatbot edition: model proposes triples, each marked by 'model'
│
├─ improvise/                                   + chatbot edition only
│  ├─ types.ts                                  + interface FoundItem { id; label; confidence; box; confirmed }
│  ├─ detector.ts                               + detect(frame: ImageBitmap): Promise<FoundItem[]>
│  ├─ foundItems.ts                             + addIfNew, remove, addByHand, confirmed
│  ├─ plan.ts                                   + planWith(items: FoundItem[], need: string, sources: ChatSource[])
│  │                                              refuses anything outside `items`; says when they are not enough
│  └─ ImproviseView.tsx                         + camera, boxes, list, steps
│
├─ lib/
│  ├─ zimBinary.ts                              ~ exists: buildZimBinary, parseZimBinary, ZimBuildSpec,
│  │  │                                            ParsedZimEntry (namespace and mimeType already exposed)
│  │  ├─ interface ZimExtraEntry { namespace: 'X'; url: string; mimeType: string; bytes: Uint8Array }     (added)
│  │  ├─ ZimBuildSpec.extraEntries?: ZimExtraEntry[]                                                     (added)
│  │  ├─ interface ParsedZimExtraEntry { namespace; url; mimeType; bytes }                               (added)
│  │  ├─ ParsedZimArchive.extraEntries: ParsedZimExtraEntry[]                                            (added)
│  │  └─ ParsedZimHeader.uuid: string                                                                    (added)
│  ├─ zimEdit.ts                                ~ exists: buildEditedZim, EditedZimRequest
│  │  └─ EditedZimRequest.knowledge?: { bundle: KnowledgeBundle; placement: Placement }                  (added)
│  ├─ storageDb.ts                              ~ exists: htmlToArticleBlocks (60-block cap to lift)
│  └─ zimLicense.ts                             ~ exists: gains the check shown before a rewrite
│
├─ chat/
│  └─ retrieval.ts                              ~ exists: gatherSources (same signature)
│     └─ vector candidates added beside keyword candidates when a usable set exists
│
├─ views/
│  └─ ReaderView.tsx                            ~ exists: gains the viewer-mode toggle and related passages
├─ components/
│  ├─ ZimEditor.tsx                             ~ exists: becomes the article-editing part of the studio
│  └─ RelatedPassages.tsx                       + side-by-side passages, figure, linking triple
│
├─ platform/
│  ├─ ports.ts                                  ~ exists: EnzimePlatform
│  │  ├─ interface KnowledgePort {                                                                      (added)
│  │  │     readInside(zimId: string): Promise<ParsedZimExtraEntry[]>;
│  │  │     readSidecar(zimId: string): Promise<Uint8Array | undefined>;
│  │  │     writeSidecar(zimId: string, bytes: Uint8Array): Promise<PortResult>;
│  │  │     removeSidecar(zimId: string): Promise<void>;
│  │  │  }
│  │  └─ EnzimePlatform.knowledge?: KnowledgePort            // absent means "no bundle anywhere"
│  ├─ browser/index.ts                          ~ KnowledgePort over IndexedDB
│  └─ tauri/index.ts                            ~ KnowledgePort over two new commands
│
└─ types/enzime.ts                              ~ RouteId gains the studio, navigator and improvise routes

src-tauri/src/
├─ ipc/knowledge.rs                             + knowledge_read_inside(zim_id), knowledge_sidecar_read,
│                                                 knowledge_sidecar_write, knowledge_sidecar_remove
└─ ipc/dyndon/                                  ~ exists: resize drops bundle entries of removed passages

tests/
├─ knowledgeCodec.test.ts                       + bundle survives encode and decode, inside and sidecar
├─ knowledgeResolver.test.ts                    + merge rule, UUID mismatch ignored, stale passages dropped
├─ knowledgeSimilarity.test.ts                  + quantised similarity within tolerance of the float value
└─ zimExtraEntries.test.ts                      + a ZIM with X entries still parses as before without them
```

---

## 6. Contracts

| Entity | Contract |
| :--- | :--- |
| `passagesOf` | One `Passage` per block, in reading order. `id` equals the block's `semanticAnchor`. Same input, same output. |
| `quantize` | Normalises each vector to length 1, multiplies by 127, rounds. `scale` is 127. |
| `similarity` | Dot product of two rows divided by `scale²`. Range -1 to 1. Rows of one set only. |
| `encodeBundle` / `decodeBundle` | `decodeBundle(encodeBundle(b))` equals `b`. `decodeBundle` returns `null` when the manifest is missing, its `format` is unknown, or a vector file's length is not `passageCount × dims`. |
| `openBundle` | Reads inside, then sidecar. Ignores a sidecar whose `zimUuid` differs. Returns `null` when neither is usable. Never throws for a ZIM without a bundle. |
| `mergeBundles` | Sets merged by `modelId`, sidecar's set winning. Triples joined, sidecar's winning on equal subject, predicate and object. |
| `dropStale` | Removes passages absent from `live`, their vector rows and every triple that names them. |
| `relatedAcross` | Compares across ZIMs only where both have a set with the same `modelId` and `modelRevision`. |
| `readHud` | `similarity` is from the vectors, not from screen positions. `relation` is the first triple linking the two, or `null`. |
| `gatherSources` | Signature unchanged. With no usable set, output is identical to today's. |
| `KnowledgePort` | Optional on `EnzimePlatform`. A shell without it behaves as a ZIM without a bundle. |
| `buildZimBinary` | With `extraEntries` absent, output is byte-for-byte what it is today. |
| Editions | Lite reads and uses bundles (related passages, navigator). Building bundles, typed-question search, triple suggestion and Improvise mode load only in the chatbot edition or the studio. |

---

## 7. What exists today and what does not

| Part | Today |
| :--- | :--- |
| Stable passage anchors | Exists: `htmlToArticleBlocks`, `ArticleBlock.semanticAnchor` |
| Reading every ZIM entry with its namespace and type | Exists: `parseZimBinary` |
| Writing entries other than metadata and HTML | Does not exist |
| Embeddings, triples, sidecars | Do not exist in this app. v4 has a `sidecar` crate (signed CBOR for annotations) and a `lore` crate (accepted-memory lifecycle); neither is wired here and neither holds vectors |
| Embedding model candidates | Listed in `DOCS/RESEARCH_INFERENCE_AND_MODELS.md`: `bge-small-en-v1.5`, `nomic-embed-text-v1.5` at 256 dimensions, `Qwen3-Embedding-0.6B` |
| Navigator | Mockups only, in the vendored v4 tree; the egg flies to a random node |
| Creator studio | `ZimEditor` edits articles; there is no canvas and no knowledge panel |
| Improvise mode | Nothing |
| Related passages | Nothing |

---

## 8. Experiments to run before building on unproven parts

| Id | Question | Method | Decides |
| :--- | :--- | :--- | :--- |
| E1 | Does semantic parallax track human judgement better than a plain distance? | Passages with human-rated relatedness; compare `similarity` with `parallaxSimilarity` over 8, 16 and 32 anchors | Whether `parallax.ts` is used by the HUD and related passages |
| E2 | How much does one byte per number at 256 dimensions lose? | Same passages; compare rankings from float vectors and from int8 rows | The storage format in 3.1 |
| E3 | Can a detector for household objects run on a mid-range Android phone while the camera moves? | Measure frames per second and accuracy on-device | Whether Improvise mode shows live boxes or works from stills |
| E4 | Can the on-device multimodal model keep to a given item list? | Give it lists and needs; count steps that use unlisted items | Whether the "only these items" rule holds without a checking pass |
| E5 | Do Kiwix readers ignore `X/enzime/*` entries? | Open a ZIM with a bundle inside in Kiwix desktop and Android | The inside layout in 3.2 |

---

## 9. For the owner to confirm or change

| # | Proposed here | Alternative |
| :--- | :--- | :--- |
| 1 | Sidecar is a small ZIM named `<zim filename>.knowledge.zim` | A plain folder of files, or v4's signed CBOR sidecar format |
| 2 | Inside entries use the `X` namespace under `enzime/` | The `C` namespace under a hidden path |
| 3 | For the same model, the sidecar's set wins over the inside one | Inside wins; or newest `builtAtIso` wins |
| 4 | Vectors: 256 numbers, one signed byte each | Half-precision floats; or 384 or 768 numbers |
| 5 | First embedding model: `nomic-embed-text-v1.5` at 256 dimensions | `bge-small-en-v1.5`, `Qwen3-Embedding-0.6B` |
| 6 | Nine predicates listed in 3.1 | A shorter or longer list; free-text predicates |
| 7 | Lite can read and use bundles; building them needs the chatbot edition or the studio | Bundles are a full-EnZIME feature only |
| 8 | The 60-block cap in `htmlToArticleBlocks` is lifted so every passage has an anchor | Keep the cap; passages past 60 get no vectors |
| 9 | Projection to 3-D by principal components | Another method chosen after seeing it |
| 10 | Rewriting large ZIMs extends the native cut-to-size writer | A new streaming writer |
| 11 | Sidecars are not signed | Signed, as v4's annotation sidecars are |

Still open from the roadmap and not answered here: the shipped name of Improvise mode, its models, how unsafe
suggestions are kept out, where the "find my sh*" project lives, the corrected charge curve and the Fabergé variant
from the v4 ledger.

---

## 10. brAInstormer: the board that is the architecture

Owner, 2026-12-24: the architecture should be both a visual representation and a functional one, a board whose
modules are "filled in" with the actual code "like a christmas tree adorned in code modules", using brAInstormer
(`github.com/rebots-online/brAInstormer`), and picking up useful features of its predecessors that were lost on the
way.

### 10.1 What was read

`rebots-online/brAInstormer` at its `master` head (last push 2026-11-16): `README.md`, `app/graph.ts`,
`app/scene-sync.ts`, `app/studio.tsx`, `app/canvas.tsx`, `public/docs/lineage-audit.md` and the headings, module table
and host-integration sections of `public/docs/brAInstormer-PRD-Architecture-Launch.md`. The predecessor repositories
(excallmdraw, tljustdraw, branstormer, barnstormer, the two tauri2 continuations) were not opened; what is said about
them below comes from that repository's own lineage audit.

### 10.2 The board for this architecture

`DOCS/boards/knowledge-layer.brainstormer.json` holds sections 2 to 9 of this document as a brAInstormer graph
(`schemaVersion: 1`): 38 nodes and 47 wires. It passes brAInstormer's own `validateGraph`.

- Each **component** node is one module of the AST in section 5, and its `refs` are the files that make it up. That
  list is where the code hangs on the tree.
- **Status** uses brAInstormer's existing words: `Live demo` for code that exists in this repository, `Planned` for
  what is not built. Every file under a `Live demo` node exists; no file under a `Planned` node does.
- **Requirement** nodes are the owner's decisions, **decision** nodes are the proposals in section 9, and
  **evidence** nodes are the experiments in section 8.

brAInstormer cannot open this file yet. Its boards are the four samples compiled into `app/graph.ts`; there is no
"open a graph file" control.

### 10.3 How the two fit

```mermaid
flowchart LR
  subgraph B["brAInstormer"]
    AG["AppGraph: nodes, wires, state"]
    TX["Transaction dispatcher: validate, apply, undo"]
    CA["Canvas adapter (Excalidraw)"]
    SB["Source bridge: AST import, source anchors, patch preview (planned, M-09)"]
    HA["Host adapters (planned, M-11)"]
  end
  subgraph E["EnZIME"]
    TC["Thinkspace canvas in the Creator Studio"]
    TR["Triples in the knowledge bundle"]
    PS["Passages and notes"]
    RD["Reader"]
    NV["Knowledge Pysanky navigator"]
  end
  subgraph R["A code repository"]
    AR["Architecture board (.brainstormer.json)"]
    SRC["Source files"]
  end
  CA --> AG --> TX
  HA --> TC
  TC -- "a drawn link is a triple" --> TR
  HA -- "EntityReferenceAdapter: passage ids" --> PS
  HA -- "open source" --> RD
  HA -- "SelectionAdapter: shared selection" --> NV
  AR --> AG
  SB -- "node.refs to files and exports" --> SRC
  SRC -- "exists, exports present, tests pass" --> AR
```

- **In EnZIME** (proposed). The thinkspace canvas of section 4.4 is brAInstormer embedded through the host contract
  its PRD already defines in its section 9: EnZIME keeps ownership of ZIM content, passages, notes and search; the
  board shows them by reference and sends typed commands back. A wire drawn between two passages becomes a `Triple`
  with `by: "author"`. The 2D board and the 6-DOF navigator share selection, as that PRD's "2D and 6DoF" paragraph
  says. This replaces writing a new canvas in `src/studio/ThinkspaceCanvas.tsx`; that file becomes the adapter.
- **For architecture** (the owner's request). A board is the architecture, and each node knows its files. The board
  shows at a glance which modules are empty and which are filled, and filling one is done from the board.

### 10.4 What brAInstormer needs before the tree can be adorned

| # | Needed | Today |
| :--- | :--- | :--- |
| 1 | Open and save a graph file | Samples are compiled in; `/api/export` writes only |
| 2 | A node kind and statuses for code: empty, written, tested, drifted | Seven kinds; four statuses made for the product plan |
| 3 | Source anchors on a node: file, exported names, revision | `refs` is a list of free strings |
| 4 | Status worked out from the repository, not typed by hand: file exists, exports present, tests pass | Status is typed |
| 5 | Two-way: open the file from the node; change the node when the code changes; a reviewable patch when the node changes | Not built (README: "source AST actualization" is not implemented; `Decompose` shows the JSON graph) |
| 6 | More than 100 nodes, with containers so a module can hold its functions | `validateGraph` stops at 100 nodes and 200 wires; no containment |
| 7 | An agent that proposes transactions through the same dispatcher | Planned (M-08) |
| 8 | Host adapters for EnZIME | Planned (M-11) |

### 10.5 Features of the predecessors worth picking back up

From brAInstormer's lineage audit. Each is present in an older repository and absent from the current proof.

| Feature | Where it was | Why it matters here |
| :--- | :--- | :--- |
| Typed mutation union of 11 operations with one dispatcher and event subscription | `brAInstormer-tauri2-master`, `mutations/` | The current proof has only `connect` and `runButton`; filling a node with code is a new mutation, and every actor should go through one door |
| Timed replay of mutations (play, pause, resume, stop) | same, `animation/AnimationScheduler.ts` | Replaying how an architecture was built; the audit lists clock defects to repair |
| Agent runtime, tool registry, context composer, barge-in, OpenAI-compatible streaming adapter, model router | same, `agent/` | The agent that fills nodes; the audit lists six defects to repair, not inherit |
| Real scene import and export (`serializeAsJSON`, `getFiles`, `addFiles`, `updateScene`), `CanvasAPI` and snapshot boundaries | `tljustdraw` | Opening and saving boards, item 1 above |
| Model catalogue with remote, static and bundled fallback | `tljustdraw`, `useModelCatalog.ts` | Works offline, which EnZIME needs |
| Floating, movable panels; horizontal, vertical and floating chat dock; persisted font sizing | `branstormer`, `workspaceLayout.ts` | The studio's layout on phone and desktop |
| Library import by URL or file with attribution; `.excalidrawlib` items made into working components with licence data | `barnstormer` PRD; current PRD BR-12 | Pictorial and diagram stencils for authored ZIMs |
| Roles: summariser, grouper, critic, scribe; operations queue with undo; provenance-linked chat; replay | `branstormer/PRD_Barnstormer.md` | Triple suggestion and review in the knowledge panel are the same pattern |
| Specialisation profiles: `prompt.md`, `tools.json`, shapes, templates, `config.json` (brainstorm, ops, flow, docs) | `excallmdraw`, `PRODUCT-FAMILY-VISION.md` | An "architecture" profile and an "EnZIME thinkspace" profile are two such profiles |
| Live status overlays and tool bindings on shapes; two-way interaction with real services | `excallmdraw`, `DEVOPS-DASHBOARD-SPECIALIZATION.md` | This is the adorned tree: a shape that shows a module's real state and acts on it |
| Document objects, cross-reference, hypergraph and vector relationships on the canvas | `excallmdraw`, CanvasDocs use cases | The same relations this document stores as embeddings and triples |
| Export to hKG (JSON-LD, Neo4j, Qdrant) | `barnstormer` PRD | A second home for triples and vectors |
| Eight wordmark variants, mascot, light and dark palettes | `Robin-s-AI-World/brAInstormer`, `brand/` | Visual identity |

The audit also records what not to carry over: simulated sign-in and purchases, agent replies that echo text,
recording functions that are returned but not defined, and an embedding call that returns a fixed value.


---

## 11. Three views of one ZIM, and what was checked on 2026-12-26

Status as for the rest of this document: proposed, not in force, on branch `claude/project-thread-1u2l49` only.

### 11.1 The three views (decided 2026-12-26)

The owner's hKG triplet, as in Admin-Manual `hkg/README.md`, applied to a ZIM: each passage has one id and three
forms, and the Reader's control switches among one view per form, keeping the current passage selected.

| View | Form it shows | Needs |
| :--- | :--- | :--- |
| Reader | The verbatim text | Nothing more than today |
| Graph | The explicit structure | Nothing stored: it is derived on the device from the ZIM's own articles |
| Thinking pysanky | Meaning: a space flown through with six degrees of freedom, positions from the vectors | Vectors, from the bundle of section 3 or derived at import when the source has none |

Also decided 2026-12-26 for the pysanky view: a mini map with heading, a way to know which way to go, long moves shown
as one continuous pull-out and close-in ("hyperspace jump"), an inset jump map in the Reader when a link is followed,
and highlighting of regions that may run parallel to what the reader is interested in. The last is an experiment (add
to section 8) and is shown as dismissible suggestions with the reason given.

### 11.2 Graph with nothing stored (exists as a preview)

`design/thinking-pysanky-preview/graph.ts` derives nodes and edges from parsed articles: hyperlinks between articles,
the section each article declares, publishers that two or more articles cite, and distinctive terms that two to six
articles share. It also computes wording nearness (TF-IDF cosine) between articles. Measured on the Prepper Edition
manual: 20 articles, **no hyperlinks between them**, 50 nodes and 93 connections, built in about 40 ms in a phone-sized
browser. A links-only graph of that ZIM would be 20 unconnected dots, so structure other than links is required.

The preview's pysanky view is positioned by that wording nearness, because no embedding model could be fetched where
it was built. It stands in for the vectors and is not the semantic view of 11.1.

### 11.3 Storing the bundle so other readers do not see it (E5, checked with libzim 9.8.2)

Checked by writing the manual with four `X/enzime/*` entries (`buildZimBinary`'s new `extraEntries`) and opening it
with the reference reader, libzim 9.8.2. Kiwix desktop and Android were not run; they are built on libzim.

| ZIM written as | What libzim shows |
| :--- | :--- |
| Minor version 0, as `buildZimBinary` writes today | Old namespace scheme. Every entry is listed with its namespace letter, `X/enzime/*` included. It also reports 0 articles and cannot pick a random entry, with or without a bundle, because under that scheme it looks for articles in namespace `A` and ours are in `C`. |
| Minor version 1, no title listing | Listing and lookup by path show the 20 articles only. A random pick still returns bundle and metadata entries, because it falls back to the list of all titles. |
| Minor version 1 with `X/listing/titleOrdered/v1` naming the articles | Listing, lookup, random pick and title suggestions show the 20 articles only. The bundle is invisible. |

So the rule for section 3.2 is: bundle entries go in `X` under `enzime/`, the ZIM declares minor version 1 or later,
and it carries the `X/listing/titleOrdered/v1` listing. The specification also requires index entries to be in an
uncompressed cluster, which suits the vector files, since they are read at random.

Separate from this feature: the first row means ZIMs we write today show no articles in libzim-based readers.

### 11.4 Very large ZIMs (proposed)

Rewriting a ZIM of tens of gigabytes on a phone is not practical, so a large ZIM gets a sidecar (3.2), bound by the
UUID in the ZIM's header, and is never rewritten on the device. Two more entry kinds keep a phone from doing vector
arithmetic over millions of rows: `enzime/knn/<setId>.bin` (each passage's nearest neighbours with their similarity)
and `enzime/layout/<setId>.i16` (each passage's position in the space). The views then read a neighbourhood around
the open passage and never load the whole set. The Graph view does the same with links: it grows outward from the
open article by connection depth.

### 11.5 A ZIM with no bundle (proposed)

The control is always there. Reader and Graph always work. Thinking pysanky works when vectors exist; without them it
says so and offers what the device can do: derive vectors on the device when the ZIM is small enough and a model is
installed, or show the Graph view. It never shows wording nearness under the name of meaning.

### 11.6 Importing content that has neither graph nor vectors (proposed)

A folder of plain documents, such as a Markdown export, becomes a ZIM in four steps: read each file into the one
normal form (title, text, source, tags, links); **leave out credentials before anything is indexed, embedded or
written**; derive the graph from structure with no model (links, tags, folders, headings, source site); compute
vectors with a model on the importing machine. Test data taken from a person's own library stays out of the
repository; fixtures are invented.
