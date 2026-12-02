# NoteThink Coding Standards

**This is notethink's rulebook. Read it at the start of any session that touches `notethink`, and re-read the relevant section before a commit, push, merge, version bump, refactor or new-file placement rather than recalling it from memory.** If a rule you expect is missing, flag the gap and ask whether to add it here; do not fall back to training-data defaults.

**Workspace-wide process** (story lifecycle, version bumps, commit policy, git workflow, the releaseable-state gate, dev-server lifecycle) lives in [`../AGENTS.md`](../AGENTS.md). This file holds only notethink's deltas from the shared coding standards.

Read the matching standard in `lightenna-iac/docstech/standards/` ([index](../lightenna-iac/docstech/standards/README.md)) before naming, layout, TypeScript, logging, testing or verification work.

**notethink is a VS Code extension**, so [`NEXTJS.md`](../lightenna-iac/docstech/standards/NEXTJS.md) and [`DATABASE.md`](../lightenna-iac/docstech/standards/DATABASE.md) do not apply, and only the environment-variable part of [`SECURITY.md`](../lightenna-iac/docstech/standards/SECURITY.md) does. The extension host and the webview are different runtimes with different logging stacks, which is where most of the deltas below come from.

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

Internal names (variables, functions, types, in-memory shapes, transient extension-webview messages) need no check. Reason: a config namespace named for one view (`notethink.folderView.*`) stops describing its settings once they apply to every view, and by then it is in users' `settings.json`. When in doubt, ask.

### `stable_id` field: the title slug

Every note has a `stable_id`. A story's id is the slug of its title, which `storyStableIdSlug` derives at parse time and never writes to the file. Use it for React keys, kanban drag projections and any intra-session matching.

An authored `[](?id=slug)` linetag overrides the slug and is frozen once written, so write one only to tell apart two stories in one file whose titles give the same slug, never as a habit. NoteThink does not resolve `[[…]]` (the parser has no wiki-link extension), so `[[x]]` renders as literal text. Decision rules: [AUTHORING_GUIDE.md > Stable ids: the title slug](./AUTHORING_GUIDE.md#stable-ids-the-title-slug).

Dividers: a `--- label ---` line ends the story above it and is never a note of its own or part of any body, so a view that lists stories needs no case for it. Every note lists the file's dividers as `file_dividers` (`dividerops.ts`), and a view places the ones that separate its cards through the board line slots (`boardLineSlotsForNotes`), not a render path of its own. The build target line is the one movable divider: the host reads it from the board (`parseBoardLayout`) and moves only its text (`planBoardMove`), tagging no story, and the view mounts the drag through `BoardLines`' `drag` and `slot` props, never a second line. The batch line is a divider with `batch` set (`isBatchDivider`), never movable and never read as a build target. Rules: [AUTHORING_GUIDE.md > Divider lines](./AUTHORING_GUIDE.md#divider-lines).

### A `seq` is valid only within the render pass that derived it

`note.seq` is a document-order index, reassigned on every parse and again by `mergeAggregateRoot` whenever the per-file trees are re-interleaved. It addresses a position in the current tree, not a note.

**A merged seq happening to be stable across updates changes nothing here.** `mergeAggregateRoot` numbers each story's subtree on a fixed grid (`storySeqBase`) as a performance property, not an identity one.

**If a value crosses an update boundary - cached in a `useMemo`, written to view-managed state, stashed in a ref, or emitted into the DOM for a later effect to look up - it must be a `stable_id` (identity) or a source offset (position), never a `seq`.** Resolve it back to a `seq` on read, against the tree you are about to render. Same-pass use is fine and cheapest: `focused_seqs` and `resolveCaretTarget`'s `v<view>-n<seq>` element id are derived and consumed in one render.

A React key crosses an update boundary too: a bare `seq` key hands a renumbered note the previous occupant's component state. `DocumentView` and `renderBodyItems` therefore key by `stable_id ?? seq`, where the `?? seq` is unreachable defensive cover and no licence to key by `seq`; raw mdast body nodes key by source offset.

There is no mechanical check. The tell is a `seq` on the right-hand side of an assignment that outlives the render (a dependency array, a `setViewManagedState` payload, a `useRef`, a `data-` attribute paired with a stored lookup key). Reason: it has surfaced as a user-visible bug that looks like a caching or scrolling fault. `writeViewInteractionState` and `resolveParentContextNote` are the fixed forms.

## Import Organization

Canonical: [`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md) > Import placement and > Import organisation: every `import` at the top, one statement per module, an inline dynamic `import()` only with a comment saying why a static import will not do, and grouping freeform. One house habit, not a requirement: where a webview file imports `debug`, that import leads the list.

## Code Style

### Function length and decomposition

- **Aim for at most 30-35 lines of function body.** Guidance, not a hard cap: a flat data literal or a single unavoidable dispatch can run longer, but branching logic past that length is almost always hiding extractable steps.
- **Extract by responsibility, at a genuine seam** (validation, transformation, output, a self-contained sub-algorithm), so the caller reads as a sequence of named steps.
- **The target is explicit inputs and outputs, not the number.** A 40-line function whose inputs are parameters and whose output is a return value is fine; a 25-line one reaching into ten ambient mutable variables is not.
- **Put the explanation in the header block above the function**; narrating each step inline means the steps want to become named functions.
- **A long function whose inner closures share its mutable state becomes a class**: the state becomes private fields and the closures methods, each with explicit dependencies. This is the fix for stateful non-React code.
- **In React, decompose into custom hooks (`useFolderDocs()`) and child components (`<KanbanBoard>`)**, never into plain helpers wrapping hook calls, and never by splitting at an arbitrary line.

### Block organisation

No blank line between two statements inside a block, a blank line before a comment line included ([`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md) > Blank lines, taken unmodified). `client/webview/src/blankLines.test.ts` enforces it over `client/` with no allowlist.

### Braces

Always brace a control structure, a one-statement body included: `if (is_valid) { processItem(); }`, never `if (is_valid) processItem();`.

### Comments

Canonical: [`../AGENTS.md`](../AGENTS.md) > Code conventions > Comment style, and the dash ban in > Dashes. Lint enforces what is checkable (`eslint-rules/`): `local/no-consecutive-line-comments`, `local/no-midfunction-block-comments` and `local/comment-style`, whose header lists its checks. notethink extras:

- a single-line `//` comment takes no trailing period unless it holds more than one sentence; a `/* */` or `/** */` header block is prose and takes normal capitalisation and punctuation
- a section divider inside a data structure takes the `// --- purpose ---` shape and introduces two or more fields with one purpose, or groups a deliberate absence of related fields; a comment explaining one field moves to the type's header block

## TypeScript Guidelines

Canonical: [`TYPESCRIPT.md`](../lightenna-iac/docstech/standards/TYPESCRIPT.md) and [`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md). notethink deltas:

- **Annotate the parameters and return type of every named function**; only a simple arrow function (`const double = (n: number) => n * 2`) may leave its return to inference.
- **Loop safety has one exception here.** [`LOGGING.md`](../lightenna-iac/docstech/standards/LOGGING.md) > Loop safety bans unbounded loops. A `while` driven by a strictly-progressing finite iterator needs no counter, because it terminates by construction: `regexp.exec(str)` with a non-zero-width pattern, `TreeWalker.nextNode()`, and a stack or queue drain that only `pop()`s. Anything that could stall (an unbounded condition, a zero-width match) still takes a bound.

## Logging and Error Handling

Canonical: [`LOGGING.md`](../lightenna-iac/docstech/standards/LOGGING.md). One stack per runtime:

- **The extension host** (`client/extension/**`) logs through `writeToLog` / `writeToErrorLog` (`client/extension/src/lib/errorops.ts`, over a `vscode.LogOutputChannel`).
- **The webview and `notethink-views`** have no output channel: they log through `debug`, and a render failure that should reach the host posts a `renderError` message to the extension.

**A caught error that is intentionally non-fatal must still be logged, never silently swallowed**, and `console.*` is not the logger in either runtime (workspace `AGENTS.md` > No `console.log` in committed code):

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

**`debug` is optional**: never add or remove one as a review action. Two deltas from LOGGING.md:

- **The namespace is area-based**, `nodejs:<area>:<File>`, where `<area>` is the bundle (`notethink` for the webview app, `notethink-views` for the component library) and `<File>` the source basename: `Debug("nodejs:notethink-views:KanbanView")`. The shared path-derived form does not fit this repo's bundle boundaries.
- **It belongs to the webview bundles.** Reaching for `Debug` in the extension host usually means reaching for the wrong stack; `client/extension/src/lib/pathops.ts` is the one extension-host module that imports it. Type-only modules never import it.

Webview `debug` output is captured to no file: enable it with `localStorage.debug = 'nodejs:*'` in "Developer: Open Webview Developer Tools".

### Reading VS Code logs

**The CLI-readable runtime log is `notethink-extension.log` in the extension's own VS Code log directory, `vscode.ExtensionContext.logUri`**, never the user's open workspace folder: a shipped extension must not litter the user's project with log files. `initLogDir(context.logUri)` in `activate()` sets it up, and every `writeToLog` / `writeToErrorLog` (and `logEditTextChanges`) is mirrored there. NoteThink is a web-worker extension (publisher `NoteThink.notethink`), so on Linux:

```bash
LOG=$(ls -t ~/.config/Code/logs/*/window*/exthost/webWorker/NoteThink.notethink/notethink-extension.log 2>/dev/null | head -1)
tail -f "$LOG"
```

On macOS the root is `~/Library/Application Support/Code/logs/`, with the same tail.

- **Dev-only, off by default.** The file logger is gated by the `NOTETHINK_DEV` webpack define (`process.env.SELFINSPECT_ENV === 'dev'`, never `NODE_ENV`), which `build` and `watch` set and the marketplace `package` build leaves unset, so the logger is dead-code-eliminated and a shipped extension never fills a user's disk with logs.
- **A rolling buffer** (`LOG_BUFFER_MAX`, `LOG_FLUSH_MS` in `client/extension/src/lib/errorops.ts`).
- **VS Code makes a new session directory each time it starts**, so re-resolve the path with the `ls -t` line every time.
- **`activate()` writes one info line at startup** (`NoteThink <version> activated (<dev|production> build)`), so after a dev reload a missing or empty file means the logger did not start or the window is not running that build, never a quiet session.
- **A `notethink-extension.log` in the repo root or a parent directory is stale litter** (gitignored as spurious): delete it, do not read it.
- **Desktop only.** The logger writes through `vscode.workspace.fs`, so in a web host (vscode-web, notegit's workbench) read the browser devtools console instead.
- The "NoteThink" `LogOutputChannel` (View > Output > NoteThink) carries the same stream and persists as `NoteThink.log` beside it; prefer `notethink-extension.log` for CLI reads.

**Two log streams, two homes - do not conflate them:**

| Stream | Home |
|---|---|
| Runtime / behaviour | `notethink-extension.log` under `logUri`, above |
| Build / watch (webpack) | `test-results/dev.log` in the repo (gitignored), where `/open-dev` redirects `pnpm run watch` |

Never route build output to `/tmp`: it is ephemeral, and each stream has one documented place.

## Security

notethink has no server-side component, database or user accounts, so only [`SECURITY.md`](../lightenna-iac/docstech/standards/SECURITY.md)'s environment-variable rules apply, to the build and publish scripts: never put a secret in `argv` or in a committed file. What may be committed at all, docs and story boards included, is governed by [`AGENTS.md`](AGENTS.md) > This repository is public. Anything the extension writes to a user's `settings.json` is public by construction (see [Permanent name check](#permanent-name-check)).

## Framework: VS Code extension and React webview

### Component structure

Hook return values are snake_case and the functions a hook returns are camelCase ([`NAMING.md`](../lightenna-iac/docstech/standards/NAMING.md)). A component body runs hooks, effects, handlers, early returns, then render.

### View interaction state: latest-click-wins with the editor as tiebreaker

Per-view interaction state has two layers, and the editor wins ties. A view gesture (click, drag, keyboard nav) writes `view_focused_ids` / `view_selected_ids` straight into view-managed state, so it lands immediately. The editor-derived match (caret in note, per doc and source position) overrides it whenever it produces a result, because almost all editing happens in the editor. The view-driven layer covers the gap before the editor's `selectionChanged` round-trip and the case where the editor has no opinion (its active doc is outside the aggregated set, or the caret is outside every note).

- **The editor takes DOM focus.** A `revealRange` / `selectRange` posted by the view routes through `vscode.window.showTextDocument(..., { preserveFocus: false })`, so the webview never captures keystrokes the user expects to land in the editor.
- **The viewer shows the editor's caret and takes no keys.** `VirtualCaret.tsx` draws the editor's caret and never focuses, scrolls, posts `editText` or arms on a click in a production build. Click-to-arm, the hidden input and relayed edits are the typing prototype, which runs only when `NOTETHINK_DEV` is set (`virtualCaretEnabled()`); the production half is covered by `playwright/specs/*.prod.spec.ts`.
- **The view follows the editor.** When the editor moves to a different note, for any reason, the view's focused and selected state follows on the next derivation, even over an earlier view click.
- **Matchers work across every aggregated doc.** Editor-driven decoration must not assume one coordinate space: match on per-doc origin metadata (`origin.doc_path` + `origin.source_position`) so one algorithm serves `current_file` and `folder` modes with no `integration_mode` branch.

Reason: a view aggregates N files while the editor has one active doc, so editor-only state never confirms outside that doc, and click-pinned state goes stale the moment the user types. Canonical: `client/webview/src/notethink-views/src/components/views/generic/useViewHandlers.ts` (the click dispatcher, through `writeViewInteractionState` in `lib/viewstateops.ts`) and `useViewContext.ts` beside it (`resolveFocusedNote`, from `lib/noteops.ts`).

### The scroll contract: the viewer moves only for the user

**The viewer scrolls itself only in answer to a user action it is interpreting** (operator decision). A re-render or a data refresh is never a reason to scroll: a board file rewritten on disk, a folder rescan, an activity snapshot, a pending-work tick, the agent clock or settings arriving all leave the reader where they are. Cards may move, groups reorder and lines shift around the reader; the viewport does not.

- **Every scroll write that moves the viewer goes through `scrollForCause`** (`lib/scrollops.ts`), which takes a named cause, logs it under `nodejs:notethink-views:scrollops`, and refuses a write with none. A new call site that scrolls the page, a group or a board must name its cause, never write `scrollTop`, `scrollBy` or `scrollIntoView` directly. Scrolling inside one card's clipped body (`useMarkdownNoteBodyScroll`) is not moving the viewer, and drag autoscroll belongs to the drag library while the user drags.
- **The causes are `editor-caret`, `view-focus`, `drawer-toggle` and `hold-place`**, each defined in the `ScrollCause` header. A scroll that frames a note needs a focus a user set: the scope-note fallback in `useViewContext` carries no `focus_source`, so the gate refuses it.
- **Key a framing effect on the input the user changed** (the editor caret head, the view's focused id or virtual caret), never on `focused_notes` or `focused_seqs`, which are rebuilt on every render.
- **A caret the host resends after a document change follows the text, not the user.** `PanelSession` marks it `follows_document`, and the view frames nothing for it, so an agent's edit above the caret does not move the viewer.
- **Keep the reader's place when the board changes above them.** Browser scroll anchoring holds plain flow (`scroll-hold.spec.ts`); a windowed group's absolutely positioned rows defeat it, so `VirtualizedKanbanColumn` matches a change above the reader's card with an equal `hold-place` scroll, in the reader's group only.

### Focused-note scroll framing

When a user action focuses or selects a note, `useScrollToCaret` (`viewhooks.ts`) frames it:

- **The highlight ring is visible on every edge, never cropped.** `getBoundingClientRect` excludes the ring's `outline`, so the scroll reserves space for it, measured against the scroll container's client size, not the window's.
- **A note that fits** the viewer shows whole, ring included; **one wider or taller** than the viewer anchors top-left.
- **A highlighted card's action tray is part of what is framed.** `NoteActionTray` hangs past the ring, so the scroll reserves room for its box (found by `ACTION_TRAY_ATTRIBUTE`) and no group or column may clip it.
- Revealing the caret line inside a clipped note body belongs to `useMarkdownNoteBodyScroll`, not this hook.

The recurring regression is a ring cropped on the left edge of a card flush against the scroll container: verify by focusing a card in the leftmost column.

### Every card type works in every view

A view decides how notes are laid out and a card how one note is drawn, chosen independently, so any card type must work in any view ([`AUTHORING_GUIDE.md`](AUTHORING_GUIDE.md) > Card types makes that promise to users).

- **Design a view to take any card.** A view may give each card room, such as the target height and width a group solves, but never branches on which card type fills it.
- **Design a card to sit in any view.** A card draws one note and never assumes the group, column or document flow around it.
- **The first view a card type is tried in is a test surface, not its home** (operator decision). A card type is finished when it works in every view.

Canonical: the header of `components/notes/cardregistryops.ts`, and `AutoView.tsx`, which resolves the card axis independently of the view.

## File Organization

**notethink has no root `src/`.** Establish which source root you are in first: `client/extension/src/` (the extension host: LogOutputChannel logging, VS Code API, no DOM), `client/webview/src/` (the React webview: `debug` logging, no `fs`), or `client/webview/src/notethink-views/src/`, a nested package with its own `package.json`, `rollup.config.js` and tsconfig.

**`notethink-views/src/core.ts` is the renderer-neutral entry point**: the parser, the note tree, the view registry, the edit calculators and the message types, for a renderer that is not the React webview. Nothing reachable from it may import React, a stylesheet or a `.tsx` file, or touch the DOM as it loads; `core.test.ts` walks its import graph and fails when one is. Rollup builds it to `dist/core/index.js`, which must load in a page, a worker and Node alike, so its config asks for each dependency's `worker` build. Its export list is public API of a published package, so adding or renaming an export goes through the [permanent name check](#permanent-name-check).

File naming follows [`CODE_LAYOUT.md`](../lightenna-iac/docstech/standards/CODE_LAYOUT.md) > File naming, with these deltas:

- **Types** are `PascalCase.ts` (`NoteProps.ts`). **Styles** are CSS modules beside their component (`components/Spinner.module.scss`); there is no `styles/` directory.
- **A single-operation module** is named `camelCase.ts` after its one export (`convertMdastToNoteHierarchy.ts`, `mergeAggregateRoot.ts`, `globMatch.ts`). Pick one style per module and keep it stable.
- **A component-local helper** sits beside its component (`components/views/kanban/kanbanDragEndPayload.ts`), not in `lib/`.

### Library organisation

The rule is workspace [`../AGENTS.md` > Library organisation](../AGENTS.md#library-organisation-nounopsts); this is its reference write-up. The worked examples:

- **Fold a small helper into the noun its consumers share.** The generic `arraysEqual<T>` lives in `noteops.ts` because both its consumers are note-adjacent, and its docstring says it lifts out the moment a non-note caller appears.
- **Split a junk drawer by noun.** A `utils.ts` was split into `cryptoops.ts` and `docops.ts`.
- **Keep a one-export file only when you can name its second export.** `docops.ts` is the example the >= 4-exports target's escape clause names.
- **A single-operation module keeps its sentence name** (above), and the >= 4-exports target does not apply to it.
- **Constants mirrored across the bundle boundary are the documented exception**, below.

### Mirrored constants across the extension/webview boundary

**`PROTOCOL_VERSION` is mirrored the same way**, in `client/extension/src/constants.ts` and `notethink-views/src/types/Messages.ts`. Raise both together when a message changes meaning or gains a required field; a new optional field does not need it.

A small set of folder-view defaults is duplicated in `client/extension/src/constants.ts` and `client/webview/src/constants.ts`. The two are separate webpack bundles with no shared module graph, so the duplication is the wire contract, and neither side is `*ops.ts`-ified. **The shared subset must agree; the files are not identical.** Shared: `DEFAULT_INCLUDE_FILTER`, `DEFAULT_EXCLUDE_FILTER` and `DEFAULT_GROUP_DISPLAY`, each cross-referenced in a comment on both sides. Every other constant is one-sided by design, so do not push one across unless the extension gains a copy.

## Code Quality

- Extract repeated code, values and UI into shared functions, constants and components.
- Delete unused imports, variables and commented-out code. `@typescript-eslint/no-unused-vars` is at `error` with `^_` ignore patterns for arguments, variables and caught errors, so an unused `const debug` fails lint like any other binding. A leading underscore opts a binding out: use it only where the binding is evidence of something (an unwired format, a captured value whose missing assertion is a tracked bug, a parameter kept as an extension point), always with a comment saying what it is evidence of and which story tracks it.

## Testing Standards

Canonical: [`TESTING.md`](../lightenna-iac/docstech/standards/TESTING.md), and workspace [`../AGENTS.md`](../AGENTS.md) > Testing conventions (no page reloads as workarounds, comment a spec out rather than `test.skip`). notethink deltas:

- **Jest specs sit beside their source**, in three packages each with its own `jest.config.cjs`; `pnpm run test-jest` at the root runs all three. Component tests use React Testing Library.
- **Extension-host tests that need the live VS Code API** run under the `@vscode/test-web` Mocha runner (`pnpm run test-mocha`) in the central `client/extension/src/test/suite/**`, not colocated, because the runner discovers them by directory.

## Working Style

### Present, don't force a decision

When the operator asks to "have a look", "let me see them", "just present them" or "show me the options", present them with a brief honest assessment and stop. Do not follow up with an `AskUserQuestion` (or any other prompt) that forces a choice; the operator will volunteer it. Reserve `AskUserQuestion` for genuinely blocking ambiguity.

### No speculative specs in todo.md

When working through a story's planned phases, do not invent feature specs, phases or tasks beyond what was scoped; they come from the operator. Mention a follow-up that seems worth doing in the wrap-up rather than writing it into `todo.md`.

## Pre-Push Verification

Canonical: [`VERIFICATION.md`](../lightenna-iac/docstech/standards/VERIFICATION.md). All tests must pass locally before pushing; CI runs lint and build only. After any session that changed files, run `pnpm run check` (`package.json`'s `scripts.check` lists what it chains).

### No web dev server

notethink has no `dev` script and no HTTP server: see [`AGENTS.md` > Dev Server](AGENTS.md#dev-server). The Playwright harness (`playwright.config.ts` starts `playwright/harness/serve.mjs`) is test infrastructure, not a dev server.

### Every build runs production React; the extension bundle keeps NODE_ENV unset

The webview config in `webpack.config.js` sets `optimization.nodeEnv: 'production'`, so every build serves React's production build. Outside `package`, `mode` stays `'none'` and `devtool` stays `'source-map'`, so watch rebuilds stay fast and devtools still resolve sources.

**The extension bundle deliberately leaves `process.env.NODE_ENV` undefined.** It carries no React, and `debug()` in `client/extension/src/lib/errorops.ts` is gated on `NODE_ENV !== 'production'`, so pinning it would silence a dev-host convenience for no gain. `NOTETHINK_DEV` is the independent switch (driven by `SELFINSPECT_ENV`, never by `NODE_ENV`).

**React's production build has no profiler timer**, so the `NOTETHINK_DEV` `<Profiler onRender>` logging in `DocumentView.tsx` and `LineView.tsx` is inert. Measure render cost with `pnpm run test-perf`; aliasing `react-dom` to `react-dom/profiling` would put back the cost this pin removes.

### After every code change

**A webview or React source edit changes nothing on screen by itself**, because the extension serves the prebuilt `client/webview/dist/`. After editing under `client/webview/src/`:

1. **Find the live code path first** where a component has several. The breadcrumb trail's single-file branch (`splitPathSegments`) and directory-aggregate branch (`integration_path`) both live in `breadcrumbSegmentsForView` in `notethink-views/src/lib/pathops.ts`, not in `BreadcrumbTrail.tsx`; edit the wrong one and nothing visible changes.
2. Run `pnpm run build` (`build-and-rollup` also refreshes `notethink-views/dist/esm`).
3. **Confirm the edit landed in the bundle**: grep `client/webview/dist/*.js` for a token from it; `React.lazy()` components build into numbered chunks beside `index.js`.
4. Ask the user to **reload the VS Code window**; an open webview keeps the old bundle until then.

**Never report a UI change as done from a source edit alone.** Under `NOTETHINK_DEV` every bundle and chunk URL carries a per-load `?v=<timestamp>` (`getHtmlForWebview`, `chunkLoading.ts`), so a dev reload fetches fresh code. If a change still seems not to apply, confirm the running build through the file log and that the window was reloaded.

## Release & Publishing

`sh/git/merge-main.sh` (staging -> main) is the production release: it fast-forwards `main`, pushes, then publishes to the VS Code Marketplace and Open VSX. The publish scripts read their tokens only from the environment or an uncommitted `.env.dev` (`.env.dev.example` is the template), never from argv, so no committed file names where a token is kept. The invariants below must hold; the first three break the release only *after* the merge has shipped to `main`, so each is a pre-merge checklist item.

### `@types/vscode` must not exceed `engines.vscode`

`vsce package` / `vsce publish` reject the build when `devDependencies.@types/vscode` declares a higher version than `engines.vscode` (`ERROR @types/vscode ^A greater than engines.vscode ^B`). The two are a matched pair: `engines.vscode` is the minimum VS Code the extension supports, and you must not type-check against an API surface newer than that floor.

- bump them in lockstep, always upward. Every dependency wave takes the latest `@types/vscode` and, in the same change, raises `engines.vscode` in the root `package.json` to `^<same major>.<same minor>.0`, and in the nested `client/extension/package.json` so the two do not drift. Never pin `@types/vscode` down to avoid the raise. This is a standing operator decision (2026-09-11), not a question for each wave: the minimum supported VS Code tracks the current release by choice.
- this fails only at publish time, after `merge-main.sh` has fast-forwarded `main`, and `/prod-ready` does not catch it (nothing it runs invokes `vsce`). Treat the pairing as a pre-merge checklist item on any `@types/vscode` bump.

### A dependency-specifier change must regenerate the lockfile

CI runs `pnpm install` with `CI=true`, which pnpm treats as `--frozen-lockfile`: it aborts (`ERR_PNPM_OUTDATED_LOCKFILE`) when a `package.json` dependency **specifier** does not match the one in the matching `pnpm-lock.yaml`. The root `postinstall` cascades into the three sub-packages, so all four package/lockfile pairs must stay in sync.

- Regenerate and commit the matching `pnpm-lock.yaml` in the same commit as any specifier change; when the resolved version is unchanged, the only diff is the `specifier:` line.
- Match CI's pnpm major: CI installs the pnpm the root `package.json` `packageManager` field pins, and a newer local pnpm can add format-only fields (`libc:`) that CI's rejects. When only the specifier moved, a one-line hand-edit of the `specifier:` line is the version-safe fix.
- `/prod-ready` runs a non-frozen local install and never catches this.

### CI skips Playwright browser downloads

`release.yml` and `publish.yml` set `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`, because `@playwright/browser-chromium` (pulled in transitively by `@vscode/test-web`) otherwise downloads Chrome during `pnpm install` and hangs the job. Do not remove it; if a CI job ever needs browsers, run `playwright install` as an explicit step.

### The package never carries a local env file

`vsce` and `ovsx` package every file in the working tree that `.vscodeignore` does not exclude, untracked files included, so an uncommitted `.env.dev` would ship inside the public `.vsix` while git, and every exposure check that reads git, stays clean. `.vscodeignore` excludes `.env*`, and `merge-main.sh` lists the package with `vsce ls` before it moves `main`, stopping if any `.env` file is in it. A new untracked file that holds local configuration is excluded in `.vscodeignore` in the same change, and confirmed absent with `pnpm exec vsce ls --no-dependencies`.
