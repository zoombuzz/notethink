# NoteThink Coding Standards

**This is notethink's rulebook. Read it at the start of any session that touches `notethink`, and re-read the relevant section before a commit, push, merge, version bump, refactor or new-file placement rather than recalling it from memory.** If a rule you expect is missing, flag the gap and ask whether to add it here; do not fall back to training-data defaults.

**Workspace-wide process** (story lifecycle and tracking format, version bumps, commit policy, git workflow, the never-write-with-git rule, the releaseable-state gate, dev-server lifecycle) lives in [`../AGENTS.md`](../AGENTS.md). **Shared coding standards** live in `lightenna-iac/docstech/standards/` ([index](../lightenna-iac/docstech/standards/README.md)), and this file holds only notethink's deltas from them:

| Doing | Read |
|---|---|
| naming anything | [`NAMING.md`](../lightenna-iac/docstech/standards/NAMING.md) |
| placing imports / types / constants, structuring a file | [`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md) |
| writing types or props | [`TYPESCRIPT.md`](../lightenna-iac/docstech/standards/TYPESCRIPT.md) |
| adding a log line, debug statement, or error path | [`LOGGING.md`](../lightenna-iac/docstech/standards/LOGGING.md) |
| writing or changing a test | [`TESTING.md`](../lightenna-iac/docstech/standards/TESTING.md) |
| verifying before handback | [`VERIFICATION.md`](../lightenna-iac/docstech/standards/VERIFICATION.md) |

**notethink is a VS Code extension**, so [`NEXTJS.md`](../lightenna-iac/docstech/standards/NEXTJS.md) and [`DATABASE.md`](../lightenna-iac/docstech/standards/DATABASE.md) do not apply, and only the environment-variable part of [`SECURITY.md`](../lightenna-iac/docstech/standards/SECURITY.md) does. The extension host and the webview are different runtimes with different logging stacks, which is where most of the deltas below come from.

**notethink leads the fleet on `eslint` majors, as a canary**: workspace [`../AGENTS.md`](../AGENTS.md) > Projects.

notethink carries the worked examples behind the workspace `<noun>ops.ts` rule; see [Library organisation](#library-organisation).

## Naming Conventions

Canonical: [`NAMING.md`](../lightenna-iac/docstech/standards/NAMING.md). notethink deltas:

- **snake_case for data, camelCase for behaviour.** Fields on the note, view and message shapes (`NoteProps`, `ViewProps`, `NoteOrigin`, the `*Message` types) are `snake_case` (`doc_path`, `include_filter`), because they mirror the extension-webview wire format, which is snake_case end to end. A parameter that carries one of those values keeps the snake_case name (`processNote(note_id: string)`). Other parameters and props are camelCase, and so are UI event-handler props (`onClick`, `onNoteChange`) and callbacks (`setViewManagedState`, `postMessage`), which are functions.
- **A grouped board draws groups, never lanes**: in setting labels and descriptions, l10n strings, README, stories, messages to the operator, and code (identifiers, file names, test ids, comments and test titles). The one exception is a persisted name a rename would break, which keeps its spelling until a migration story moves it.
- **Constants known at compile time are `SCREAMING_SNAKE_CASE`, exported ones included** (`DEFAULT_COLUMN_ORDER`, `NOTETHINK_VIEW_TYPE`); notethink does not use NAMING.md's PascalCase form for exported configuration constants. A value computed at runtime is a snake_case local, not a constant.

### Permanent name check

A name that lands in a store this codebase cannot rewrite needs the operator's sign-off before it is introduced or renamed, because a later rename needs a migration path or breaks whoever already pinned the old name:

- VS Code (or any host) config keys (`notethink.settings.X.Y`), written to `settings.json` on machines we do not own
- persisted-state keys (`vscode.setState` shapes, IndexedDB key names, JSON keys on user disk)
- database table and column names, cookie and header names, URL path segments
- public API names exported from a published npm package
- file and directory names that other tools, scripts or workflows target

Internal names (variables, functions, types, in-memory shapes, transient extension-webview messages) need no check. Reason: a config namespace named for the one view it first served (`notethink.folderView.*`) stops describing its settings once they apply to every view, and by then it is already in users' `settings.json`. When in doubt, ask.

### `stable_id` field: the title slug

Every note has a `stable_id`. A story's id is the slug of its title, which `storyStableIdSlug` derives at parse time and never writes to the file: lowercase, every run of characters outside a-z and 0-9 becomes one dash, the ends trimmed. Use it for React keys, kanban drag projections and any intra-session matching.

An authored `[](?id=slug)` linetag overrides the slug and is frozen once written. It is written only to tell apart two stories in one file whose titles give the same slug (or to give a long epic name a short reference), never as a habit. NoteThink does not resolve `[[…]]`: the parser is `mdast-util-from-markdown` with the GFM and frontmatter extensions and no wiki-link extension, so `[[x]]` renders as literal text and a reader follows it by searching the file for the heading it derives from. Decision rules: [AUTHORING_GUIDE.md > Stable ids: the title slug](./AUTHORING_GUIDE.md#stable-ids-the-title-slug).

Dividers: a `--- label ---` line ends the story above it (when no story follows it deeper, as under an epic) and is never a note of its own or part of any body, so a view that lists stories needs no case for it. Every note of a file lists the file's dividers as `file_dividers` (`dividerops.ts`), so a view of any subset of the cards, such as one kanban group, places the ones that separate them (`dividersForNotes`) by file position and heading depth. A view lays the dividers among its cards through the board line slots (`boardLineSlotsForNotes`), not a render path of its own. The build target line is the one movable divider: the host reads it from the board (`parseBoardLayout`, `ActivityBoardLines.build_after`) and moves only its text (`planBoardMove`), tagging no story, and the view mounts the drag on it through `BoardLines`' `drag` and `slot` props, never a second line. A board whose file has none gets the `top` mark (`BoardLineMark`, not a divider, since nothing in the file stands for it) before its first card, and dragging it sends a move with `insert` that `planBoardMove` writes as the line; the ship line sharing its gap is drawn as part of it by `BoardLines`, not as a second element. The batch line is a divider with `batch` set (`isBatchDivider`), highlighted and never movable, and the host never reads it as a build target. Rules: [AUTHORING_GUIDE.md > Divider lines](./AUTHORING_GUIDE.md#divider-lines).

### A `seq` is valid only within the render pass that derived it

`note.seq` is a document-order index, reassigned on every parse and again by `mergeAggregateRoot` whenever the per-file trees are re-interleaved. It addresses a position in the current tree, not a note.

**A merged seq happens to be stable across many updates, and that changes nothing here.** `mergeAggregateRoot` numbers each story's subtree from its own block on a fixed grid (`storySeqBase`), so an unchanged file keeps its numbers when a sibling file changes; that exists to keep unchanged cards out of the memo comparisons that read a seq, and it is a performance property, not an identity one. Anything crossing an update boundary still takes a `stable_id` or a source offset.

**If a value crosses an update boundary - cached in a `useMemo`, written to view-managed state, stashed in a ref, or emitted into the DOM for a later effect to look up - it must be a `stable_id` (identity) or a source offset (position), never a `seq`.** Resolve it back to a `seq` on read, against the tree you are about to render. Same-pass use is fine and cheapest: `focused_seqs` and `resolveCaretTarget`'s `v<view>-n<seq>` element id are derived and consumed in one render.

A React key crosses an update boundary too, because reconciliation matches it against the previous render's keys, so a bare `seq` key hands a renumbered note the previous occupant's component state. `DocumentView` and `renderBodyItems` therefore key by `stable_id ?? seq`; the `?? seq` is unreachable defensive cover, since both stamping walks in `mergeAggregateRoot` reach every note, and must not be read as licence to key by `seq`. The raw mdast body nodes in `renderBodyItems` have no `stable_id` and key by source offset.

There is no mechanical check. The tell is a `seq` on the right-hand side of an assignment that outlives the render: a dependency array, a `setViewManagedState` payload, a `useRef`, a `data-` attribute paired with a stored lookup key. Reason: this has surfaced three times as a user-visible bug that looked like a caching or scrolling fault rather than an identity one; `writeViewInteractionState` (focus and selection stored as `stable_id`s) and `resolveParentContextNote` (scope stored as `parent_context_id`) are the fixed forms.

## Import Organization

Canonical: [`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md) > Import placement and > Import organisation: every `import` at the top, one statement per module, an inline dynamic `import()` only with a comment saying why a static import will not do, and grouping freeform. One house habit, not a requirement: where a webview file imports `debug`, that import leads the list.

## Code Style

### Function length and decomposition

- **Aim for at most 30-35 lines of function body.** Guidance, not a hard cap: a flat data literal or a single unavoidable dispatch can run longer, but branching logic past that length is almost always hiding extractable steps.
- **Extract by responsibility, at a genuine seam** (validation, transformation, output, a self-contained sub-algorithm), so the caller reads as a sequence of named steps.
- **The target is explicit inputs and outputs, not the number.** A 40-line function whose inputs are parameters and whose output is a return value is fine; a 25-line one reaching into ten ambient mutable variables is not.
- **Put the explanation in the header block above the function**, and keep inline comments sparse. Narrating each step inline means the steps want to become named functions.
- **A long function whose inner closures share its mutable state becomes a class**: the state becomes private fields and the closures methods, each with explicit dependencies. This is the fix for stateful non-React code.
- **In React, decompose into custom hooks (`useFolderDocs()`) and child components (`<KanbanBoard>`)**, never into plain helpers wrapping hook calls, and never by splitting at an arbitrary line.

```typescript
// prefer - the caller reads as named steps; each helper has a header comment
async function applyEdit(doc_path: string, changes: TextChange[]): Promise<void> {
    if (!isWithinWorkspace(doc_path)) { return; }
    const invalid = firstInvalidChange(changes, doc_length);
    if (invalid) { logRejection(invalid); return; }
    logEditTextChanges(document, doc_path, changes);
    await applyEditTextChanges(document, uri, changes);
    reEmit(document);
}
```

### Block organisation

[`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md) > Blank lines holds the rule and notethink takes it unmodified: no blank line between two statements inside a block, and a blank line before a comment line is not an exception. `client/webview/src/blankLines.test.ts` enforces it over `client/` with no allowlist, because the eslint rule that would has no inside-blocks-only scope.

### Braces

Always brace a control structure, a one-statement body included: `if (is_valid) { processItem(); }`, never `if (is_valid) processItem();`.

### Comments

Canonical: [`../AGENTS.md`](../AGENTS.md) > Code conventions > Comment style, and the dash ban in > Dashes. Lint enforces what is checkable (`eslint-rules/`): `local/no-consecutive-line-comments`, `local/no-midfunction-block-comments` and `local/comment-style`, whose header lists its checks. notethink extras:

- a single-line `//` comment takes no trailing period unless it holds more than one sentence; a `/* */` or `/** */` header block is prose and takes normal capitalisation and punctuation
- a section divider inside a data structure takes the `// --- purpose ---` shape and introduces two or more fields with one purpose, or groups the deliberate absence of related fields (`// --- intentionally undefined for the merged view: doc_path, doc_text ---`); a comment explaining one field moves to the type's header block

## TypeScript Guidelines

Canonical: [`TYPESCRIPT.md`](../lightenna-iac/docstech/standards/TYPESCRIPT.md) (strict mode, the `any` policy, inline `type` imports) and [`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md) (types and constants at the head of the file, and no constant repeated inline across functions). notethink deltas:

- **Annotate the parameters and return type of every named function**; only a simple arrow function (`const double = (n: number) => n * 2`) may leave its return to inference.
- **Loop safety has one exception here.** [`LOGGING.md`](../lightenna-iac/docstech/standards/LOGGING.md) > Loop safety bans unbounded loops. A `while` driven by a strictly-progressing finite iterator needs no counter, because it terminates by construction: `regexp.exec(str)` with a non-zero-width pattern, `TreeWalker.nextNode()`, and a stack or queue drain that only `pop()`s. Anything that could stall (an unbounded condition, a zero-width match) still takes a bound.

## Logging and Error Handling

Canonical: [`LOGGING.md`](../lightenna-iac/docstech/standards/LOGGING.md). notethink runs one stack per runtime:

- **The extension host** (`client/extension/**`) logs through `writeToLog` / `writeToErrorLog` (`client/extension/src/lib/errorops.ts`, over a `vscode.LogOutputChannel`).
- **The webview and `notethink-views`** have no output channel: they log through `debug`, and a render failure that should reach the host posts a `renderError` message to the extension.

`console.*` is not the error utility in either (workspace `AGENTS.md` > No `console.log` in committed code). **A caught error that is intentionally non-fatal must still be logged, never silently swallowed:**

```typescript
// extension host
try {
    await riskyOperation();
} catch (error) {
    writeToErrorLog('pathops', 'riskyOperation failed', error);
}

// webview - no LogOutputChannel here, so log through the debug instance
try {
    await riskyOperation();
} catch (error) {
    debug('riskyOperation failed %O', error);
}
```

**`debug` is optional**: put it where it earns its place, and never add or remove one as a review action. Two deltas from LOGGING.md:

- **The namespace is area-based**, `nodejs:<area>:<File>`, where `<area>` is the bundle (`notethink` for the webview app, `notethink-views` for the component library) and `<File>` the source basename: `Debug("nodejs:notethink-views:KanbanView")`. The shared path-derived form does not fit a repo whose source tree and bundle boundaries differ.
- **It belongs to the webview bundles.** Reaching for `Debug` in the extension host usually means reaching for the wrong stack; `client/extension/src/lib/pathops.ts` is the one extension-host module that imports it, and whether it moves to `writeToLog` is undecided. Type-only modules (`types/NoteProps.ts`) never import it.

Webview `debug` output is not captured to any file: enable it with `localStorage.debug = 'nodejs:*'` in "Developer: Open Webview Developer Tools", where webview `console.error` / `console.warn` also appear.

### Reading VS Code logs

**The CLI-readable runtime log is `notethink-extension.log` in the extension's own VS Code log directory, `vscode.ExtensionContext.logUri`**, never the user's open workspace folder: a shipped extension must not litter the user's project with log files. `initLogDir(context.logUri)` in `activate()` sets it up, and every `writeToLog` / `writeToErrorLog` (and `logEditTextChanges`) is mirrored there. NoteThink is a web-worker extension (publisher `NoteThink.notethink`), so on Linux:

```bash
LOG=$(ls -t ~/.config/Code/logs/*/window*/exthost/webWorker/NoteThink.notethink/notethink-extension.log 2>/dev/null | head -1)
tail -f "$LOG"
```

On macOS the root is `~/Library/Application Support/Code/logs/`, with the same `…/exthost/webWorker/NoteThink.notethink/` tail.

- **Dev-only, off by default.** The file logger is gated by the `NOTETHINK_DEV` webpack define, which is `process.env.SELFINSPECT_ENV === 'dev'` (the workspace env marker, never `NODE_ENV`). `build` and `watch` export it; the marketplace `package` build and any hosted build leave it unset, so the logger is dead-code-eliminated. A shipped extension must never silently fill a user's disk with logs.
- **A rolling buffer**: the last `LOG_BUFFER_MAX` lines, rewritten wholesale `LOG_FLUSH_MS` after a write. Both constants head `client/extension/src/lib/errorops.ts`.
- **VS Code makes a new session directory each time it starts**, so re-resolve the path with the `ls -t` line every time rather than caching it.
- **`activate()` writes one info line at startup**: `NoteThink <version> activated (<dev|production> build)`, via `writeToLog('activate', ...)`. A dev build always writes it, whether or not anything else in the session logs anything, so after a dev reload a missing or empty file means the logger did not start or the window is not running that build, never a quiet session. A marketplace build writes no file log at all (the logger is dead-code-eliminated), so this line only ever appears there in the "NoteThink" output channel.
- **A `notethink-extension.log` in the repo root or a parent directory is stale litter** (gitignored as spurious): do not read it, delete it.
- **Desktop only.** The logger writes through `vscode.workspace.fs`, so in a web host (vscode-web, notegit's workbench) there is no terminal-readable file; read the browser devtools console there.
- The "NoteThink" `LogOutputChannel` (View > Output > NoteThink) carries the same `writeToLog` stream and persists as `NoteThink.log` in the same directory, filtered by the channel's level; prefer `notethink-extension.log` for CLI reads.

**Two log streams, two homes - do not conflate them:**

| Stream | Home |
|---|---|
| Runtime / behaviour | `notethink-extension.log` under `logUri`, above |
| Build / watch (webpack) | `test-results/dev.log` in the repo (gitignored), where `/open-dev` redirects `pnpm run watch` |

Never route build output to `/tmp`: it is ephemeral, and each stream has one documented place.

## Security

notethink has no server-side component, no database and no user accounts, so the auth, server-action and RLS sections of [`SECURITY.md`](../lightenna-iac/docstech/standards/SECURITY.md) do not apply. Its environment-variable rules do, for the build and publish scripts: never put a secret in `argv` or in a committed file. The repository is public, so what may be committed at all, docs and story boards included, is governed by [`AGENTS.md`](AGENTS.md) > This repository is public. Anything the extension writes to a user's `settings.json` is public by construction (see [Permanent name check](#permanent-name-check)).

## Framework: VS Code extension and React webview

### Component structure

Hook return values are snake_case and the functions a hook returns are camelCase, per [`NAMING.md`](../lightenna-iac/docstech/standards/NAMING.md). A component body runs hooks, effects, handlers, early returns, then render:

```typescript
export default function ComponentName(props: Props) {
    // hooks first
    const [is_loading, setIsLoading] = useState(false);
    // effects
    useEffect(() => {
        debug('component mounted');
    }, []);
    // handlers
    const handleClick = useCallback(() => {
        setIsLoading(true);
        props.onAction?.();
    }, [props.onAction]);
    // early returns
    if (is_loading) {
        return <div>Loading...</div>;
    }
    // render
    return <button onClick={handleClick}>{props.title}</button>;
}
```

### View interaction state: latest-click-wins with the editor as tiebreaker

Per-view interaction state has two layers, and the editor wins ties. A view gesture (click, drag, keyboard nav) writes `view_focused_ids` / `view_selected_ids` straight into view-managed state, so it lands immediately. The editor-derived match (caret in note, per doc and source position) overrides it whenever it produces a result, because almost all editing happens in the editor. The view-driven layer covers the gap before the editor's `selectionChanged` round-trip and the case where the editor has no opinion (its active doc is outside the aggregated set, or the caret is outside every note).

- **The editor takes DOM focus.** A `revealRange` / `selectRange` posted by the view routes through `vscode.window.showTextDocument(..., { preserveFocus: false })`, so the webview never captures keystrokes the user expects to land in the editor.
- **The viewer shows the editor's caret and takes no keys.** `VirtualCaret.tsx` draws the editor's caret in a heading title in every build, and in a linetag value wherever `showLinetagsInHeadlines` renders it (a focused card's value chips are dev-only), and never focuses, scrolls, posts `editText` or arms on a click. Click-to-arm, the hidden input and relayed edits are the typing prototype, which runs only when `NOTETHINK_DEV` is set (`virtualCaretEnabled()`); the production half is covered by `playwright/specs/*.prod.spec.ts`, which the `chromium-production` project runs against the bundle `scripts/build-prod-harness-bundle.mjs` builds.
- **The view follows the editor.** When the editor moves to a different note, for any reason, the view's focused and selected state follows on the next derivation, even over an earlier view click.
- **Matchers work across every aggregated doc.** Editor-driven decoration must not assume one coordinate space: match on per-doc origin metadata (`origin.doc_path` + `origin.source_position`) so one algorithm serves `current_file` and `folder` modes with no `integration_mode` branch.

Reason: a view aggregates N files while the editor has one active doc, so state driven through the editor alone never confirms outside that doc, and state pinned to the last view click goes stale the moment the user types. Canonical: `client/webview/src/notethink-views/src/components/views/generic/useViewHandlers.ts` (the click dispatcher, through `writeViewInteractionState` in `lib/viewstateops.ts`) and `useViewContext.ts` beside it (`resolveFocusedNote`, from `lib/noteops.ts`).

### The scroll contract: the viewer moves only for the user

**The viewer scrolls itself only in answer to a user action it is interpreting** (operator decision). A re-render or a data refresh is never a reason to scroll: a board file rewritten on disk, a folder rescan, an activity snapshot, a pending-work tick, the agent clock or settings arriving all leave the reader where they are. Cards may move, groups reorder and lines shift around the reader; the viewport does not.

- **Every scroll write that moves the viewer goes through `scrollForCause`** (`lib/scrollops.ts`), which takes a named cause, logs it under `nodejs:notethink-views:scrollops`, and refuses a write with none. A new call site that scrolls the page, a group or a board must name its cause, never write `scrollTop`, `scrollBy` or `scrollIntoView` directly. Scrolling inside one card's clipped body (`useMarkdownNoteBodyScroll`) is not moving the viewer, and drag autoscroll belongs to the drag library while the user drags.
- **The causes are `editor-caret`, `view-focus`, `drawer-toggle` and `hold-place`**, each defined in the `ScrollCause` header. A scroll that frames a note needs a focus a user set: the scope-note fallback `useViewContext` uses when nothing is focused carries no `focus_source`, so the gate refuses it.
- **Key a framing effect on the input the user changed** (the editor caret head, the view's focused id or virtual caret), never on `focused_notes` or `focused_seqs`, which are rebuilt on every render.
- **A caret the host resends after a document change follows the text, not the user.** `PanelSession` marks it `follows_document`, and the view frames nothing for it, so an agent's edit above the caret does not move the viewer.
- **Keep the reader's place when the board changes above them.** Browser scroll anchoring holds plain flow (`scroll-hold.spec.ts` measures it); a windowed group's absolutely positioned rows defeat it, so `VirtualizedKanbanColumn` matches a change above the reader's card with an equal `hold-place` scroll, in the reader's group only, since groups side by side share one scroller.

### Focused-note scroll framing

When a user action focuses or selects a note, `useScrollToCaret` (`viewhooks.ts`) frames it:

- **The highlight ring is visible on every edge, never cropped.** The ring is an `outline` with offset and width that `getBoundingClientRect` excludes, so the scroll reserves space for it, measured against the scroll container's client size, not `window.innerWidth/innerHeight`.
- **A note that fits** the viewer shows whole, ring included; **one wider or taller** than the viewer anchors top-left.
- **A highlighted card's action tray is part of what is framed.** `NoteActionTray` hangs below the card's bottom-right corner, past the ring, so the scroll reserves room for the tray's box (found by `ACTION_TRAY_ATTRIBUTE`) with the ring, and no group or column may clip it.
- Revealing the caret line inside a clipped note body belongs to `useMarkdownNoteBodyScroll`, not this hook.

The recurring regression is a ring cropped on the left edge of a card flush against the scroll container: verify by focusing a card in the leftmost column.

### Every card type works in every view

A view decides how notes are laid out and a card decides how one note is drawn, and the two are chosen independently, so any card type must work in any view. [`AUTHORING_GUIDE.md`](AUTHORING_GUIDE.md) > Card types makes that promise to users; this is what it asks of the code.

- **Design a view to take any card.** A view may give each card room, such as the target height and width a group solves, but never branches on which card type fills it.
- **Design a card to sit in any view.** A card draws one note and never assumes the group, column or document flow around it.
- **The first view a card type is tried in is a test surface, not its home** (operator decision). A card type is finished when it works in every view.

Canonical: the header of `components/notes/cardregistryops.ts`, and `AutoView.tsx`, which resolves the card axis independently of the view.

## File Organization

**notethink has no root `src/`.** Establish which of its three source roots you are in first:

| Root | What it is |
|---|---|
| `client/extension/src/` | the extension host - LogOutputChannel logging, VS Code API, no DOM |
| `client/webview/src/` | the webview app - React, `debug` logging, no `fs` |
| `client/webview/src/notethink-views/src/` | a **nested package** with its own `package.json`, `rollup.config.js`, tsconfig and `node_modules`: `components/views/`, `components/notes/`, `lib/`, `types/`, and the public exports in `index.ts` |

**`notethink-views/src/core.ts` is the renderer-neutral entry point**: the parser, the note tree, the view registry, the edit calculators and the message types, for a renderer that is not the React webview. Nothing reachable from it may import React, a stylesheet or a `.tsx` file, or touch the DOM as it loads; `core.test.ts` walks its import graph and fails when one is. Rollup builds it to `dist/core/index.js`, which must load in a page, a worker and Node alike, so its config asks for each dependency's `worker` build. Its export list is public API of a published package, so adding or renaming an export goes through the [permanent name check](#permanent-name-check).

`ls` a directory rather than trusting a listing of it. File naming follows [`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md) > File naming, with these deltas:

- **Types** are `PascalCase.ts` (`NoteProps.ts`). **Styles** are CSS modules beside their component (`components/Spinner.module.scss`); there is no `styles/` directory.
- **A single-operation module** is named `camelCase.ts` after its one export (`convertMdastToNoteHierarchy.ts`, `mergeAggregateRoot.ts`, `globMatch.ts`). Pick one style per module and keep it stable.
- **A component-local helper** sits beside its component (`components/views/kanban/kanbanDragEndPayload.ts`), not in `lib/`; the path signals that it is not a general op.

### Library organisation

The rule is workspace [`../AGENTS.md` > Library organisation](../AGENTS.md#library-organisation-nounopsts), and this is its reference write-up. The nouns here include `noteops` (traversal, position, classification), `originops` (project metadata, hue), `pathops` (segmentation, workspace-root derivation), `viewstateops` (view-managed state), `docops`, `editops` (change validation, audit logging), `cryptoops` (hashing, nonces, identifiers) and `vscodeops` (VS Code API wrappers and the persisted state shape).

The worked examples:

- **Fold a small helper into the noun its consumers share.** The generic `arraysEqual<T>` lives in `noteops.ts` because both its consumers are note-adjacent, and its docstring says it lifts out the moment a non-note caller appears. `VSCodeState` and `migrateSavedState` live in `vscodeops.ts` because the wrappers there produce and consume the type.
- **Split a junk drawer by noun.** A `utils.ts` was split: `getNonce` joined `crypto.ts` as one `cryptoops.ts`, and `abbrevDoc` went to `docops.ts`.
- **Keep a one-export file only when you can name its second export.** `docops.ts` is the example the ≥ 4-exports target's escape clause names.
- **A single-operation module keeps its sentence name** (above); the ≥ 4-exports target does not apply to it.
- **Constants mirrored across the bundle boundary are the documented exception**, below.

### Mirrored constants across the extension/webview boundary

**`PROTOCOL_VERSION` is mirrored the same way**, in `client/extension/src/constants.ts` and `notethink-views/src/types/Messages.ts`. The webview states it in `requestInitialState` and the host on every `update`, so a host or a renderer that is not this extension's can tell when the other side speaks a different protocol. Raise both together when a message changes meaning or gains a required field; a new optional field does not need it.

A small set of folder-view defaults is duplicated in `client/extension/src/constants.ts` and `client/webview/src/constants.ts`. The two are separate webpack bundles with no shared module graph, so there is no import path to one source: the duplication is the wire contract, and neither side is `*ops.ts`-ified. **The shared subset must agree; the files are not identical.** Shared: the include/exclude glob defaults (`DEFAULT_INCLUDE_FILTER`, `DEFAULT_EXCLUDE_FILTER`) and `DEFAULT_GROUP_DISPLAY`, each cross-referenced in a comment on both sides. Every other constant in either file is one-sided by design (`DEFAULT_COLUMN_ORDER` and `DEFAULT_MAX_NOTES_PER_FILE`, for instance, are webview-only; `grep -h '^export const' client/*/src/constants.ts` lists them), so do not push one across unless the extension gains a copy.

## Code Quality

- Extract repeated code, values and UI into shared functions, constants and components.
- Delete unused imports, variables and commented-out code. `@typescript-eslint/no-unused-vars` is at `error` with `^_` ignore patterns for arguments, variables and caught errors, so an unused `const debug` fails lint like any other binding. A leading underscore opts a binding out: use it only where the binding is evidence of something (an unwired format, a captured value whose missing assertion is a tracked bug, a parameter kept as an extension point), always with a comment saying what it is evidence of and which story tracks it.

## Testing Standards

Canonical: [`TESTING.md`](../lightenna-iac/docstech/standards/TESTING.md), and workspace [`../AGENTS.md`](../AGENTS.md) > Testing conventions (no page reloads as workarounds, comment a spec out rather than `test.skip`). notethink deltas:

- **Jest specs sit beside their source in three packages**, each with its own `jest.config.cjs`: `client/extension`, `client/webview` (which ignores the nested package) and `client/webview/src/notethink-views`. `pnpm run test-jest` at the root runs all three. Component tests use React Testing Library.
- **Extension-host tests that need the live VS Code API** run under the `@vscode/test-web` Mocha runner (`pnpm run test-mocha`) in the central `client/extension/src/test/suite/**`, not colocated: the runner discovers them by directory, and they need the real extension-host environment. `client/extension/src/test/suite/lib/cryptoops.test.ts` is a representative suite.

## Working Style

### Present, don't force a decision

When the operator asks to "have a look", "let me see them", "just present them" or "show me the options", present them with a brief honest assessment and stop. Do not follow up with an `AskUserQuestion` (or any other prompt) that forces a choice; the operator will volunteer it. Reserve `AskUserQuestion` for genuinely blocking ambiguity.

### No speculative specs in todo.md

When working through a story's planned phases, do not invent feature specs, phases or tasks beyond what was scoped; they come from the operator. Mention a follow-up that seems worth doing in the wrap-up rather than writing it into `todo.md`.

## Pre-Push Verification

Canonical: [`VERIFICATION.md`](../lightenna-iac/docstech/standards/VERIFICATION.md). All tests must pass locally before pushing; CI runs lint and build only. After any session that changed files, run `pnpm run check`; `package.json`'s `scripts.check` is the authoritative list of what it chains.

| What | Command |
|------|---------|
| Lint | `pnpm run lint` |
| Build | `pnpm run build` |
| Rollup | `pnpm -C client/webview/src/notethink-views run rollup` |
| Jest | `pnpm run test-jest` |
| Mocha | `pnpm run test-mocha` |
| Playwright E2E (dev bundle, then a production bundle for `*.prod.spec.ts`) | `pnpm run test-playwright` |
| Lint, build, rollup, Jest and Mocha | `pnpm run check` |

### No web dev server

notethink has no `dev` script and no HTTP server, so there is no port to probe: see [`AGENTS.md` > Dev Server](AGENTS.md#dev-server). The Playwright harness (`playwright.config.ts` starts `playwright/harness/serve.mjs` on port 9123 for the run and tears it down) is test infrastructure, not a dev server.

### Every build runs production React; the extension bundle keeps NODE_ENV unset

The webview config in `webpack.config.js` sets `optimization.nodeEnv: 'production'`, so `build`, `watch` and the marketplace `package` build all serve React's production build and none of React's dev instrumentation reaches the dev host. Outside `package`, `mode` stays `'none'` and `devtool` stays `'source-map'`: watch rebuilds stay fast, the app code stays unminified, and webview devtools still resolve sources.

**The extension bundle deliberately leaves `process.env.NODE_ENV` undefined.** It carries no React, and `debug()` in `client/extension/src/lib/errorops.ts` is gated on `process.env.NODE_ENV !== 'production'`, so pinning it there would silence a dev-host convenience and buy nothing measurable. `NOTETHINK_DEV` is the independent switch (driven by `SELFINSPECT_ENV`, never by `NODE_ENV`) and both bundles keep it: the file logger and the webview cache-buster below are unaffected.

**React's production build has no profiler timer**, so the `NOTETHINK_DEV` `<Profiler onRender>` logging in `DocumentView.tsx` and `LineView.tsx` is inert: the components render, the callback never fires. Render cost is measured with `pnpm run test-perf` instead. Restoring those timings means aliasing `react-dom` to `react-dom/profiling` for dev builds, which puts back the instrumentation cost this pin exists to remove.

### After every code change

Rebuild after every code change (`pnpm run build`, or `pnpm run check`) so the change can be previewed. **A webview or React source edit changes nothing on screen by itself**, because the extension serves the prebuilt `client/webview/dist/`. After editing under `client/webview/src/`:

1. **Find the live code path first** where a component has several. The breadcrumb trail's single-file branch (`splitPathSegments`) and directory-aggregate branch (`integration_path`) both live in `breadcrumbSegmentsForView` in `notethink-views/src/lib/pathops.ts`, not in `BreadcrumbTrail.tsx`; edit the wrong one and nothing visible changes.
2. Run `pnpm run build` (webpack compiles `notethink-views` from `src/`; `build-and-rollup` also refreshes `notethink-views/dist/esm`).
3. **Confirm the edit landed in the bundle**: grep `client/webview/dist/*.js` for a token from it; `React.lazy()` components build into numbered chunks beside `index.js`.
4. Ask the user to **reload the VS Code window**; an open webview keeps the old bundle until then.

**Never report a UI change as done from a source edit alone.** When `NOTETHINK_DEV`, every bundle and chunk URL carries a per-load `?v=<timestamp>` (`getHtmlForWebview`, `chunkLoading.ts`), so a dev reload fetches fresh code; production keeps cacheable URLs. If a change still seems not to apply, confirm the running build through the file log and that the window really was reloaded.

## Release & Publishing

`sh/git/merge-main.sh` (staging -> main) is the production release: it fast-forwards `main`, pushes, then runs `vsce publish` to the VS Code Marketplace and `ovsx publish` to Open VSX. The two scripts, `publish:marketplace` and `publish:openvsx`, read their tokens only as `VSCE_PAT` and `OVSX_PAT`, from the environment or from an uncommitted `.env.dev` loaded through dotenvx (`.env.dev.example` is the template), and never from argv, so no committed file names where a token is kept. Each store publish is version-guarded: an "already published" failure is skipped, any other aborts. The push to `main` also triggers CI to publish `@zoombuzz/notethink` to GitHub Packages and cut a GitHub Release with the `.vsix`. The invariants below must hold. The first three break the release only *after* the merge has already shipped to `main`, so each is a pre-merge checklist item.

### `@types/vscode` must not exceed `engines.vscode`

`vsce package` / `vsce publish` reject the build when `devDependencies.@types/vscode` declares a higher version than `engines.vscode` (`ERROR @types/vscode ^A greater than engines.vscode ^B`). The two are a matched pair: `engines.vscode` is the minimum VS Code the extension supports, and you must not type-check against an API surface newer than that floor.

- bump them in lockstep, always upward. Every dependency wave takes the latest `@types/vscode` (through ncu, like any other dependency) and, in the same change, raises `engines.vscode` in the root `package.json` to `^<same major>.<same minor>.0`. The nested `client/extension/package.json` carries an `engines.vscode` too; vsce never reads it, but it is raised with the root so the two do not drift. Never pin `@types/vscode` down to avoid the raise. This is a standing operator decision (2026-09-11), not a question to put to the operator on each wave: the minimum supported VS Code tracks the current release by choice.
- this fails only at publish time, which in this repo is *after* `merge-main.sh` has fast-forwarded `main`. `/prod-ready` does not catch it (lint, build, jest, and playwright never invoke `vsce`), so a mismatch surfaces mid-deploy with `main` already advanced. Treat the pairing as a pre-merge checklist item on any `@types/vscode` bump.

### A dependency-specifier change must regenerate the lockfile

CI runs `pnpm install` with `CI=true`, which pnpm treats as `--frozen-lockfile`: it aborts (`ERR_PNPM_OUTDATED_LOCKFILE`) when a `package.json` dependency **specifier** does not match the one recorded in the matching `pnpm-lock.yaml`. The root `postinstall` cascades a `pnpm install` into `client/extension`, `client/webview` and `client/webview/src/notethink-views`, so all four package/lockfile pairs must stay in sync; a mismatch in any one fails every workflow at "Install dependencies".

- Regenerate and commit the matching `pnpm-lock.yaml` in the same commit as any specifier change (pinning `@hello-pangea/dnd` from `^18.0.1` to `18.0.1`, say). When the resolved version is unchanged, the only diff is the `specifier:` line.
- Match CI's pnpm major: both workflows run `pnpm/action-setup@v4` with no `version` input, so CI installs the pnpm that the root `package.json` `packageManager` field pins. A newer local pnpm can add format-only fields (`libc:`) that CI's may reject; when only the specifier moved, a one-line hand-edit of the `specifier:` line is the minimal, version-safe fix.
- `/prod-ready` runs a non-frozen local install and never catches this.

### CI skips Playwright browser downloads

`release.yml` and `publish.yml` set `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`. CI only lints, builds, packages and publishes, but `@playwright/browser-chromium` (pulled in transitively by `@vscode/test-web`) otherwise downloads Chrome during `pnpm install` and hangs until the job timeout cancels the run. Do not remove the env var; if a CI job ever needs browsers, run `playwright install` as an explicit step instead.

### The package never carries a local env file

`vsce` and `ovsx` package every file in the working tree that `.vscodeignore` does not exclude, untracked files included, so an uncommitted `.env.dev` would ship inside the public `.vsix` while git, and every exposure check that reads git, stays clean. `.vscodeignore` excludes `.env*`, and `merge-main.sh` lists the package with `vsce ls` before it moves `main`, stopping if any `.env` file is in it. A new untracked file that holds local configuration is excluded in `.vscodeignore` in the same change, and confirmed absent with `pnpm exec vsce ls --no-dependencies`.
