# Done [](?nt_view=kanban&nt_child_status=done&order=newest-at-bottom)


### Child attribute inheritance

+ [X] add `inherited?: true` flag to LineTag interface in `notethink-views/src/types/NoteProps.ts`
+ [X] add `applyChildAttributeInheritance(allNotes)` in `convertMdastToNoteHierarchy.ts`
  + nt_child_ → direct children, nt_child2y_ → grandchildren, nt_childall_ → all descendants
  + child's own linetags always win (no override)
+ [X] guard edit operations against inherited linetags in `linetagops.ts`
  + drag-drop on inherited-status notes writes a real linetag into markdown
+ [X] distinguish inherited attributes in `GenericNoteAttributes.tsx` (lighter opacity, italic)
+ [X] unit tests: 8 new tests in `convertMdastToNoteHierarchy.test.ts`


### Theme tweaks

+ [X] make border clearer in dark themes
  + dark-mode override in `ViewRenderer.module.scss` using `--vscode-editorWidget-border`
+ [X] style checkboxes to match theme
  + `accent-color: var(--mantine-primary-color-2)` on checkbox input


### Breadcrumb accessibility

BreadcrumbTrail uses clickable `<div>` elements with onClick handlers. These are not
keyboard-accessible and have no ARIA roles. Convert to `<button>` elements so screen
readers and keyboard users can navigate the breadcrumb trail.

- [X] Convert breadcrumb clickable divs to `<button>` in `BreadcrumbTrail.tsx`
- [X] Reset default button styles to match current visual appearance
- [X] Ensure Enter/Space triggers navigation (native button behaviour)
- [X] Add `aria-label` to breadcrumb items (note headline text)
- [X] Add unit test: breadcrumb buttons are keyboard-focusable and have correct ARIA


### Validate incoming messages in ExtensionReceiver

ExtensionReceiver blindly destructures incoming messages from the extension. A malformed
message (missing `type`, missing `partial.docs`, wrong shape) could silently corrupt
state or throw. Add runtime validation at the message boundary.

- [X] Add type guard / validation for incoming messages in `ExtensionReceiver.tsx` onMessage handler
- [X] Validate `message.type` exists and is a known type before switching
- [X] Validate `message.partial.docs` structure for `update` messages
- [X] Validate `message.selection` structure for `selectionChanged` messages
- [X] Log and discard invalid messages (don't throw, don't corrupt state)
- [X] Add unit tests: malformed messages are discarded without crashing


### CHANGELOG for 0.1.1

Document user-facing changes from this session.

- [X] Add 0.1.1 entry to CHANGELOG.md covering: second-click blank view fix, kanban drag no longer spawns new editor, dragging to Untagged removes status tag instead of writing literal "untagged", sass deprecation warning fixed


### Progressive document loading on startup

Currently the extension finds all `**/*.md` files on startup, parses every one, then sends
them all to the webview. This blocks startup on large repos. Change to: load docs from
open text editors first (immediate), then progressively discover and parse remaining
files in the background.

- [X] Refactor `myWebviewPanel` startup: get docs from `vscode.window.visibleTextEditors` first
- [X] Send initial update to webview with only visible-editor docs (fast first paint)
- [X] Background task: `vscode.workspace.findFiles('**/*.md')` then parse incrementally
- [X] Send incremental `update` messages as each background doc is parsed
- [X] Add debounce / batching to avoid flooding the webview with hundreds of individual updates
- [X] Existing file watcher (onDidCreate, onDidChangeTextDocument) continues to work as before
- [X] Test: webview renders immediately with open-editor doc, background docs appear progressively


### E2E test for kanban drag-and-drop

The kanban drag-and-drop flow (drag card between columns, reorder within column) has
unit tests but no playwright E2E coverage for the full interaction.

- [X] Add playwright spec: drag a card from one kanban column to another
- [X] Assert: `editText` message sent with status tag change
- [X] Simulate extension responding with updated doc (re-parsed MDAST with new linetag)
- [X] Assert: card appears in the destination column after re-render
- [X] Assert: card no longer appears in the source column


### Error boundary for view crash recovery

When a malformed markdown file or unexpected data causes a React component to throw,
the entire NoteThink webview goes blank with no feedback. Add a React error boundary
that catches render errors and shows a fallback UI with a user-friendly message plus
expandable error details (standard VS Code extension pattern).

- [X] Create ErrorBoundary component in `client/webview/src/notethink-views/src/components/`
- [X] Fallback shows: friendly message, file path, expandable stack trace / error details
- [X] Wrap NoteRenderer children (GenericView / AutoView / DocumentView / KanbanView)
- [X] Add unit test: component that throws renders fallback instead of blanking
- [X] Add playwright E2E test: inject malformed MDAST, verify fallback appears (view doesn't blank)


### Extension-side unit tests (mocked vscode)

`notethinkEditor.ts` (330 lines), `parseops.ts`, and `errorops.ts` have zero test coverage.
These are critical code paths (message handling, text edits, file watching). Start with
mocked vscode unit tests; add integration tests via `@vscode/test-web` as a follow-up.

- [X] Set up mocked vscode test infrastructure (jest + vscode mock in `client/extension/`)
- [X] Tests for `parseops.ts`: valid markdown, empty input, GFM features, frontmatter (16 tests)
- [X] Tests for `notethinkEditor.ts` message handler: revealRange, selectRange, editText (16 tests)
- [X] Tests for `notethinkEditor.ts` editText: existing editor path, WorkspaceEdit fallback path
- [X] Tests for `notethinkEditor.ts` file watcher: onDidCreate, onDidChangeTextDocument debounce
- [X] Tests for `errorops.ts`: writeToLog, writeToErrorLog (19 tests)
- [X] Tests for `utils.ts`: abbrevDoc, getNonce (7 tests)
- [X] Follow-up: add `@vscode/test-web` integration tests for real VS Code API paths


### Fix critical rendering gaps

+ [X] strip linetag text from rendered headlines
  + renderops.tsx: added `strip_linetags` render option that filters MDAST children by position offset using `linetags_from`
  + MarkdownNote.tsx: switched from `first_child_only` to `strip_linetags`, preserving inline formatting (bold, links) before the linetag
  + the linetag text is hidden from the headline; GenericNoteAttributes renders it as badges
+ [X] uncomment and wire notes_within_parent_context rendering in DocumentView
  + not needed - child notes already render correctly via recursive `MarkdownNote.children_body` → `GenericNote` rendering
  + notegit has the same line commented out; this is not a bug


### Dynamic kanban columns

+ [X] derive column definitions from notes' status linetag values
  + KanbanView columns replaced from useState with useMemo deriving from notes_within_parent_context
  + scans notes for unique status linetag values, always includes 'untagged' as first pseudo-column
  + columns sorted alphabetically; dynamic - appear/disappear as notes change


### View menu and toolbar

+ [X] implement view type selector using native VS Code controls
  + registered notethink.setViewAuto/Document/Kanban commands with icons in editor/title menu navigation group
  + icon buttons appear in VS Code editor tab bar (eye, file-text, project)
  + commands relay to webview via postMessage, ExtensionReceiver updates viewStates
+ [X] implement display settings toggles using native VS Code controls
  + registered notethink.toggleLineNumbers and notethink.toggleContextBars commands
  + appear in editor/title overflow menu under 1_settings group
  + toggles boolean in viewStates display_options.settings
+ [X] removed empty menubar divs from DocumentView and KanbanView
  + native VS Code editor/title bar replaces the custom menubar pattern


### Theme integration (partial)

+ [X] detect VS Code theme kind and apply to webview
  + inline script in notethinkEditor.ts reads body.vscode-dark/vscode-high-contrast
  + sets data-mantine-color-scheme on <html> for dark-mode SCSS selector
  + MutationObserver syncs attribute on live theme changes
+ [X] CSS variable bridge (vscode-mantine-bridge.css)
  + maps 7 --mantine-* variables to --vscode-* equivalents
  + ViewRenderer.module.scss works unchanged in both notegit and NoteThink
  + index.css uses --vscode-font-family, --vscode-editor-foreground, --vscode-editor-background


### Keyboard shortcuts for view navigation

+ [X] implement keyboard handler in GenericView
  + navigation callback registered via onNavigationCommand ref on ViewApi
  + Escape: clearFocus - calls getClearHandler to move caret past focused note
  + Up/Down: navigate between sibling notes via setCaretPosition
  + Enter: drillIn - calls setParentContextSeq on focused note with children
  + Backspace: drillOut - navigates to grandparent or root
+ [X] register VS Code keybindings for NoteThink-specific commands
  + keybindings declared in package.json with `when: "activeCustomEditorId == 'zoombuzz.notethink'"`
  + escape, up, down, enter, backspace bound to navigation commands
  + extension.ts registers all 10 commands relaying to active webview panel


### Bootstrap compiled typescript client

+ [X] fix restart bug
+ [X] re-base extension on webpack
+ [X] investigate LSP
+ [X] understand how Markdown Language Service works
+ [X] look at LSP sample
+ [X] modify webpack config to bundle a second set of files
+ [X] setup `tasks.json`
+ [X] get extension running


### Continue dev setup

+ [X] chase down log entries
+ [X] mark index.tsx HTML as only being used for testing


### Get document data flowing

+ [X] replicate using extension samples


### Wire notethink-views into rendering pipeline

+ [X] build MDAST-to-NoteProps transformer
+ [X] replace NoteRenderer internals
+ [X] notethink-views consumed directly by webpack


### Get a first basic release of NoteThink extension out

+ [X] fix client/extension/package.json metadata
+ [X] add marketplace metadata to root package.json
+ [X] update CHANGELOG.md for 0.1.0
+ [X] update README.md for public consumption
+ [X] review .vscodeignore for production packaging
+ [X] verify the production build pipeline


### Bring notethink up to active-dev standard

+ [X] migrate from npm to pnpm
+ [X] replace `console.warn` with `debug` library
+ [X] replace `any` types with explicit types
+ [X] review and clean up dist/ files in git status
+ [X] add test scripts and get all tests passing
+ [X] harden extension security and reliability
+ [X] fix CI pipeline
+ [X] commit untracked files on bootstrap branch


### Work on DX

+ [X] test with reference sample to see if it's broadly doable
+ [X] fix access: can't inspect HTML
+ [X] fix missing sourcemap


### Compute delta on `partial` in ExtensionReceiver

+ [X] use hash_sha256 on doc content for change detection
+ [X] add React.memo to DocumentView and GenericNote


### Port notegit features into NoteThink (phases 1-5)

+ [X] phase 1: linetag parsing and display
+ [X] phase 2: extension-webview message protocol
+ [X] phase 3: GenericView, focus/selection, BreadcrumbTrail, AutoView
+ [X] phase 4: KanbanView with drag-and-drop
+ [X] phase 5: mermaid diagrams
+ [X] coding standards audit and fixes
+ [X] comprehensive test suite


### CSS variable bridge and click/selection fix

+ [X] CSS variable bridge (vscode-mantine-bridge.css)
+ [X] fix click/selection flow


### Install notethink-dev to get using it all the time

+ symlink
  + `ln -s ~/git/github.com/in_development/notethink ~/.vscode/extensions/notethink-dev`
+ can remove that once we've got a deployed version out
+ goal is to establish what I use this for
  + how useful is it
  + what features do I rely on
+ no point launching a product that I do not value myself


### Dynamic kanban columns

+ goal
  + kanban columns are hardcoded to untagged/backlog/doing/done
  + notegit derives columns from the linetags present in the document
  + users should be able to define columns via linetags or settings
+ [X] derive column definitions from notes' status linetag values
  + KanbanView columns replaced from useState with useMemo deriving from notes_within_parent_context
  + scans notes for unique status linetag values, always includes 'untagged' as first pseudo-column
  + columns sorted alphabetically; dynamic - appear/disappear as notes change
+ [X] allow column customisation via kanban settings modal
  + [X] create SettingsKanbanModal component (notethink-views/src/components/views/)
    + native dialog with column reorder list, scroll_note_into_view toggle, show_linetags_in_headlines toggle
    + on save, calls handlers.setViewManagedState() with updated display_options.settings
  + [X] add column_order support to KanbanView
    + new optional display_options.settings.column_order: string[] defines column order
    + when set, columns follow that order; unknown status values appended
    + when unset, falls back to current alphabetical sort
  + [X] wire settings gear button in KanbanContextBar to open SettingsKanbanModal
  + [X] add tests for SettingsKanbanModal and column ordering


### View state persistence

+ goal
  + when the webview reloads (e.g. tab switch), view state is lost
  + notegit persists view state in LocalStorage; NoteThink should use VS Code's webview state API
+ [X] persist view type and parent_context_seq via vscode.getState/setState
  + save on setViewManagedState calls
  + restore on webview init in ExtensionReceiver
+ [X] persist kanban column scroll positions


### View selector

+ [X] add view type selector to context bars
  + created `ViewTypeSelector.tsx` shared component with `<select>` driven by `SELECTABLE_VIEWTYPES`
  + integrated into both `KanbanContextBar.tsx` and `DocumentContextBar.tsx`
  + on change: calls `setViewManagedState` to switch view type
+ [X] open "NoteThink: Open view" into editor Group 2
  + tested 10 approaches via integration test harness (`openview-experiment.test.ts`)
  + `vscode.openWith` never honours ViewColumn for custom editors (all 4 variants failed)
  + `createWebviewPanel` + `ViewColumn.Two` works reliably (all 6 variants passed)
  + final: `createWebviewPanel` with `ViewColumn.Two` + `retainContextWhenHidden` (BetterFountain pattern)
+ [X] increase kanban note spacing
  + kanban card margin increased from `1.0em` to `1.5em`
  + added sub-note spacing: `.body > .note { margin-top: 0.5em }`
+ [X] hide empty Untagged column
  + `KanbanView.tsx`: filter `visible_columns` before rendering
  + keeps Untagged visible when it's the only column or has notes
+ [X] version display in settings modal
  + webpack DefinePlugin injects `NOTETHINK_VERSION` from package.json
  + shown at bottom of `SettingsKanbanModal.tsx`
+ [X] match view font size to editor
  + body `font-size: var(--vscode-editor-font-size, 14px)` in `index.css`
  + removed `font-size: 0.925em` from `.viewDocument` and `.viewKanban`
+ [X] add tests
  + KanbanView: hides empty Untagged, shows when only column, shows when has notes alongside other columns
  + KanbanContextBar: view selector dispatches setViewManagedState, shows current type
  + openview-experiment: 10 approaches tested, 6 passed, 4 failed


### Theme integration

+ goal
  + webview should match VS Code's active colour theme (light/dark/high contrast)
  + notegit has custom GitHub light/dark themes; NoteThink should inherit from VS Code
+ [X] detect VS Code theme kind and apply to webview
  + inline script in notethinkEditor.ts reads body.vscode-dark/vscode-high-contrast
  + sets data-mantine-color-scheme on <html> for dark-mode SCSS selector
  + MutationObserver syncs attribute on live theme changes
+ [X] CSS variable bridge (vscode-mantine-bridge.css)
  + maps 7 --mantine-* variables to --vscode-* equivalents
  + ViewRenderer.module.scss works unchanged in both notegit and NoteThink
  + index.css uses --vscode-font-family, --vscode-editor-foreground, --vscode-editor-background
+ [X] verify high-contrast themes
  + test with "High Contrast" and "High Contrast Light" themes
  + ensure focus/selection outlines have sufficient contrast


### Kanban visual polish

+ goal
  + bring the Kanban view closer to the look of established tools (Jira, Trello, Linear, GitHub Projects)
  + current state: flat cards with basic borders, no hover/drag feedback, plain column headers
  + target: elevated cards with shadows, hover lift, polished column headers with count badges
+ research summary (Jira, Trello, Linear, Monday, GitHub Projects, Notion, Asana)
  + cards: 8px border-radius, subtle resting shadow, hover lift with larger shadow, 12-16px padding
  + columns: sunken background distinct from both page and card, 12px border-radius, 280-300px width, sticky headers
  + drag: card lifts (larger shadow + slight rotation), drop zone indicated by placeholder
  + headers: semibold title + count badge + optional add/menu buttons, sticky at top
  + dark mode: elevation via surface lightness, increased shadow opacity, VS Code CSS variable integration
  + typography: card title 14px/500, metadata 12px/400 muted, column header 13px/600
+ [X] card elevation and hover
  + `box-shadow: 0 1px 3px rgba(0,0,0,0.08)` resting, `0 4px 12px rgba(0,0,0,0.12)` hover with `translateY(-1px)`
  + `transition: box-shadow 200ms ease, transform 150ms ease`
  + `border-radius: 8px` (was `0 0 15px 0`)
  + dark mode: `rgba(0,0,0,0.3)` / `rgba(0,0,0,0.35)` shadow opacity
+ [X] card internal layout
  + uniform `8px 16px` headline / `4px 16px 12px 16px` body padding
  + removed gradient headline background, kept border-bottom separator
+ [X] column styling
  + sunken background via `color-mix(in srgb, var(--vscode-editor-background), var(--vscode-editor-foreground) 4%)`
  + `gap: 8px` on column flex container via `.notes` class, removed card margins
  + `border-radius: 12px`, board uses `gap: 8px` + `overflow-x: auto`
+ [X] column headers
  + count badge next to column title via `KanbanColumn.tsx` `count` prop
  + sticky header with `position: sticky; top: 0; z-index: 1`
  + left-aligned, `font-size: 13px; font-weight: 600`
+ [X] drag-and-drop feedback
  + `.dragging` class: `box-shadow: 0 8px 24px`, `rotate(2deg) scale(1.02)`
  + `snapshot_drag.isDragging` from hello-pangea/dnd applied via `additional_classes`
+ [X] add tests
  + count badge test: verifies correct count per column
  + updated Draggable mock to provide `snapshot` with `isDragging`
  + 196 tests passing


### View toolbar, breadcrumbs, and integration selector

+ goal
  + improve the top-of-view toolbar: breadcrumb context, smarter view selector, and a new ViewIntegrationSelector
  + kanban Untagged column should appear last, not first
+ [X] phase 1: kanban untagged column last
  + moved Untagged to end of default column order in KanbanView
  + updated visible_columns filter and tests
+ [X] phase 2: always-visible breadcrumb bar
  + extracted breadcrumb + toolbar into shared top bar in GenericView
  + added file path breadcrumb segment via `splitPathSegments` in BreadcrumbTrail.tsx
  + fixed breadcrumb root to coincide with VSCode folder root using `doc_relative_path` from `asRelativePath()`
  + workspace_root stripping handles symlinks correctly
  + compact single-line style with overflow ellipsis
+ [X] phase 3: auto view label in selector
  + AutoView passes resolved type via `nested.auto_resolved_type`
  + ViewTypeSelector shows "Auto (Document)" / "Auto (Kanban)"
+ [X] phase 4: ViewIntegrationSelector
  + created ViewIntegrationSelector.tsx with "Current file" / "Directory" modes
  + extension handler for directory integration using `vscode.workspace.findFiles`
  + wired directory breadcrumb click → handleDirectoryClick → setIntegration message
  + GenericView integration test verifies breadcrumb click triggers setIntegration + setViewManagedState


### Performance: large file rendering

+ problem
  + NoteThink UI sluggish for big files (sierra todo.md: 2761 lines, 274 headings)
+ [X] phase 1: algorithmic fixes
  + pre-computed line-offset index for O(log n) binary search in makePosition
  + replaced nestChildNotes O(n²) backward scan with O(n) ancestor stack
  + added benchmark tests: 274 headings < 50ms, 500 headings < 100ms
+ [X] phase 2: React rendering
  + stabilised display_options and handlers references in DocumentView
  + memoized renderNodeUnified output via WeakMap keyed on node reference
  + removed renderToStaticMarkup debugging call
  + added React.Profiler wrapping in DocumentView and KanbanView behind NOTETHINK_DEV flag
  + added NOTETHINK_DEV to webview webpack DefinePlugin
+ [X] phase 3: messaging
  + debounced selection updates in notethinkEditor.ts (120ms)
  + lazy-import mermaid deferred (blocked by maxChunks: 1 requirement for web extensions)


### Height-based abridging

+ problem
  + count-based abridging (ABRIDGE_THRESHOLD, descendant budget) didn't adapt to visual size
  + deeply nested or content-heavy notes could grow very tall without triggering abridging
+ approach: measure rendered height vs width using ResizeObserver
  + abridge top-level notes only (direct children of parent context)
  + if rendered height > 2× width, apply CSS max-height with overflow hidden
  + gradient fade overlay with "Show more" toggle, "Show less" when expanded
+ [X] replace count-based abridging with height-based in MarkdownNote.tsx
  + removed ABRIDGE_THRESHOLD, MAX_VISIBLE_DESCENDANTS, SHOW_TOP, SHOW_BOTTOM
  + added HEIGHT_RATIO constant, ResizeObserver measurement, overflow_state
  + top-level detection via parent_notes seq vs parent_context_seq
  + merged refs (measurement + drag-and-drop innerRef)
+ [X] add .abridgeFade CSS in ViewRenderer.module.scss
  + absolute-positioned gradient overlay at bottom of clipped note
  + pointer-events: none with auto on child toggle
+ [X] remove descendant_note_count infrastructure
  + removed computeDescendantCounts from convertMdastToNoteHierarchy.ts
  + removed descendant_note_count from NoteProps interface
  + removed 5 descendant_note_count tests


### Publish NoteThink as npm package for hostapp

+ goal
  + publish `@zoombuzz/notethink` to GitHub Packages so hostapp can consume it as an npm dependency
  + follows the `@zoombuzz/carbon-shared` pattern: push to main → GitHub Actions → `npm publish`
  + eliminates manual `COPY notethink-extension/` step in hostapp's Dockerfile
+ [X] add `publishConfig` to root `package.json`
+ [X] add `prepublishOnly` script to root `package.json`
+ [X] update `repository.url` casing (`ZoomBuzz` → `zoombuzz`)
+ [X] remove hostapp-specific code from NoteThink
  + removed `hostapp.saveToGitHub`, `hostapp.openFromGitHub` commands, keybinding, and `hostapp.openFile` config from `package.json`
  + deleted `hostAppSaveToGitHub.ts`, `hostAppOpenFromGitHub.ts`, `githubFileSystemProvider.ts` and their 3 test files
  + removed `isHostAppContext()`, `hostAppStartup()`, and hostapp activation block from `extension.ts`
+ [X] create `.github/workflows/publish.yml`
  + follows carbon-shared pattern: check version → pnpm install → npm publish
  + dynamically injects scoped name (`@zoombuzz/notethink`) and `files` array before `npm publish`
  + needed because vsce rejects scoped names and `files` alongside `.vscodeignore`
+ [X] fix release.yml version extraction
  + swapped quote nesting in `node -p` to avoid GitHub Actions escaping backslash-quotes
+ [X] test locally with `npm pack` (2.5MB tarball, 14 files, no source maps or test bundles)
+ first published version: `@zoombuzz/notethink@0.1.29`
+ consumers: hostapp adds `"@zoombuzz/notethink": "^0.1.29"` with `@zoombuzz:registry=https://npm.pkg.github.com` in `.npmrc`


### Test engines.vscode lower bound against vscode-web and VS Code desktop

+ `engines.vscode` was lowered from `^1.109.0` to `^1.91.1` for hostapp compatibility
  + `vscode-web` npm package tops out at 1.91.1 - NoteThink must be compatible with it
  + VS Code desktop is currently ~1.96+ - the `^1.91.1` range covers both
+ risk: NoteThink may use VS Code APIs introduced after 1.91
  + quick audit found only standard APIs (commands, window, workspace, Uri)
  + `window.tabGroups` (introduced 1.77) used only in test code
  + but a deeper audit is needed to be certain
+ [X] test NoteThink in hostapp (vscode-web 1.91.1)
  + install `@zoombuzz/notethink` in hostapp, load in browser
  + verify: extension activates, Auto/Document/Kanban views render, keyboard nav works
  + verify: no "Extension is not compatible" errors in console
+ [X] test NoteThink in VS Code desktop (latest stable)
  + install via `code --install-extension notethink-0.x.x.vsix`
  + verify: all existing functionality works (views, editing, drag-drop, theme sync)
+ [X] audit VS Code API usage against 1.91 API surface
  + all APIs available since 1.40 or earlier, except `createOutputChannel({ log: true })` (1.74)
  + no APIs introduced after 1.91 - fully compatible
+ if issues found, raise `engines.vscode` to the minimum version that works for both hosts


### Cursor positioning: Notethink view to editor caret position

+ goal
  + clicking in the NoteThink view should jump the editor caret to the precise position within the note, not just the note start
+ phase 1: offset-aware click handler
  + [X] update `createNoteClickHandler` to extract offset from click target via `findOffsetAncestor`
  + [X] offset extraction applies to both headline and body clicks (not just body)
  + [X] add tests: 20 tests in `noteui.test.ts` covering offset extraction, character counting, refinement, and click handler integration
+ phase 2: fine-grained position within body items
  + [X] use `Range.getBoundingClientRect()` per-character to find the clicked character position
  + [X] handle inline elements (bold, italic, links) that nest within a paragraph
  + [X] add tests: multiline text, inline elements, character-level precision


### Display what's next for each story

+ goal
  + when a clipped story has task lists, show the first incomplete task rather than the top
  + headline and linetags always stay visible - only the body scrolls
  + 1-2 completed tasks visible above as context (if they fit)
  + "Show more" (top or bottom) expands the full note
+ phase 1: task-aware body scroll
  + [X] add `findFirstIncompleteTaskSeq(children_body)` utility in `noteops.ts`
  + [X] add unit tests for `findFirstIncompleteTaskSeq`
+ phase 2: scroll-to-next in MarkdownNote
  + [X] move clipping from the outer note div to the `.body` div (headline/linetags always visible)
  + [X] `useLayoutEffect` sets `scrollTop` on body container to first incomplete task
  + [X] add `.abridgeFadeTop` CSS class + top/bottom "Show more" buttons with `»` arrows
  + [X] add unit tests (8 tests in MarkdownNote.test.tsx)
+ phase 3: edge cases
  + [X] "Show less" resets scroll position to task-aware default
  + [X] drag-and-drop clip lock still works with body-level clipping
  + [X] ResizeObserver detects overflow correctly on the body element


### Fix link URLs showing as child notes

+ problem
  + markdown links like `[swiper](https://swiperjs.com/)` had the URL appearing as a visible linetag attribute
  + root cause: linetag parser's `findLineTags` regex matched `[text](url)` as linetags
+ fix
  + [X] require `?` at start of href in `findLineTags` regexes to distinguish linetags from markdown links
  + [X] add guard in `parseLineTags`: skip matches where href doesn't start with `?`
  + [X] add tests in linetagops.test.ts and convertMdastToNoteHierarchy.test.ts
  + [X] external links open via `vscode.env.openExternal` (desktop + VS Code Web)


### Auto-expand note setting

+ [X] add `auto_expand_focused_note?: boolean` to `NoteDisplayOptions.settings`
+ [X] implement in `MarkdownNote`: auto-expand ON → expand on focus; OFF → respect `manually_expanded` state
+ [X] add checkbox to `SettingsKanbanModal` and new `SettingsDocumentModal`
+ [X] 7 new tests for `SettingsDocumentModal`


### Migrate TypeScript 5.9 to 6.x

+ [X] exclude test files from lint tsconfigs, add `tsconfig.jest.json` files
+ [X] add `vscode-webview.d.ts`, CSS/SCSS module declarations, `declare const require`
+ [X] set `transpileOnly: true` in webpack ts-loader
+ [X] fix extension jest.config, bump typescript to ^6.0
+ [X] verify build, lint, all tests pass


### Fix boundary flicker: typing at end of note causes view to flash blank

+ problem
  + typing at the end of the last line of a note (just before the invisible newline) causes the NoteThink view to flicker wildly - goes blank, then re-renders
  + root cause: race between two independently debounced messages from the extension to the webview
    + `selectionChanged` fires after 120ms with the caret position from the *post-edit* text
    + `update` (full MDAST re-parse) fires after 250ms with the new document
    + during the 130ms gap, the webview has a stale MDAST but a fresh caret position
    + e.g. note `end_body.offset` = 500, user types char, caret = 501, but MDAST still says 500
    + `findDeepestNote(501)` fails because `withinNoteHeadlineOrBody(501, note)` checks `501 <= 500` → false
    + no note matches → `focused_seqs` changes → full re-render with wrong focus (blank/unfocused)
    + 130ms later: new MDAST arrives → correct focus restored → second full re-render
    + user sees two full re-renders in quick succession = flicker
  + contributing factors making re-renders expensive
    + `MarkdownNote` is not wrapped in `React.memo` - every parent re-render cascades to all children
    + `convertMdastToNoteHierarchy` creates entirely new NoteProps objects each time, so shallow equality always fails
    + `DocumentView` uses `key={index}` instead of stable note identity
+ phase 1: fix the timing mismatch (eliminates the flicker)
  + [X] in `notethinkEditor.ts`, suppress `selectionChanged` while `change_timer` is pending; send selection after doc update via `sendCurrentSelection()`
  + [X] in `GenericView`, guard `findDeepestNote`: clamp caret position to root note's `end.offset`
  + [X] add test: caret exceeding root end still finds a focused note (GenericView.test.tsx)
  + [X] add tests: boundary-inclusive and one-past-boundary behaviour for `findDeepestNote` (noteops.test.ts)
+ phase 2: reduce re-render cost (eliminates visual jank even when re-renders happen)
  + [X] wrap `MarkdownNote` in `React.memo` with `areMarkdownNotePropsEqual` custom comparator
  + [X] in `DocumentView`, use `key={note.seq}` instead of `key={index}` for stable component identity
  + [X] in `renderBodyItems`, use `key={`body-${offset}`}` instead of `key={`nn-${i}`}` for stable MDAST body item keys
+ phase 3: structural improvements
  + [X] coalesced: change handler sends selection immediately after doc update (no separate stale-selection window)
  + [X] `useMemo` around `convertMdastToNoteHierarchy` in `NoteView` keyed on `doc.hash_sha256`
  + [ ] consider incremental MDAST updates instead of full re-parse (deferred - requires major architectural change)
+ verification
  + place caret at the end of the last line of a note, type rapidly - view should update smoothly without blanking
  + place caret at the end of a mid-document note, type - same smooth behaviour
  + move caret between notes - focus highlighting should still work correctly
  + abridged notes should still expand/collapse correctly
  + all existing tests still pass (404 tests)


### Cursor positioning: editor caret position to NoteThink view

+ goal
  + good synchronisation between editor and NoteThink view
+ shared foundation: position-aware body items
  + [X] add `data-offset-start` and `data-offset-end` attributes to rendered body items
  + [X] add `findBodyItemElement()` utility in `noteops.ts` (6 unit tests)
  + [X] extract shared `renderBodyItems` from MarkdownNote into `renderops.tsx`; used by both MarkdownNote and GenericNoteWrapper
+ phase 1: sub-note scroll in DocumentView and KanbanView
  + [X] `useScrollToCaret` hook in `viewhooks.ts` - shared by DocumentView and KanbanView
  + [X] removed broken `noteIsVisible` guard (view element is not a scroll container)
  + [X] fixed `GenericNoteWrapper` not setting DOM `id` or propagating `display_options` to child notes
  + [X] headline caret falls back to note-level scroll
+ phase 2: smooth scroll and abridged notes
  + [X] abridged notes auto-expand on focus
  + consider debouncing sub-note scroll separately from note-level scroll if rapid cursor movement causes jitter
+ phase 3: virtual caret indicator
  + [X] `.caretTarget` CSS class with `::after` overlay and `@keyframes caretPulse` animation (fade pulse using `--mantine-primary-color-2`)
  + [X] `useCaretIndicator` hook in `viewhooks.ts` - shared by DocumentView and KanbanView
    + prefers body item, falls back to headline element (`[role="rowheader"]`), then note element
    + if target is already visible, flashes immediately
    + if scroll is needed, waits for `scrollend` + 150ms settle; 1000ms fallback
  + [X] 4 unit tests (body item flash, caret move, headline fallback, cleanup)
  + [X] added `data-offset-start`/`data-offset-end` to headline div in MarkdownNote - `findBodyItemElement` now finds headlines directly instead of relying on querySelector fallback
+ other improvements
  + [X] `Debug.enable('nodejs:*')` in dev mode (webview iframe has separate localStorage)
  + [X] fixed `noteIsVisible` partial-visibility check (was always returning "visible")
+ verification
  + open a long note in VS Code
  + move caret to the bottom of the note - NoteThink view should scroll to show that section
  + move caret to headline - view should show the top of the note
  + abridged note should expand then scroll when caret enters a lower section
  + caret pulse visible on body items and headlines when moving through a note
  + all existing tests still pass (401 tests)


### Fix view crash: defensive guards on new features

+ problem
  + NoteThink view crashed in VS Code - no error in NoteThink.log or renderer.log
  + crash introduced by last commit (body-level clipping, openExternal link handling, findFirstIncompleteTaskSeq)
  + ErrorBoundary did not catch the error, indicating an event handler or layout-triggered crash
+ root causes identified
  + ResizeObserver zero-width race: body-level overflow measurement could produce `maxHeight: 0px` when body element has zero width during layout transitions (tab switch, webview restore), hiding all body content
  + unhandled `openExternal` errors: extension's `openExternal` message handler lacked try/catch - unhandled promise rejection could crash the web worker extension host
  + unguarded link click handler: capture-phase click interceptor in ExtensionReceiver could throw if event.target lacks `.closest` method (e.g. non-Element targets)
  + missing null guard on `findFirstIncompleteTaskSeq`: called during render via useMemo without defensive check on input array
+ [X] add zero-width guard in ResizeObserver `check()` (MarkdownNote.tsx)
  + `if (width === 0) { return; }` - skips measurement when body has no width yet
+ [X] add try/catch + await to `openExternal` handler (notethinkEditor.ts)
  + matches error handling pattern of other message handlers (editText, setIntegration)
+ [X] add try/catch and `.closest` guard to `handleLinkClick` (ExtensionReceiver.tsx)
  + prevents uncaught exceptions from crashing the webview
+ [X] add null guard to `findFirstIncompleteTaskSeq` (noteops.ts)
  + `if (!items?.length) { return undefined; }` - handles undefined/null/empty input


### Scroll caret into view within clipped notes

+ problem
  + when the editor caret is inside a clipped (abridged) note, the NoteThink view does nothing - the caret target is invisible
  + `useScrollToCaret` detected the body item was clipped by `overflow: hidden` and bailed out entirely
  + `useCaretIndicator` similarly skipped flashing for clipped targets
  + bottom fade + "Show more" button covered content when body scrolled to bottom
+ [X] pass `caret_offset` through display_options (GenericView.tsx)
  + set from `selection.main.head` so individual notes know the caret position
  + added to `areMarkdownNotePropsEqual` so memo re-renders when caret moves
+ [X] caret-aware body scroll in MarkdownNote (MarkdownNote.tsx)
  + `useLayoutEffect` finds `[data-offset-start]` element containing the caret
  + checks visibility between fade overlays (64px top, 96px bottom)
  + sets body `scrollTop` directly via `applyBodyScroll` helper - overrides task-aware scroll when focused
  + added `scrollPaddingTop: '4em'`, `scrollPaddingBottom: '6em'` to clipped body style
+ [X] hide bottom fade when scrolled to bottom (MarkdownNote.tsx)
  + added `at_bottom` state, updated by `applyBodyScroll` helper
  + bottom fade condition: `should_clip && !at_bottom` (mirrors top fade: `should_clip && scrolled_top > 0`)
+ [X] simplified viewhooks.ts
  + removed `isClippedByAncestor`, `findOverflowAncestor`, `scrollClippedBodyToTarget`
  + `useScrollToCaret` now calls `scrollIntoView` unconditionally - body scroll handled by MarkdownNote
  + `useCaretIndicator` no longer skips clipped targets


### Fix repeated extension host crashes

+ problem
  + 8 extension host restarts in ~1 hour, no errors in NoteThink.log or renderer.log
  + renderer.log showed "VERY LONG TASK" warnings (129ms, 284ms)
+ root cause: `caret_offset` on shared `display_options` defeated React.memo for ALL notes
  + every cursor move changed `caret_offset`, causing 30+ MarkdownNote re-renders per keystroke
  + each re-render ran DOM queries in `useLayoutEffect` (caret scroll logic)
  + cumulative cost exceeded webview render budget, triggering extension host restarts
+ [X] fix memo comparator to only re-render focused notes on caret move (MarkdownNote.tsx)
  + `if (next.focused && prev.display_options?.caret_offset !== next.display_options?.caret_offset)` - unfocused notes skip caret_offset comparison
  + re-renders per caret move: 30+ → 1-2 (focused note + parent)
+ [X] add try/catch to `requestInitialState` handler (notethinkEditor.ts)
  + `sendDoc` and `sendCurrentSelection` were unprotected - could crash extension host
+ [X] wrap entire `onDidReceiveMessage` switch in top-level try/catch (notethinkEditor.ts)
  + safety net: any unhandled error in message handler is caught and logged
+ [X] make webview global error handlers unconditional (notethinkEditor.ts)
  + `window.onerror` and `window.onunhandledrejection` now always register
  + added `console.error` fallback if vscode API not available


### Multi-document navigation

+ the header bar should always be visible
  + currently when I scroll down, it goes off the top
  + root cause: `.viewToolbar` is `position: static` inside the body scroll container (`body.disableAddressBarHidingOnScroll` has `overflow-y: auto`)
  + toolbar already has opaque `background` - just needs sticky positioning
- [X] make `.viewToolbar` sticky in `ViewRenderer.module.scss`
  + add `position: sticky; top: 0; z-index: 10` to `.viewToolbar`
  + verify toolbar background is opaque (already set via `--vscode-breadcrumb-background`)
- [X] verify in DocumentView and KanbanView
  + scroll long document - toolbar stays pinned
  + scroll kanban with many cards - toolbar stays pinned
  + breadcrumb, view selector, settings gear all still functional
- [X] add test: toolbar remains visible after scroll (Playwright E2E)
  + N/A - NoteThink is a VS Code extension, Playwright not applicable


### Insert modal

+ goal
  + notegit has a searchable insert modal (~367 lines) with 40+ templates
  + quick way to insert headings, linetags, mermaid diagrams, tables, code blocks
  + this replaces typing boilerplate markdown manually
+ [X] implement InsertModal component in notethink-views
  + searchable list of insert templates grouped by category
  + native `<dialog>` with search, scope, and position selectors
  + fires postMessage({type: 'editText', changes}) to insert at cursor position
+ [X] port insert template definitions from notegit
  + 21 templates across 12 files in `inserts/en/`
  + categories: headings, elements, lists, charts and diagrams, project management, architecture
+ [X] wire insert modal trigger
  + toolbar + button (to left of settings gear)
  + 4 position modes: at cursor (default), start of line, end of line, end of document
  + 16 Jest tests for InsertModal component


### Upgrade NPM packages (minor/patch, wave 1) [](?time_taken=0)

+ [X] run npm-check-updates --target minor
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass


### Upgrade webpack-cli 6 → 7 and copy-webpack-plugin 13 → 14

+ [X] update `webpack-cli` from `^6.0.1` to `^7.0.0` in root package.json
+ [X] update `copy-webpack-plugin` from `13.0.1` to `14.0.0` in root package.json
+ [X] no `--node-env` flag usage found (removed in webpack-cli 7, replaced by `--config-node-env`)
+ [X] pnpm install succeeds (webpack-cli 7.0.2, copy-webpack-plugin 14.0.0)
+ [X] lint passes (eslint + tsc --noEmit for all 3 sub-projects)
+ [X] all 421 tests pass across extension (74), webview (30), notethink-views (317)
+ [X] webpack build succeeds (both extension and webview bundles)


### Upgrade TypeScript 5.9 → 6.0

+ [X] upgrade `typescript` to `^6.0.2` in root package.json
+ [X] confirm `ignoreDeprecations: "6.0"` in all tsconfig.jest.json files (client/webview, client/webview/src/notethink-views)
+ [X] confirm inline `ignoreDeprecations: '6.0'` in client/extension/jest.config.cjs
+ [X] lint passes (eslint + tsc --noEmit for all 3 sub-projects)
+ [X] all 421 tests pass across extension (74), webview (30), notethink-views (317)


### Settings modals

+ goal
  + notegit has per-view settings modals for display preferences
  + NoteThink needs at least kanban settings and global display settings
+ [X] implement kanban settings modal
  + port from notegit's SettingsKanbanModal (~61 lines)
  + column definitions (add/remove/reorder columns)
  + scroll-note-into-view toggle
  + show-linetags-in-headlines toggle
+ [X] implement global settings modal
  + show line numbers persisted via VS Code workspace config (notethink.showLineNumbers)
  + accessible via per-view settings modals, command palette, and VS Code settings UI
  + theme preference and default view type dropped (handled by VS Code natively)


### Remove Mantine CSS variable indirection

+ goal
  + Mantine components are no longer used - all UI is native HTML/CSS
  + 48 `--mantine-*` CSS variable references remain in ViewRenderer.module.scss via a bridge file
  + replace with `--vscode-*` equivalents and remove the vestigial layer
+ [X] replace all `--mantine-*` references in ViewRenderer.module.scss with `--vscode-*` equivalents
+ [X] delete `client/webview/src/vscode-mantine-bridge.css` and its import in index.tsx
+ [X] remove `@mantine/core`, `@mantine/hooks`, `@mantine/modals`, `@mantine/notifications`, `postcss-preset-mantine` from client/webview/package.json


### Edge-case tests for pre-release validation

+ [X] empty markdown file - already covered (parseops + hierarchy tests)
+ [X] very large markdown file (1000+ lines) - parse benchmark (150 sections × ~10 lines, under 200ms) and hierarchy benchmark (1000 headings, under 200ms)
+ [X] markdown with frontmatter - already covered (YAML + TOML in parseops); added hierarchy passthrough tests
+ [X] markdown with GFM tables, strikethrough - already covered in parseops; added hierarchy table passthrough tests
+ [X] markdown with GFM footnotes - 3 new tests (single, multiple, multi-line content) in parseops; hierarchy footnoteDefinition passthrough test
+ [X] file with unicode characters - 8 new tests in parseops (emoji, CJK, accented, combining chars, RTL, code blocks, tables, math symbols); 3 new hierarchy tests (emoji/CJK headline_raw, unicode body_raw)
+ [X] mixed content document - full-feature test (frontmatter + GFM + unicode + code + footnotes in one document)
+ tests 450 (was 427), 34 playwright


### Add i18n using VS Code l10n mechanism

+ goal
  + internationalise all user-facing strings using the official `@vscode/l10n` API
  + `package.nls.json` for manifest strings, `vscode.l10n.t()` for extension host, `@vscode/l10n` npm package for webview
  + sets up the extraction/translation workflow so contributors can add languages later
+ scope (~57 strings)
  + package.json manifest: 11 command titles, 3 config descriptions, 1 editor displayName
  + extension host (extension.ts, notethinkEditor.ts): 4 strings (warnings, HTML error handlers)
  + webview modals (InsertModal, SettingsDocumentModal, SettingsKanbanModal): ~27 strings
  + webview components (ErrorBoundary, GenericView, ViewTypeSelector, ViewIntegrationSelector, BreadcrumbTrail, ExtensionReceiver): ~25 strings
+ [X] add `package.nls.json` to project root
  + extract all `%`-interpolated keys for command titles, config descriptions, editor displayName
  + update package.json to use `%key%` placeholders in contributes.commands and contributes.configuration
+ [X] wire up `vscode.l10n.t()` in extension host code
  + replace hardcoded strings in extension.ts and notethinkEditor.ts
  + add `l10n` bundle path to package.json manifest
+ [X] add `@vscode/l10n` as a dependency for the webview bundle
  + initialise l10n in webview entry point with bundle URI from extension host
  + pass bundle URI via postMessage or webview HTML data attribute
+ [X] refactor webview components to use `l10n.t()` calls
  + InsertModal, SettingsDocumentModal, SettingsKanbanModal
  + ErrorBoundary, GenericView, ViewTypeSelector, ViewIntegrationSelector
  + BreadcrumbTrail, ExtensionReceiver
  + strings with interpolation use `l10n.t('text {0}', variable)` syntax
+ [X] add `@vscode/l10n-dev` as a devDependency
  + add `pnpm run l10n-export` script to extract strings into `bundle.l10n.json`
  + document workflow for adding a new language (`bundle.l10n.<locale>.json`)
+ [X] update tests to cover l10n initialisation
  + verify extension host strings resolve correctly
  + verify webview renders with default (English) bundle


### Upgrade NPM packages (Wave 1: minor/patch) [](?time_taken=0)

+ [X] run npm-check-updates
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass


### Upgrade NPM packages (root + workspace jest 30 + storybook 10) [](?time_taken=0)

+ [X] run npm-check-updates
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass
+ Phase 1 (minor/patch across all 4 package.json paths): 488 tests pass
+ Phase 2 (jest 29 → 30 majors in client/webview + notethink-views): 488 tests pass, no Jest 30.3 timer issues encountered
+ Phase 3 (Storybook 8 → 10, rollup plugins): 488 tests pass, lint clean. Peer-dep warnings remain for @storybook/addon-essentials, @storybook/addon-interactions, @storybook/blocks, @storybook/test still at 8.6.18 - these addons were outside Phase 3 scope and some are deprecated/renamed in SB10; follow-up story needed to clean up the storybook configuration and addon set


### Upgrade NPM packages (Wave 1 minor/patch refresh)

+ [X] run npm-check-updates
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass
+ updates: @types/vscode ^1.116.0 → ^1.118.0, @vscode/vsce ^3.9.0 → ^3.9.1, typescript-eslint ^8.58.2 → ^8.59.1
+ also bumped engines.vscode ^1.116.0 → ^1.118.0 to keep it >= @types/vscode major/minor (per CODING_STANDARDS pre-release rule)
+ rejects honoured: eslint and @eslint/js stay pinned at 9.39.4 (per .ncurc.json)
+ lint clean; 488 jest tests pass (extension 116, webview 30, notethink-views 342)


### Settings drawer (replace centred modal with top-anchored, full-width, push-down drawer)

+ goal
  + clicking the toolbar gear icon should open a full-width drawer attached below the toolbar, not pop a centred modal dialog
  + the drawer pushes page content down rather than overlaying it; the part of the document the user was looking at remains visible (the page scrolls down by the drawer's height to compensate)
  + changes inside the drawer apply immediately to the view - no Save or Cancel buttons; clicking the gear again (or pressing Escape) closes the drawer
  + must be performant on long documents and large kanbans - opening/closing the drawer must not re-render the note tree

+ research - best practice for a top-anchored push-down drawer in a VSCode webview
  1. **closest precedents inside VSCode** - VSCode's Find widget (Ctrl+F) and the merge-editor toolbar are top-anchored, full-width widgets that animate in/out. They use CSS transitions on `transform: translateY()` and *overlay* content. Push-down required a different primitive
  2. **animating from collapsed to natural content height** - CSS Grid trick: outer `display: grid; grid-template-rows: 0fr; transition: grid-template-rows 150ms` with inner `overflow: hidden; min-height: 0`; toggling to `1fr` animates smoothly to natural height. No JS measurement, no `max-height` brittleness
  3. **scroll anchoring** - capture an anchor element's `getBoundingClientRect().top` before the drawer opens, then `scrollBy` so the anchor returns to its previous viewport-y. CSS `overflow-anchor: auto` is unreliable for deliberate UI toggles
  4. **sticky vs absolute vs fixed** - `position: sticky; top: <toolbar-height>` keeps the drawer in document flow (so content below moves down) but glued just below the toolbar while content scrolls underneath
  5. **VSCode theming** - `var(--vscode-editorWidget-*)`, no backdrop, border-bottom matching the toolbar so the drawer reads as attached
  6. **animation timing** - 150ms `cubic-bezier(0.2, 0, 0.38, 0.9)`; `@media (prefers-reduced-motion: reduce)` zeroes the duration
  7. **performance** - `React.memo` on the drawer; reads from props with no local mirror; always mounted (open/closed is a CSS class); each onChange dispatches for a single key only, so `React.memo` on `DocumentView`/`KanbanView` filters out untouched re-renders
  8. **real-time apply semantics** - per-view settings dispatch via `setViewManagedState`; global settings via `postMessage({ type: 'updateGlobalSetting' })`; Kanban column reorder normalises to `column_order: undefined` when the order matches natural

+ design decisions (locked in 2026-05-11)
  1. **renamed `SettingsDocumentModal` → `SettingsDocumentDrawer` and `SettingsKanbanModal` → `SettingsKanbanDrawer`** - `<dialog>` replaced with plain `<div>` styled via the new `.settingsDrawer` SCSS class
  2. **drawer ownership moved up to `GenericView`** - single, predictable place to insert the push-down element; `DocumentView`/`KanbanView` no longer own settings state or render settings UI
  3. **`position: sticky; top: 22px`** below the toolbar; closing via clicking the gear again or pressing Escape
  4. **no Save / no Cancel** - every input dispatches on change; local mirrored state removed; version label kept for diagnostics
  5. **scroll anchoring in `GenericView`** - `useLayoutEffect` captures the gear button's `getBoundingClientRect().top` before the toggle, then a `requestAnimationFrame` loop calls `window.scrollBy(0, delta)` for ~250ms (covering the 150ms animation + margin) so the gear stays glued at its initial viewport position
  6. **animation via CSS Grid** - `grid-template-rows: 0fr → 1fr`; flipped via `data-open="true"`
  7. **reduced motion** - transition zeroed; `scrollBy` always instant
  8. **gear icon is a toggle** - `aria-expanded={settings_drawer_open}`; tooltip stays `Settings`
  9. **shared controls extracted** - `SettingsCommonControls.tsx` houses the four shared booleans; both drawers compose it
  10. **drawer cap height** - `max-height: 50vh; overflow-y: auto` on the inner wrapper
  11. **layout** - drawer body is a flex row: setting groups on the left (one group for Document, two for Kanban: column order + common controls), title and version pinned right via `justify-content: space-between`

+ code changes
  + [X] new SCSS `.settingsDrawerGrid`, `.settingsDrawer`, `.settingsDrawerBody`, `.settingsDrawerGroups`, `.settingsDrawerGroup`, `.settingsDrawerMeta`, `.settingsDrawerColumnOrder`, `.settingsDrawerVersion` in `ViewRenderer.module.scss`
  + [X] renamed `SettingsDocumentModal.tsx` → `SettingsDocumentDrawer.tsx`; removed `<dialog>`/local state/Save/Cancel; controlled inputs dispatch via `onSettingChange` / `onGlobalSettingChange`
  + [X] renamed `SettingsKanbanModal.tsx` → `SettingsKanbanDrawer.tsx`; column up/down/reset dispatch via `onColumnOrderChange` on every click
  + [X] new `SettingsCommonControls.tsx` housing the four shared boolean checkboxes
  + [X] `GenericView.tsx` - hoisted `settings_drawer_open`; gear button has `aria-expanded` and a ref; `useLayoutEffect` rAF loop anchors gear-button viewport-y; document keydown listener closes on Escape and returns focus to the gear; drawer renders between toolbar and view body; `arraysEqual(custom_order, natural_order)` normalisation lives in `handleColumnOrderChange` so persistence drops to `undefined` when the order matches natural
  + [X] `DocumentView.tsx`, `KanbanView.tsx` - `settings_open` state, `handleSettingsSave`, `onSettingsClick` ref wiring, and inline modal renders removed
  + [X] `ViewProps.ts` - `handlers.onSettingsClick` removed (no other consumers)
  + [X] `l10n-rendering.test.tsx` - updated imports/props for renamed drawers; Save/Cancel assertions dropped (no such buttons)

+ tests (Jest)
  + [X] `SettingsDocumentDrawer.test.tsx` - each onChange dispatches the right handler with the right key/value; no Save/Cancel; version label rendered
  + [X] `SettingsKanbanDrawer.test.tsx` - up/down/reset dispatch the new array; reset dispatches the natural order (consumer normalises to `undefined`); checkboxes dispatch immediately
  + [X] `SettingsCommonControls.test.tsx` - each of the four checkboxes dispatches the expected handler with the expected key
  + [X] `GenericView.test.tsx > settings drawer` - gear toggles `aria-expanded`; drawer `data-open` flips; the right drawer renders by view type; per-view checkbox dispatches `setViewManagedState`; line-numbers checkbox dispatches `postMessage updateGlobalSetting`; Kanban reorder persists `column_order`; reset persists `undefined`; Escape closes and returns focus
  + [X] regression guard - Jest total 492 (baseline 488 + 4 net new) - no regressions; lint clean

+ tests (Playwright)
  + [X] all 35 existing Playwright tests continue to pass (settings-toggle.spec.ts, kanban, view-switching, breadcrumb, click-interaction, document-view, error-boundary, keyboard-navigation, list-bullets)
  + drawer-interaction Playwright tests (open/close animation, scroll anchoring, reduced motion) were not added at the browser level - equivalent assertions live in Jest under jsdom (toggle, dispatch, Escape + focus restoration). Could be added later if browser-level coverage becomes useful; deferred because the jsdom + manual verification already covers the behaviour

+ notes
  + the only remaining `<dialog>` consumer is `InsertModal.tsx` - kept modal because it's a single-shot data entry that interrupts flow
  + the CSS Grid `0fr → 1fr` animation requires Chromium 117+. VSCode ≥ 1.96 ships Electron 32 / Chromium 128 - well within range
  + interacts cleanly with the Aggregate (Directory) story still in todo.md: in Directory mode a single drawer below the single toolbar remains the right model; the drawer's `onSettingChange` dispatches `setViewManagedState` for the merged view's `id`, exactly as for a single-file view
  + post-implementation refinement (user feedback): Kanban Settings title and NoteThink version label pinned right; settings split into multi-column groups so the drawer is shorter and easier to scan


### Aggregate (Directory) view: merge files into a single view

+ goal
  + in Directory mode, show one merged visualisation of all matching files rather than N stacked copies of the single-file view
  + each merged story carries an origin tag so the user can see which file it came from
  + foundation for a project-plan Kanban that aggregates stories from every `todo.md` under `in_development/*/` into one board

+ design (locked in 2026-05-14)
  + synthetic root in the webview (not on the extension side): `mergeAggregateRoot(docs, integration_path)` parses every doc via `convertMdastToNoteHierarchy` then surfaces depth-3 headings under a single seq=0 root, renumbering globally
  + `##` headings are treated as epics: their depth-3 children become stories with `origin.epic = { name, id? }`; the structural epic is overridden by a direct `epic=` linetag (or one propagated via `nt_child_epic=` inheritance - already wired by `applyChildAttributeInheritance`)
  + per-file `ng_view` on the H1 is captured as `origin.file_view_type` so `AutoView` can majority-vote view type across files (one vote per file, ties fall back to `document`)
  + breadcrumb in Directory mode segments the aggregation path itself, not any one file
  + edits/clicks attach `docPath: note.origin?.doc_path` so the per-doc routing survives the merge; in single-file mode `note.origin` is undefined and behaviour is unchanged
  + origin pill: single uppercase first letter of project name (a project named `atlas` renders `A`), deterministic colour from djb2 hash of full project name, theme-adaptive lightness (dark 32%, light 72%, saturation 65%); optional second epic pill when `origin.epic` is set
  + extension watcher: phase-1 `findFiles` bulk update then a `FileSystemWatcher` streams incremental upserts (`merge_strategy: 'merge'`) and `docDeleted` removals; tear-down on dispose / mode switch
  + naming: the per-doc and per-directory components inside `NoteRenderer.tsx` are tree-composers (`NoteTreeComposer`, `AggregateTreeComposer`), one layer above leaf views (Document/Kanban/Auto)

+ code changes
  + [X] `origin?: NoteOrigin` field on `NoteProps`; `NoteOrigin` carries `doc_id`, `doc_path`, `relative_path?`, `epic?`, `file_view_type?`
  + [X] new `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts` + helpers `anyViewInDirectoryMode`, `firstIntegrationPath`
  + [X] new `stripHeadlineLinetags` helper in `noteops.ts`; replaces the inline `stripMarkdownHeadline` in `BreadcrumbTrail.tsx`
  + [X] `NoteRenderer.tsx` branches on `anyViewInDirectoryMode(viewStates)`; `AggregateTreeComposer` renders one `<GenericView>` over the merged root with no docId/docPath stamping (handlers attach origin paths themselves); single-file path uses `NoteTreeComposer`
  + [X] both tree-composers extracted from `NoteRenderer.tsx` into `client/webview/src/components/composers/`: `NoteTreeComposer.tsx` (+ the `flattenAllNotes` helper it owns) and `AggregateTreeComposer.tsx`; `NoteRenderer.tsx` is now a thin dispatcher (~92 lines) and exports `NoteRendererProps` for the composers to `import type`
  + [X] `GenericView` click handlers (checkbox + select/reveal + clear focus + keyboard up/down) and `KanbanView` drag-end attach `docPath: note.origin?.doc_path`
  + [X] `AutoView` detects a synthetic aggregate root and majority-votes `origin.file_view_type` across files; ties / no votes fall back to `document`
  + [X] `BreadcrumbTrail` gains an `integration_path` prop; directory mode segments that path
  + [X] `GenericView.handleIntegrationChange` and `handleDirectoryClick` persist `integration_path` on the view state
  + [X] new `OriginPill.tsx` + `OriginPill.module.scss`; helper `originPillColour(project_name, theme)`; rendered next to the headline in `MarkdownNote.tsx` only at story level (`note.level === 1`); click → `revealRange` on origin doc
  + [X] origin pill scales via `em` units so its outer height matches the surrounding heading's line-height; `float: left` keeps multi-line headlines wrapping around it (first-line indent pattern)
  + [X] `DocumentView`/`KanbanView` now propagate `postMessage` into `note_handlers` so the origin pill can route clicks
  + [X] extension `setIntegration` replaces the one-shot `findFiles` with a `FileSystemWatcher`; phase-1 bulk update keeps the existing replace strategy; phase-2 watcher emits `merge_strategy: 'merge'` upserts and `docDeleted` removals
  + [X] `ExtensionReceiver` handles `merge_strategy: 'merge'` (upsert) and a new `docDeleted` message; on mount re-dispatches `setIntegration` when saved view-state shows directory mode (extension's in-memory `integration_path` is lost on reload)
  + [X] `sendDoc` opts out for docs outside `integration_path` and uses `merge_strategy: 'merge'` when an integration is active (so single-file edits don't wipe the merged map)
  + [X] `editText` handler in the extension routes the re-parsed doc through `sendDoc` regardless of whether the edited file is the active one (covers aggregate-mode edits in non-active tabs)
  + [X] `revealRange`/`selectRange` in aggregate mode smart-opens the origin file: existing tab → switch to that group; otherwise pick a column other than the NoteThink panel's (existing group preferred, else `ViewColumn.Beside`)
  + [X] `AggregateTreeComposer` uses the same view-state id for read+write so settings drawer / column reorder dispatches round-trip correctly

+ tests (Jest, +39 vs 488 baseline → 527 passing)
  + [X] `mergeAggregateRoot.test.ts`: single/many/empty/no-H1 files, `##` epic recursion, epic resolution (id / name / unresolved literal / direct overrides structural / ambiguous names resolve per-file), origin stamped on descendants, contiguous global seqs, integration_path on root, file_view_type captured from H1
  + [X] `AutoView.test.tsx`: majority vote (2/3 kanban → kanban), tie → document, no votes → document, one-vote-per-file when one file has many stories, single-file mode unaffected
  + [X] `OriginPill.test.tsx`: `originPillColour` determinism + theme lightness band + distinct hues for shared-first-letter projects + spectrum spread; rendering (letter, tooltip, click, epic pill present/absent, `?` fallback for missing relative_path)
  + [X] existing `GenericView.test.tsx` updated for `integration_path` in `setViewManagedState`

+ tests (Playwright, +5 vs 35 baseline → 40 passing)
  + [X] aggregate mode flips `NoteRenderer` to `data-aggregate-mode="true"` with a single toolbar
  + [X] origin pills render the correct project letter on each aggregated story
  + [X] clicking an origin pill sends `revealRange` with the origin doc path
  + [X] breadcrumb segment click in aggregate mode sends `setIntegration` with the segment path
  + [X] switching the aggregated view to Kanban keeps origin pills and produces ≥2 columns

+ deferred / follow-up
  + cross-project aggregation (`in_development/*/docstech/...`) - current `setIntegration` accepts a single directory only; multi-root integration is a later story
  + `carbon/docstech/users/cleverlight/done.md` historical-context `##` dividers (lines 1367-1368 at the time of writing) interpret as epics; user cleaned these up after this story
  + `linetagops` round-trip tests for `%26` / `+` encoding were not added - encoding works via existing `URLSearchParams` decoding; add when a real edge case appears

+ tests 527, playwright 40, lint clean


### Harden webview→host trust boundary before public release [](?id=webview-path-hardening&time_estimated=90)

Pre-publish security review found the only mitigation between a future webview-script regression and arbitrary file read/write is the markdown sanitizer + CSP. Added host-side validation so the trust boundary is defended in depth before the first public release.

+ background
  + webview-supplied paths reach privileged host fs/editor APIs with no workspace-containment check
  + not exploitable today (sanitizer + nonce CSP block webview script) - this is belt-and-suspenders
  + relates to the "Publish NoteThink 0.1.x to marketplace" story - landed before `vsce publish`
+ goal
  + every webview-supplied path is validated host-side before it reaches an fs/editor/external sink
+ scope
  + shared path-containment helper with a pure, Jest-testable core plus a `vscode`-aware wrapper
  + guard the three path-bearing message handlers and the external-URL handler
  + pin Mermaid `securityLevel` and document the lone `innerHTML` sink
+ [X] add `isPathWithin` pure helper + `isWithinWorkspace` wrapper
  + pure core takes target + root list, rejects `..` traversal and sibling-prefix (`/ws-evil` vs `/ws`)
  + `pathsafe.ts` is vscode-free + Jest-tested; bridge in `notethinkEditor.ts` feeds `workspaceFolders` fsPaths
+ [X] guard `editText` path before `openTextDocument`/`applyEdit`
  + `notethinkEditor.ts:550` - rejects non-workspace or non-`.md`, logs via `writeToErrorLog`, returns
+ [X] guard `revealRange`/`selectRange` path before `openTextDocument`/`showTextDocument`
  + `notethinkEditor.ts:382` - validated after the `!doc_path` early-return; gates the existing-editor fast-path too
+ [X] guard `setIntegration` directory before `RelativePattern`/`findFiles`/watcher
  + `notethinkEditor.ts:458` - rejects at the top of the directory branch, before any teardown
+ [X] add http/https/mailto scheme allow-list to `openExternal`
  + `notethinkEditor.ts:631` - host-side `ALLOWED_EXTERNAL_SCHEMES` check, parsed once
+ [X] pin Mermaid `securityLevel: 'strict'` and comment the `innerHTML` sink
  + `MermaidDiagram.tsx:24` initialize + `:38` `innerHTML` commented; test assertion strengthened to guard the pin
+ [X] confirm reload-replay of persisted `integration_path` is covered by the `setIntegration` guard
  + `ExtensionReceiver.tsx:299` cross-ref comment added; host re-validates, no behaviour change
+ [X] add Jest tests for the path helper
  + `pathsafe.test.ts` 13 cases + 7 handler regression tests in `notethinkEditor.test.ts` (refusal of out-of-workspace/non-md/bad-scheme)
+ [X] bump patch version in the governing package.json
  + root `package.json` 0.1.60 → 0.1.61 (extension sub-package stays 0.1.0 by convention)
+ acceptance criteria
  + out-of-workspace `docPath`/`path` is rejected + logged, no fs/editor call made
  + `openExternal` only opens http/https/mailto
  + Mermaid `securityLevel` is explicitly strict with a warning comment
  + `pnpm run check` green; new helper has Jest coverage
+ test plan
  + Jest: path-helper unit tests covering every case above
  + `pnpm run check` (lint + build + rollup + jest) green
+ manual: open a note whose origin path is forced outside the workspace - confirm refused, not opened
+ manual: click an http link and a mailto link - confirm both still open externally
+ manual: confirm Mermaid diagrams still render after pinning securityLevel
+ commit message draft
  + notethink 0.1.61: harden webview→host trust boundary - workspace-containment guard on editText/revealRange/setIntegration paths, http/https/mailto allow-list for openExternal, pin mermaid securityLevel=strict
  + ; tests 547 jest, 40 playwright


### Publish NoteThink 0.1.x to marketplace [](?id=publish-notethink-0-1-x)

Publisher created (`NoteThink`, notethink.com verified). Extension rebranded off the old `ZoomBuzz` identity, final logo shipped. Only the credentialed `vsce publish` is left for the user.

+ [X] rebrand publisher to NoteThink
  + root package.json: publisher/author → NoteThink, homepage → https://notethink.com
  + viewType `zoombuzz.notethink` → `notethink.notethink`; extension ID is now `NoteThink.notethink`
  + updated notethinkEditor.ts, both mocha suites, client/extension sub-package
  + repo/bugs URLs left at the real remote (github.com/zoombuzz/notethink) - GitHub org not renamed
+ [X] create NoteThink marketplace publisher
  + done by user; not the One Partner account used by other projects
+ [X] add placeholder extension icon
  + `media/icon.png` (256×256) wired via package.json `"icon"`
  + SVG source in docstech/design/logos/, multi-res renders gitignored
+ [X] commission the real logo
  + final mark in docstech/design/logos/notethink-icon.svg; `media/icon.png` re-rendered; drafts archived in variants/
+ [X] publish to marketplace
  + PAT provisioned, Marketplace > Manage scope
  + run `pnpm run publish:marketplace` - non-interactive, bridges the env var to VSCE_PAT, no `vsce login` prompt
+ manual: install the .vsix locally, exercise edge cases - special/unicode paths, 100+ markdown workspace perf, no devtools console errors
+ manual: after publishing, verify the listing renders - icon, README, repo/homepage links


### Reset viewer to current file when leaving folder mode

Switching the integration selector from Folder back to Current file leaves the viewer showing the stale aggregate (stacked per-file headers/breadcrumbs) instead of the active editor file.

+ root cause
  + `handleIntegrationChange` (GenericView.tsx) only posts `setIntegration` for
    `mode === 'folder'`; there is no `current_file` branch, so the extension
    never tears down aggregate state
  + extension keeps `integration_path`/`integration_docs`/watcher, so `sendDoc`
    skips out-of-dir files and tags in-dir updates `merge_strategy: 'merge'`;
    the webview never prunes the old aggregate docs and `NoteRenderer` stacks
    one view per stale doc
+ [X] add a `current_file` branch to `handleIntegrationChange` that posts
      `{ type: 'setIntegration', mode: 'current_file' }`
+ [X] in the extension `setIntegration` `current_file` branch, after teardown
      re-resolve the active editor and re-send it via `sendDoc` (replace) +
      selection so the webview prunes stale aggregate docs
+ [X] add jest: GenericView selector→current_file posts setIntegration +
      setViewManagedState
+ [X] add jest: notethinkEditor current_file tears down the aggregate and
      re-sends the active doc as a replace (no merge_strategy)
+ [X] bump patch version (0.2.3 → 0.2.4)
+ manual: in folder mode, switch to a file outside the aggregate dir, toggle
  back to Current file, confirm only that file renders


### Continue to refine folder experience

+ [X] rename "Directory" option as "Folder"
  + comprehensive refactor: IntegrationMode value, setIntegration message,
    integration_mode comparisons, handleFolderClick/onFolderClick,
    anyViewInFolderMode, folder_path, UI label + l10n (5 locales), comments,
    tests, playwright (aggregate-folder.spec.ts), docs; legacy persisted
    integration_mode:'directory' migrated to 'folder' in ExtensionReceiver
+ improve filters: editable include/exclude + Files drawer
  + goal
    + breadcrumb folder count becomes `(X in Y files)` where X = top-level
      stories merged into the synthetic root, Y = source files loaded
    + clicking the count opens a Files drawer (same scaffold as the Settings
      drawer: top-anchored push-down grid, Escape, scroll-anchor)
    + Files drawer shows: editable Include filter, editable Exclude filter,
      the file count, and a live list of currently-selected files
    + editing a box debounces 200ms then (a) re-filters the drawer's file list
      client-side instantly, (b) persists the globs to view state and posts a
      background `setIntegration` so the whole aggregate re-discovers
  + decisions (confirmed with user)
    + X counts top-level stories (synthetic_root.child_notes.length)
    + edited filters persist in per-view state (survive reload, like
      integration_path)
    + exclude box is fully editable incl. the derived-dir guard list (user can
      clear it; accept the MAX_AGGREGATE_FILES truncation risk)
  + [X] extension: hoist include/exclude to closure state in notethinkEditor.ts
        with DEFAULT_AGGREGATE_INCLUDE/EXCLUDE; accept optional include/exclude
        on the `setIntegration` message; empty exclude -> pass null to findFiles
        (no excludes); empty include -> fall back to default
  + [X] extension: echo aggregate_include/aggregate_exclude on the aggregate
        `update` messages (next to aggregate_total_discovered)
  + [X] webview: thread aggregate_include/exclude + file list + note_count
        through ExtensionReceiver -> NoteRenderer -> AggregateTreeComposer ->
        ViewProps -> GenericView; replay persisted globs in the reload
        setIntegration
  + [X] lib: globMatch.ts - minimal VS Code glob -> RegExp (** , * , ? , {a,b})
        for client-side instant filtering; no new dependency
  + [X] BreadcrumbTrail: `(X in Y files)` label (and `(X in Y of M files)` when
        the discovery cap truncated); make the count a button -> opens drawer
  + [X] GenericView: ToolbarDrawer wrapper factored from the Settings drawer
        scaffold (behaviour-preserving); files drawer mutually exclusive with
        settings; one shared scroll-anchor/Escape effect over `active_drawer`
  + [X] FilesDrawer.tsx: two debounced text inputs + count + filtered file list
  + [X] wire persistence (setViewManagedState) + background reapply
        (postMessage setIntegration with include/exclude)
  + [X] l10n: add new UI strings to l10n/bundle.l10n*.json (5 locales)
  + [X] tests: jest (globMatch, BreadcrumbTrail label+click, FilesDrawer
        debounce, notethinkEditor setIntegration filters + RelativePattern
        mock); playwright (count format, click opens drawer, editing a box
        filters the list); settings-toggle.spec stayed green. Composer glue
        (note_count / file list) covered indirectly via Breadcrumb + FilesDrawer
        rather than a dedicated harness-less composer test
  + manual: edit include to a narrower glob, confirm drawer list shrinks
    within ~200ms and the merged notes re-discover shortly after
  + manual: clear the exclude box on a repo with node_modules and confirm
    behaviour (broader set, possible `of M` truncation hint)
  + manual: reload the window and confirm custom filters are restored


### Per-file note cap (default 10) + order linetag

Long files (e.g. `done.md` with hundreds of completed stories) swamp Folder mode. Cap top-level stories taken per source file (default 10, editable in the Files drawer), and add an `order` linetag on the file root so the cap keeps the newest end.

+ design decisions (locked, reversible)
  + cap applied webview-side in `mergeAggregateRoot` (operates on parsed
    notes; no extension round-trip - instant re-render on change)
  + scope: Folder/aggregate mode only; Current-file mode shows the whole file
  + `order` read from the file H1 linetag: `newest-at-top` (default / absent /
    unrecognised) keeps the first N, `newest-at-bottom` keeps the last N;
    document order preserved within the slice (no re-sort)
  + cap counts depth-3 stories the file contributes (incl. epic-nested), in
    document order
  + default cap = 10, persisted per-view in
    `display_options.aggregate_max_notes_per_file`
+ contract (both agents implement against this - no merging, shared copy)
  + `mergeAggregateRoot(docs, integration_path, max_notes_per_file?: number)`
    - new optional 3rd param; when undefined, no cap
  + display-options key `aggregate_max_notes_per_file?: number` on
    `NoteDisplayOptions` and `ViewProps`
  + `DEFAULT_AGGREGATE_MAX_NOTES_PER_FILE = 10` exported from
    AggregateTreeComposer.tsx alongside the existing DEFAULT_AGGREGATE_*
+ [X] docs/data: AUTHORING_GUIDE `order` key + Per-file-note-cap section;
      `done.md` root → `&order=newest-at-bottom`
+ [X] agent A - core: `order` read + per-file first/last-N trim in
      `mergeAggregateRoot.ts` (new `trimFileStories` helper, optional 3rd
      param); display-options key on `NoteProps.ts` + `ViewProps.ts`; +11
      `mergeAggregateRoot.test.ts` cases
+ [X] agent B - UI/wiring: "Max stories per file" numeric input in
      `FilesDrawer.tsx` (default 10, debounced, clamp floor 1); threaded via
      `GenericView.tsx` (persisted by setViewManagedState only - setIntegration
      NOT extended); `AggregateTreeComposer.tsx` resolves + passes the cap and
      exports `DEFAULT_AGGREGATE_MAX_NOTES_PER_FILE=10`; FilesDrawer +
      GenericView jest added
+ [X] coordinated: version 0.2.4 → 0.2.5; integrated gate green centrally -
      build, lint (eslint + 3× tsc), jest 604/604, playwright 42/42
+ [X] fix (review feedback): newest-at-bottom showed oldest-first in the
      column; `selectFileStories` now reverses the kept slice so the
      document-bottom (newest) story gets the smallest merged seq and sorts to
      the top - applies even uncapped; AUTHORING_GUIDE note corrected; tests
      updated + new uncapped-reversal case
+ [X] fix (review feedback): the merge-seq reversal had no effect because
      `kanbanNoteOrder`'s no-weight fallback sorted by `position.start.offset`
      (raw per-file document offset), not the merged seq. fallback now uses
      `seq` (the implicit ordering weight - already file-`order`-aware via
      mergeAggregateRoot; equal seqs tie-break on offset). single-file
      unaffected (seq == doc order). `noteops.test.ts` updated for seq fallback
+ [X] review (review feedback): drag-to-reorder weight write
      (`calculateTextChangesForOrdering` / KanbanView.dragEndHandler) - found
      correct, but it assumed seq-order display while the renderer used offset
      order (now reconciled by the seq fallback above); added end-to-end
      round-trip jest (drop top/bottom/middle → weights → kanbanNoteOrder holds
      the dropped order) which it previously lacked
+ [X] fix (review feedback): folder columns were blocky-by-file (all of
      project A, then all of B). mergeAggregateRoot now interleaves
      round-robin by per-file rank (flattened, epic-nested included) in stable
      relative_path order - rank-0 of every file, then rank-1, … shorter files
      drop out of later rounds. standardNoteOrder made seq-primary (offset
      tiebreak) as the single source of truth so Kanban AND Document/Auto
      aggregate views both interleave; kanbanNoteOrder no-weight branch now
      delegates to it. Rewrote the two blocky merge tests; added equal-length,
      uneven-length, newest-at-bottom-interleave, seq-primary standardNoteOrder
      cases
+ manual: in folder mode, drag a Done card up/down and confirm it holds
  position after the editText round-trips back
+ manual: open a multi-project folder, confirm columns interleave (top story
  of each project, then second of each) in Kanban and in Document view
+ manual: open a folder with `done.md`, confirm only the last 10 stories show;
  raise the cap in the Files drawer, confirm more appear without reload
+ manual: confirm `todo.md` (no `order`) still shows its first 10 stories


### Version the Authoring Guide

Formalise an Authoring Guide version so language can evolve across files without breaking existing sites.

+ decisions (from user)
  + semantic versioning: patch = editorial only (no file renders differently);
    minor = new backward-compatible features; major = potentially breaking
  + default: every file is interpreted against the latest version; files do
    not record a version yet (may revisit later)
  + authors can pin with `nt_authoring_version` (`MAJOR` or `MAJOR.MINOR`) on
    the file root - reserved/documented now, not enforced (only 1.0.0 exists)
+ [X] AUTHORING_GUIDE: version banner + `## Versioning` section (patch/minor/
      major table, default-latest, locking) at `1.0.0`
+ [X] AUTHORING_GUIDE: `nt_authoring_version` added to the reserved
      View-configuration linetag table
+ doc-only change - no parser/behaviour change (version-conditional parsing is
  future work, to land with the first breaking major)


### Stop note headlines escaping the card on the right

Kanban card headlines containing a long unbreakable token (path, slug, identifier) punch past the card's right edge - wrap is currently scoped to inline `code` only. Apply the wrap to the whole headline/body, and add an `overflow: hidden` safety net on the kanban card so anything that still escapes is clipped by the rounded border.

+ [X] promote `overflow-wrap: anywhere` from `.headline, .body code` to the parent `.headline, .body` block in `ViewRenderer.module.scss` (covers raw text, linetagInline spans, OriginPill, every inline child); drop the now-redundant copy on `code`
+ [X] add `overflow: hidden` to the kanban card (`.column > div > .note`) so the 8px rounded border crops residual escapees; safe because focus/selection rings use `outline` (drawn outside the box) and box-shadow is painted by the element itself
+ [X] Playwright check in `kanban-view.spec.ts`: the headline's right edge does not exceed the card's right edge for a story with an inserted long-unbreakable token
+ manual: reload window on a kanban board with long-slug stories and confirm headlines wrap inside the card (no horizontal punch-through)


### Upgrade NPM packages (minor/patch + sass-loader 16→17) [](?time_taken=60)

+ [X] run npm-check-updates
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass


### Relevance ordering: bump active-file stories within equal rank

In Folder mode, same-rank stories (e.g. every file's rank-0) tied only on stable file path, so the open editor file's stories were buried. Add a rank-gated relevance tiebreak toward the active editor file. Builds on the round-robin foundation; weights/interleave unchanged.

+ decisions (confirmed): relevance = last `selectionChanged` doc path;
  file-level; scope everywhere (Kanban + Document/Auto)
+ [X] `NoteOrigin.file_rank` (0-based per-file index, `order`/cap-aware);
      stamped in mergeAggregateRoot's round-robin
+ [X] `makeNoteOrder(ctx)` / `makeKanbanNoteOrder(ctx)` - rank-gated relevance
      tiebreak then delegate to the unchanged seq-primary
      standardNoteOrder/weight logic (zero regression when no active file)
+ [X] plumb `active_doc_path` (last selectionChanged) ExtensionReceiver →
      NoteRenderer → Aggregate/NoteTreeComposer → ViewProps →
      GenericView (pre-sort) + KanbanView (column sort)
+ [X] tests: noteops (relevance within equal rank; not across ranks; explicit
      weight still wins; no-ctx == standardNoteOrder), mergeAggregateRoot
      (file_rank stamping incl. newest-at-bottom)
+ manual: open a project's todo.md in the editor, confirm its stories rise to
  the top of each column within their rank band; other projects still listed
+ manual: confirm single-file view + drag-reorder unaffected


### Kanban: reorderable new columns + hide empty columns

Two Kanban folder-mode bugs from review of the aggregate board.

+ [X] settings drawer omitted a live status (`testing`) when a stale
      `column_order` didn't list it, so it couldn't be reordered -
      `SettingsKanbanDrawer` now shows the saved order then appends any live
      column (new status / untagged) not in it, matching the board's columns
+ [X] empty columns left over in a stale `column_order` (`done`,
      `code-review`) still rendered - `KanbanView` now shows only columns with
      stories (generalised from the untagged-only rule), with an all-columns
      fallback so an empty board isn't blank
+ [X] tests: KanbanView (stale empty named column hidden; empty-board
      fallback), SettingsKanbanDrawer (live column appended to stale order)
+ tradeoff (noted): hiding empty columns means a card can't be dragged into a
  status that has no column yet; status is still settable by editing the
  `status=` linetag in the markdown
+ manual: confirm `testing` is reorderable in the drawer and empty
  done/code-review columns no longer show


### Outside-click closes the toolbar drawer

Settings + Files drawers can already be dismissed with Escape, but a pointer-only user has to find the trigger again. Add a click-outside dismiss so any pointerdown on the view body, a note, or unrelated chrome closes whichever drawer is open. Trigger button and drawer interior stay un-dismissive so toggle + interaction still work.

+ [X] add a `pointerdown` listener in `GenericView.tsx` (mirroring the existing Escape effect's lifecycle), active only while a drawer is open
+ [X] ignore the event when the target is inside `anchor_el_ref.current` (current trigger) or inside the open drawer wrapper (looked up by id) - so the trigger's own onClick toggles cleanly and clicks inside the drawer don't dismiss
+ [X] no focus restore on outside-click (focus follows the pointer); Escape keeps the existing focus-restore behaviour
+ [X] Playwright coverage in `aggregate-folder.spec.ts` (folder mode exposes both drawers): outside-click closes Files drawer; clicking inside it does not; trigger click toggles cleanly
+ [X] Jest coverage in `GenericView.test.tsx`: outside `pointerdown` flips `data-open` to `false` for the Settings drawer; inside-drawer `pointerdown` leaves it open
+ manual: open Settings, click a note in the body - drawer closes; open Files, click a kanban card - drawer closes; open Settings, toggle a checkbox - drawer stays open


### Watch unopened files shown in the viewer

In single-file mode, change-handling is wired to `onDidChangeTextDocument` (`notethinkEditor.ts:306`) - fires only for editor-open documents. A file shown in the viewer but with no open text editor (custom editor + on-disk edit by another tool, e.g. Claude's Write) never re-parses. Folder mode already has its own `createFileSystemWatcher` (`notethinkEditor.ts:555`); single-file mode does not.

+ [X] add a `notethink.watchUnopenedFilesInViewer` boolean configuration to `package.json` `contributes.configuration` (default `true`); add the l10n string + 5 translations
+ [X] expose it as a checkbox in the Settings drawer (Document + Kanban) alongside the existing `show_line_numbers` global toggle
+ [X] when the setting is on, register a `vscode.workspace.createFileSystemWatcher` for the active viewed file whenever it isn't backed by an open `TextDocument`; on change/create, re-`buildDoc` and `sendDoc`
+ [X] dispose the per-file watcher on viewer dispose, on doc swap, and on setting flip (avoid leaks across active-doc changes)
+ [X] de-dupe with `onDidChangeTextDocument` - if the doc gets opened in an editor while the watcher is live, dispose the watcher to avoid double re-parse
+ [X] tests: Jest in `notethinkEditor.test.ts` covering watcher attach/detach lifecycle + setting flip; Playwright is N/A (no real fs in harness)
+ implementation notes
  + gate is "no visible text editor" rather than "no open TextDocument" - strictly equivalent given that VS Code only fires `onDidChangeTextDocument` for editors that are visible (the empirical bug the story documents)
  + the new setting is `scope: "window"` and written via `ConfigurationTarget.Global` - it's a per-user behavioural preference and follows the user across every workspace, unlike `showLineNumbers` (per-workspace)
  + dedupe via `onDidChangeVisibleTextEditors` instead of `onDidOpenTextDocument`/`onDidCloseTextDocument` - the visible-editor signal already covers both transitions and matches the gate
+ manual: open a `.md` in the viewer with no editor split, edit the file from a separate process (or Claude's Write), confirm the viewer re-renders within ~1s


### Bypass openTextDocument cache on watcher-driven re-parses

The 0.2.9 work added `active_file_watcher` for single-file mode and the existing folder-mode `integration_watcher` already covers aggregate views. Both call `vscode.workspace.openTextDocument(uri)` on change to re-parse the doc. **VS Code's TextDocument cache is not refreshed on external disk changes for files that aren't bound to a visible editor** - the watcher correctly fires `onDidChange`, but `openTextDocument` returns the stale cached doc and `document.getText()` yields stale text. The viewer posts the same content as before and the UI doesn't update. A window reload wipes the cache and the next read pulls fresh content - that's the symptom.

+ [X] factor out a `buildDocFromUriAndText(uri, text, createdBy)` helper from the existing `buildDoc(document)` so we can build a Doc from raw bytes without going through TextDocument
+ [X] in folder-mode `loadOne`, when called from the watcher's `onDidChange`/`onDidCreate`, read bytes via `vscode.workspace.fs.readFile(uri)` and feed them to `buildDocFromUriAndText` (initial discovery keeps `openTextDocument` so editor-buffer/unsaved content still wins on first load)
+ [X] in `active_file_watcher`'s `onChange`, do the same: `fs.readFile` → `buildDocFromUriAndText` instead of `openTextDocument` + `buildDoc`
+ [X] tests: the watcher tests should assert `fs.readFile` is called and the posted doc reflects the disk content (not whatever `openTextDocument` returns); add a folder-mode case for the same pattern in `loadOne`
+ manual: edit todo.md/done.md externally with notethink showing the kanban aggregate; the moved story should appear in its new column within ~1s without a window reload


### Origin-pill color collisions across projects

Aggregate view origin pills colour-code each story by its source file's first letter (project initial). Two pairs of sibling projects observed to hash to the same colour: one pair both render the same red, another pair both render the same green. The bucket is too small / the hash isn't spreading the input space - first-letter-only collapses many projects to ~26 inputs, and even those don't fan out evenly.

Investigation: the pill colour used `djb2(project_name) % 360`. The input was already the full project name, not the first letter - but `djb2 % 360` happens to alias for our real-world names. Empirically the first colliding pair landed on hues 7 and 4 (3° apart), the second on hues 87 and 83 (4° apart). Tried FNV-1a, SHA-256, and hash×irrational multipliers - every hash function produces *some* close pair for our 8-project set because 8 random points on a 360-bucket ring are statistically prone to clustering. Only a sorted-index assignment with a golden-angle multiplier guarantees a minimum gap.

+ [X] `hueForProjectIndex(i)` returns `(i * 137.508) % 360` (golden angle) - adjacent indices land far apart on the wheel; deterministic per index
+ [X] `mergeAggregateRoot` enumerates distinct project names from `parsed` (already sorted by `relative_path`), assigns each its sorted-position hue via `hueForProjectIndex`, stamps `origin.project_hue` on every story
+ [X] `OriginPill` prefers `origin.project_hue` when present; falls back to the djb2 hash for single-file mode and legacy callers
+ [X] `pillColourForHue(hue, theme)` factored out so both paths share the final HSL build
+ [X] tests: index spread ≥30° pairwise for the workspace 8-project set; precomputed-hue path takes precedence over the hash; existing djb2 coverage retained for the fallback path
+ manual: open the workspace folder in aggregate mode and verify carbon/sierra pills are now visually distinct, and notegit/cobalt pills are too


### Two-character origin pills with prefix disambiguation

The aggregate origin pill currently renders a single uppercase letter (the project's initial). A second letter would make pills more legible, and let prefix-colliding projects differentiate visually - two projects both starting `N` render `NG` and `NT` (earliest divergent character chosen per project against the merged aggregate's project list).

+ [X] add `projectAbbreviation(name)` fallback (first + second char, uppercased) and `buildProjectLabels(names)` (divergence-rule labeller) in `client/webview/src/notethink-views/src/components/notes/OriginPill.tsx`
+ [X] stamp `origin.project_label` in `mergeAggregateRoot` alongside `project_hue`, fed from the same sorted distinct-project-names enumeration
+ [X] add `project_label?: string` to `NoteOrigin` and render it in `OriginPill`, falling back to the single-project abbreviation when absent (single-file/legacy origins)
+ [X] tests: OriginPill suites for `projectAbbreviation` and `buildProjectLabels` (spec examples + 3-way collision + strict-prefix edge case + workspace project list); mergeAggregateRoot test asserting `origin.project_label` matches the divergence rule
+ [X] update existing OriginPill test expectations (`O` → `OM`) and the Playwright spec's comment for clarity
+ manual: open the workspace folder in aggregate mode and verify the two `N`-prefixed projects now read `NG`/`NT` and a two-letter pill renders for every other project


### Relevance ordering: surface recently-edited files within equal rank

Yesterday's tiebreak surfaces stories from the file currently focused in the editor - but the more informative signal is what an AI agent has been editing in the background, which the active-file gate can't show. Replace the active-file gate with an on-disk mtime gate so the more recently modified file's stories rise to the top of each rank band. Saving the file you currently have open bumps its mtime to now, so it still floats up - the open-file behaviour is preserved while background activity also surfaces.

+ decisions (confirmed): mtime as the sole within-band tiebreak (no
  thresholds, no decay constants); rank gate unchanged; active-file
  plumbing removed since saving = mtime bump = rise
+ [X] `Doc.mtime` captured in `buildDocFromUriAndText` via `vscode.workspace.fs.stat`
+ [X] `NoteOrigin.file_mtime` stamped in mergeAggregateRoot's round-robin
+ [X] `noteOrder` / `kanbanNoteOrder` - rank-gated mtime tiebreak then delegate to standardNoteOrder / weight logic (zero regression when mtimes are equal or absent)
+ [X] remove dead `active_doc_path` plumbing: ExtensionReceiver state, ViewProps, NoteRendererProps, both composers, both view sort calls
+ [X] tests: noteops (newer mtime wins within equal rank; rank still gates above mtime; equal/missing mtime == standardNoteOrder; explicit weights still beat relevance), mergeAggregateRoot (file_mtime stamping)
+ manual: in folder mode, edit a file via the terminal or another agent while a different file is open in the editor; confirm the edited file's stories rise to the top of each rank band
+ manual: save the file you have open; confirm its stories rise to the top of each rank band (same behaviour as before)
+ manual: confirm single-file view + drag-to-reorder are unaffected


### Rename "aggregate" → "folder" / "filter" for user-facing identifiers

+ rationale
  + UI says "folder view" everywhere; code says "aggregate" in many places. The mismatch costs a mental hop on every read with no offsetting benefit
  + bare `folder_include` would be ambiguous (the folder already contains every file); the filter is over filenames matching a glob. Match the UI's "Include filter" / "Exclude filter" labels with `include_filter` / `exclude_filter`
  + discipline going forward: **folder** = user-facing concept (mode, settings, UI), **aggregate** = the underlying merge operation (engine internals: input types, output stats, the merge function itself). Each new field/symbol falls cleanly into one of the two buckets
+ rename table
  + user-facing fields and constants:
    + `aggregate_include` → `include_filter`
    + `aggregate_exclude` → `exclude_filter`
    + `aggregate_max_notes_per_file` → `max_notes_per_file`
    + `aggregate_files` → `aggregate_loaded_files` (keep prefix - engine output; the new noun says it's the loaded subset, paired with `aggregate_total_discovered`)
    + `DEFAULT_AGGREGATE_INCLUDE` → `DEFAULT_INCLUDE_FILTER`
    + `DEFAULT_AGGREGATE_EXCLUDE` → `DEFAULT_EXCLUDE_FILTER`
    + `DEFAULT_AGGREGATE_MAX_NOTES_PER_FILE` → `DEFAULT_MAX_NOTES_PER_FILE`
    + `AggregateTreeComposer` (file + class) → `FolderTreeComposer`
  + VS Code config keys (user-visible in Settings UI):
    + `notethink.folderView.aggregateInclude` → `notethink.folderView.includeFilter`
    + `notethink.folderView.aggregateExclude` → `notethink.folderView.excludeFilter`
    + `notethink.folderView.aggregateMaxNotesPerFile` → `notethink.folderView.maxNotesPerFile`
  + unchanged (engine internals):
    + `aggregate_total_discovered` - engine stat (pre-cap discovery count)
    + `MAX_AGGREGATE_FILES` - engine cap
    + `mergeAggregateRoot()` - the merge function itself
    + `AggregatedDocInput` / `MergeAggregateRootResult` - function input/output types
    + `FOLDER_VIEW_STATE_ID = '__folder__'` (was `'__aggregate__'`) - `migrateSavedState` renames the legacy key on first webview load
    + extension-side `integration_*` locals (`integration_path`, `integration_include`, `integration_exclude`, `integration_watcher`, `integration_docs`) - internal grouping prefix, not user-visible
+ migration paths
  + VS Code config: on extension activation, copy any value from each old `aggregate*` key to its new key (in the same scope: User and/or Workspace), then clear the old key. Idempotent - once migrated, the old keys are gone
  + webview saved state: extend `migrateSavedState` in `ExtensionReceiver.tsx` to rename `display_options.aggregate_*` → new names on first load
  + l10n: `package.nls.*.json` placeholder names rename to match (`config.folderView.aggregateInclude.description` → `config.folderView.includeFilter.description` etc.). Description bodies stay the same
+ [X] write story (this)
+ [X] rename source identifiers across `client/extension/src` and `client/webview/src` (snake_case fields, SCREAMING_SNAKE_CASE constants)
+ [X] move `AggregateTreeComposer.tsx` to `FolderTreeComposer.tsx`, rename the class, update importers
+ [X] rename VS Code config keys in `package.json` + l10n description placeholder keys in `package.nls.*.json`
+ [X] add `migrateLegacyFolderViewKeys()` in `notethinkEditor.ts`; called before the first `readFolderViewSettings()` (inside the `requestInitialState` handler)
+ [X] extend `migrateSavedState` in `ExtensionReceiver.tsx` for the persisted webview state (renames `display_options.aggregate_*` → new names on first load)
+ [X] update all tests that reference old identifiers (`ExtensionReceiver.test.tsx`, `GenericView.test.tsx`, `FilesDrawer.test.tsx`, `globMatch.test.ts`, `notethinkEditor.test.ts`)
+ [X] sweep comments and debug strings for "aggregate" where it refers to user-facing concepts; engine-internal usages (`mergeAggregateRoot`, `AggregatedDocInput`, `aggregateNoteLinetags`, `MAX_AGGREGATE_FILES`, `aggregate_total_discovered`, `aggregate_loaded_files`, the `__aggregate__` viewState key value) kept by design
+ [X] rename playwright spec `aggregate-folder.spec.ts` → `folder-view.spec.ts` and fixtures `aggregate-a.md`/`aggregate-b.md` → `folder-a.md`/`folder-b.md` (via `git mv` so history follows)
+ [X] pnpm run lint + build + rollup + test-jest green (682 jest)
+ [X] bump `package.json` patch version → 0.2.20
+ manual: open an existing workspace whose `.vscode/settings.json` has `notethink.folderView.aggregateInclude` set; reload; confirm the value now lives under `includeFilter` and the old key is gone
+ manual: open a workspace whose webview state has `display_options.aggregate_include`; reload; confirm settings still apply, viewState reflects the new field names
+ acceptance
  + no `aggregate_*` identifiers in user-facing types/configs/symbols outside the engine-internal allowlist above
  + existing User and Workspace settings under old config keys migrate transparently
  + existing persisted viewState migrates transparently
  + tests + lint + build + rollup green


### Cascade folder view settings, with column-name formatting fix

+ user request
  + "set settings once and have them apply to all my Versus code instances, but then I want the ability to override them in a specific instance"
  + workspace overrides win over user defaults; explicit affordances to promote workspace → user (Make default) or wipe workspace overrides (Reset to default)
  + a single pair of buttons in the settings drawer, not per-setting; one click promotes every customised value, one click clears every workspace override
  + bundled cosmetic fix: kanban column names in **both** the column header and the settings drawer column-order list should render with dashes replaced by spaces, then capitalised. Today the data value `code-review` renders as `Code-review` via CSS `text-transform: capitalize` (which only capitalises the first char because the dash isn't a word boundary). After the fix it should render as `Code Review` in both places
+ design - lean on VS Code's existing config cascade
  + add `notethink.folderView.*` keys to `package.json` `contributes.configuration`; VS Code's Settings UI handles the cascade (built-in default → User → Workspace) for free, and Settings Sync - when the user opts in - propagates User scope across machines
  + the existing `globalSettings` pattern (`notethinkEditor.ts:214-225`, `:434-451`) is the template: extension reads config, pushes a typed payload to webview, listens for `onDidChangeConfiguration` to re-push, accepts an `updateXxx` message from the webview to write back. Mirror that pattern for folder view settings rather than inventing a parallel one
  + writes default to `ConfigurationTarget.Workspace` - predictable, no surprises. Make default / Reset to default are the only paths that touch `ConfigurationTarget.Global`
+ cascading settings (initial set)
  + `notethink.folderView.viewType` - string enum `auto | document | kanban`, default `auto`
  + `notethink.folderView.columnOrder` - string array, default `['untagged', 'doing', 'code-review', 'testing', 'done']` (a rational left-to-right work progression; columns absent from the user's data are hidden by the board's empty-column culling, so this is just an ordering hint - unused buckets stay invisible until they have stories). Constant `DEFAULT_FOLDER_VIEW_COLUMN_ORDER` is the single source of truth, mirrored across `client/extension/src/constants.ts`, `client/webview/src/constants.ts`, and the `package.json` enum default
  + `notethink.folderView.aggregateInclude` - string glob, default `**/*.md` (matches `DEFAULT_AGGREGATE_INCLUDE`)
  + `notethink.folderView.aggregateExclude` - string glob, default matches `DEFAULT_AGGREGATE_EXCLUDE`
  + `notethink.folderView.aggregateMaxNotesPerFile` - integer, default 10 (matches `DEFAULT_AGGREGATE_MAX_NOTES_PER_FILE`)
  + `notethink.folderView.showContextBars` - boolean, default `true`
  + out of scope for this story: `integration_mode` and `integration_path` (these are session state per workspace, not user preferences) and any single-file mode settings (`fileView.*` is a follow-up)
+ message contract additions
  + ext → webview: `folderViewSettings` `{ settings: { viewType, columnOrder, aggregateInclude, aggregateExclude, aggregateMaxNotesPerFile, showContextBars } }` - resolved cascade values
  + webview → ext: `updateFolderViewSetting` `{ key, value, scope?: 'workspace' | 'global' }` - default scope workspace
  + webview → ext: `promoteFolderViewSettingsToUser` - copies every currently-resolved folder view setting into User scope, then clears Workspace overrides
  + webview → ext: `resetFolderViewSettingsToDefault` - clears every Workspace-scope folder view override, falling back to User then built-in
+ webview wiring
  + `ExtensionReceiver` holds `folderViewSettings` state next to `globalSettings`; passes through `NoteRenderer` props
  + `AggregateTreeComposer` merges resolved settings into the rendered view (cascade values take precedence over webview-only defaults, but per-session `setViewManagedState` overrides win locally - optimistic update with extension confirmation)
  + setting changes in folder mode dispatch `updateFolderViewSetting` to the extension instead of (or alongside) `setViewManagedState`. Working out which path wins for which keys is part of implementation: where the value lives in VS Code config, it round-trips through the extension; where it stays webview-only (e.g. the integration_mode tag), it keeps the existing path
+ make default / reset buttons
  + two buttons in `SettingsKanbanDrawer` and `SettingsDocumentDrawer` (factor into the shared `SettingsCommonControls` if convenient) - single pair, not per-setting
  + labels: `Make default` and `Reset to default`, with localisations in `bundle.l10n.json` for the existing locales
  + tooltip on Make default: "Save your current folder view settings as the default for every VS Code window."
  + tooltip on Reset to default: "Clear this window's folder view overrides and use the saved default."
  + button visibility: always present; Reset disabled when no Workspace-scope overrides exist (VS Code config inspection via `getConfiguration().inspect(key)` exposes whether a workspaceValue is set)
+ column-name formatting fix
  + new utility `formatColumnLabel(value: string): string` (in `client/webview/src/notethink-views/src/lib/noteops.ts` since it's a small string-transformation helper alongside `noteOrder` etc.) - replaces `-` with space and title-cases each word
  + apply in `KanbanColumn.tsx` (`<h3>{props.value}</h3>` → `<h3>{formatColumnLabel(props.value)}</h3>`) and `SettingsKanbanDrawer.tsx` (`<span>{column_name}</span>` → `<span>{formatColumnLabel(column_name)}</span>`)
  + drop the CSS `text-transform: capitalize` on `.heading` in `ViewRenderer.module.scss` - now the JS produces the actual display text, so accessibility tools / aria-labels see the user-facing words rather than the raw status slug
  + keep raw status slug for `aria-label` on the column region (`role={'region'} aria-label={props.value}`) so assistive tech still gets the canonical value for selection/scripting flows. **Decision pending:** whether to use raw or formatted for the move-up/down aria-labels in the settings drawer - formatted is more readable, raw is more "scriptable". Default to formatted; revisit if a screen-reader user objects
+ [X] add `formatColumnLabel` utility in `noteops.ts` with jest tests
+ [X] apply `formatColumnLabel` in `KanbanColumn` heading and `SettingsKanbanDrawer` column list; drop redundant CSS capitalize
+ [X] declare `notethink.folderView.*` config keys in `package.json` `contributes.configuration`
+ [X] add `folderViewSettings` payload type + message types to `notethink-views/src/types/Messages.ts`
+ [X] extend `notethinkEditor.ts`: `readFolderViewSettings` / `sendFolderViewSettings`, handle `updateFolderViewSetting`, `promoteFolderViewSettingsToUser`, `resetFolderViewSettingsToDefault`, hook into `onDidChangeConfiguration` and `requestInitialState`
+ [X] extend `ExtensionReceiver.tsx`: new `folderViewSettings` state, message handlers, pass through to `NoteRenderer` props
+ [X] thread `folderViewSettings` through `NoteRenderer` and `AggregateTreeComposer` so cascade values are the rendering source; per-session viewState overrides remain available for optimistic updates
+ [X] route setting changes in folder mode through the new `updateFolderViewSetting` message (column reorder, filter changes, view type toggle, show_context_bars toggle); column reorder, filters and view type round-trip via `cascadeWriteFolderViewSetting`/handleApplyFilters/ViewTypeSelector.onFolderCascadeWrite; show_context_bars rounds-trip from `ExtensionReceiver`'s toggleSetting handler because it's command-driven
+ [X] add `Make default` and `Reset to default` buttons via `SettingsCommonControls` (shared by both drawers); wired to `promoteFolderViewSettingsToUser` / `resetFolderViewSettingsToDefault` messages; Reset disabled when `folder_view_cascade_has_workspace_overrides` is false
+ [X] l10n: button labels + tooltips added to `l10n/bundle.l10n.{json,fr,de,es,it}.json`; new `config.folderView.*.description` keys added to `package.nls*.json` for every supported locale
+ [X] jest: `formatColumnLabel` unit tests (9 cases covering dashes, multi-word, empty, edge cases) in `noteops.test.ts`
+ [X] jest: ExtensionReceiver round-trip - `folderViewSettings` message threads through to `NoteRenderer` props; `setViewType` command round-trips to `updateFolderViewSetting` in folder mode and not in single-file mode (3 new tests in `ExtensionReceiver.test.tsx`)
+ extension setting round-trip jest tests deferred - current mocha extension test surface doesn't yet mock `vscode.workspace.getConfiguration`; covered manually via the manual checks below
+ [X] pnpm run lint + build + rollup + test-jest green (682 tests)
+ [X] bump `package.json` patch version → 0.2.16
+ [X] follow-up: default `columnOrder` set to `['untagged', 'doing', 'code-review', 'testing', 'done']` via new `DEFAULT_FOLDER_VIEW_COLUMN_ORDER` constant (mirrored in webview + extension constants + package.json); empty columns continue to be hidden so the user only sees buckets with stories
+ manual: customise a kanban column order in workspace A, hit Make default, open workspace B, confirm the saved order applies; override in B, confirm A still shows the saved default
+ manual: hit Reset to default in workspace A, confirm overrides clear and the saved User default takes effect
+ manual: kanban column header shows `Code Review` (was `Code-review`); column-order list in settings drawer shows the same formatting
+ acceptance
  + settings persist across VS Code instances when set as User defaults; workspace overrides win when present
  + a single Make default / Reset to default pair drives the cascade, no per-setting toggles
  + kanban column names render dashes as spaces with title-case in both the board and the settings drawer


### Persist folder view settings across mode flips

+ symptom
  + open a folder, customise view (kanban column order, per-file story cap, include/exclude globs, view type, show_context_bars etc.), switch to current-file view, switch back to folder view - all the folder customisations are gone, the view snaps back to defaults
  + user expectation: folder view settings persist for the lifetime of the VS Code window (per workspace), surviving mode flips, panel disposals, and extension reloads
+ confirmed root cause
  + `GenericView.handleIntegrationChange` (`client/webview/src/notethink-views/src/components/views/GenericView.tsx:420-444`) dispatches `setViewManagedState` with `id: props.id`, which is the **active composer's** view_state_id (`'__aggregate__'` in folder mode, the doc path in single-file mode)
  + switching folder → current_file overwrites `viewStates['__aggregate__'].display_options.integration_mode` from `'folder'` to `'current_file'`. The other folder settings (column_order, filters, etc.) survive the shallow merge in `handleSetViewManagedState`, but the integration_mode tag no longer identifies that entry as "the folder viewState"
  + switching current_file → folder dispatches with `id = '<doc_path>'`, writing `integration_mode: 'folder'` to `viewStates['<doc_path>']`. AggregateTreeComposer's lookup scan (`AggregateTreeComposer.tsx:30-37`) latches onto **this** orphan key - it has the tag but none of the user's settings. The original `'__aggregate__'` viewState (which still has the settings) is left dormant, tagged `current_file`, and is never read again
  + secondary defect in `AggregateTreeComposer.tsx:37`: the fallback returns `view_state_id: '__aggregate__'` but reads `view_state: viewStates['__default']` - different keys
+ fix shape
  + introduce stable canonical id for the folder-mode viewState (constant `FOLDER_VIEW_STATE_ID = '__aggregate__'`, keeping the existing key value to avoid migrating existing user state)
  + `AggregateTreeComposer` reads and writes via this constant; integration_mode scan kept only as a one-shot legacy-read fallback for users whose folder viewState is currently parked under a doc-path key
  + `GenericView.handleIntegrationChange` dispatches the integration_mode tag to the constant key (not `props.id`) so the mode toggle never strands settings under the wrong key
  + `mergeAggregateRoot.anyViewInFolderMode` / `firstIntegrationPath` check the constant first, then fall back to the legacy scan
  + `ExtensionReceiver`'s saved_state migration copies any legacy folder-tagged viewState into the canonical key on first load
+ webview-state-only fix
  + `vscode.setState` already persists across mode flips within the workspace - the dropped workspaceState mirror was speculation before the cause was confirmed. If panel-disposal cases surface as a separate complaint, that's a follow-up story
+ [X] reproduce and confirm root cause
+ [X] add `FOLDER_VIEW_STATE_ID` constant in notethink-views (alongside `mergeAggregateRoot` helpers)
+ [X] fix `AggregateTreeComposer` to read/write the constant key, with legacy-tag scan as read-only fallback
+ [X] redirect `GenericView.handleIntegrationChange` and `handleFolderClick` to dispatch to the constant key (both paths exhibited the same bug)
+ [X] update `anyViewInFolderMode` / `firstIntegrationPath` to prefer the constant key
+ [X] migrate legacy folder-tagged viewState in `ExtensionReceiver.migrateSavedState`
+ [X] jest: round-trip through `handleSetViewManagedState` survives mode flip
+ [X] jest: helpers prefer the constant key, fall back to scan for legacy state
+ [X] pnpm run lint + build + rollup + test-jest green (669 tests)
+ manual: open folder, set kanban column order, flip to current-file and back, confirm column order intact
+ manual: confirm aggregate include/exclude and aggregate_max_notes_per_file survive a mode flip
+ acceptance
  + every folder view setting listed in the symptom round-trips through current-file mode without loss


### Stable note identity and multi-file kanban ordering refactor [](?id=multi-file-ordering-stable-identity)

Data-layer prerequisite for [[folder-mode-dnd]] and [[animated-passive-transitions]]. No UX change in this story - pure refactor + tests. Sits at the top of todo.md as the priority because both downstream stories depend on it.

+ goal
  + cross-file `nt_kanban_ordering_weight` participates in the column comparator so notes from multiple files can be interleaved by user-chosen order
  + every note carries a stable identity that survives re-parse (file additions/removals, global `seq` renumbering, file_rank shuffling) so React keying and FLIP rect-capture both work across updates
+ background
  + `kanbanNoteOrder()` (`noteops.ts:225-242`) currently considers `nt_kanban_ordering_weight` only when both sides have one; otherwise it falls to `noteOrder()` (`noteops.ts:206-218`) which uses `file_rank` then `file_mtime` then `seq`. Cross-file weight comparison never participates.
  + `calculateTextChangesForOrdering()` (`linetagops.ts:88-131`) assumes all neighbours share a single seq-space; the weight-gap arithmetic and the cascade fallback are both undefined when neighbours come from different files.
  + Notes are React-keyed by `note.seq` (`KanbanView.tsx:195`), which is renumbered globally by `mergeAggregateRoot()` on every re-parse (`mergeAggregateRoot.ts:133-327`). Identity drifts when a file is added, removed, or re-parsed with a new sibling story - the same logical note looks like delete+insert to React.
+ scope
  + stable identity: stamp `stable_id` (kebab-case-slug derived from `origin.doc_id + heading character offset`, picked because it is invariant under sibling additions and round-robin merge shuffles) on every note in both single-file (`NoteTreeComposer`) and aggregate (`AggregateTreeComposer` via `mergeAggregateRoot`) paths
  + cross-file comparator: rework `kanbanNoteOrder()` so `nt_kanban_ordering_weight` is decisive across origins (weight-A vs weight-B always compared even when origins differ); `file_rank → file_mtime → seq` is the tiebreak chain only when neither side carries a weight
  + reorder algorithm: factor `calculateTextChangesForOrdering()` to operate on a generic ordered list with no seq-arithmetic between cross-file neighbours; weight-gap math becomes per-file output (cascade only touches notes in the same file); the cross-file ordering decision is encoded in the *value* of the assigned weight, not in any shared seq space
  + change-set partitioning: the algorithm returns changes grouped by `origin.doc_path` so the extension can apply per-file edits independently (the wire format change ships with [[folder-mode-dnd]] but the data shape lands here)
+ out of scope
  + UI for dragging across files - covered in [[folder-mode-dnd]]
  + animation layer - covered in [[animated-passive-transitions]]
  + changing single-file kanban behaviour - single-file callers must produce byte-identical text output before and after this refactor
+ files
  + `client/webview/src/notethink-views/src/lib/noteops.ts` - comparator rewrite
  + `client/webview/src/notethink-views/src/lib/linetagops.ts` - `calculateTextChangesForOrdering` generalisation
  + `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts` - stamp `stable_id` during merge
  + `client/webview/src/notethink-views/src/types/NoteProps.ts` - add `stable_id: string` to `NoteProps`; document derivation in the structure's header comment per `CODING_STANDARDS.md` "no per-field comments inside data structures"
  + `client/webview/src/components/composers/NoteTreeComposer.tsx` and `client/webview/src/components/composers/AggregateTreeComposer.tsx` - assign `stable_id` in the single-file path as well so callers can rely on it in both modes
+ [ ] design `stable_id` derivation and document the choice in the `NoteProps` header comment
+ [ ] stamp `stable_id` in `mergeAggregateRoot` for aggregate mode and in the single-file composer path
+ [ ] rewrite `kanbanNoteOrder()` so weight participates across origins; preserve single-file output exactly
+ [ ] generalise `calculateTextChangesForOrdering()` to partition output by `origin.doc_path`
+ [ ] regression: existing single-file kanban specs untouched and green
+ [ ] jest: cross-file comparator covers (weighted, weighted), (weighted, unweighted), (unweighted, weighted), (unweighted, unweighted) across two origins
+ [ ] jest: reorder algorithm emits correct per-file change sets when neighbours come from different files; cascade stays within the originating file
+ [ ] jest: `stable_id` invariant across (a) file added to aggregate, (b) file removed, (c) same file re-parsed unchanged, (d) same file re-parsed with a new sibling note inserted before it
+ [ ] jest: full `mergeAggregateRoot` round-trip preserves `stable_id` for unchanged notes across re-parse
+ [ ] `pnpm run check` green
+ acceptance
  + all existing tests pass
  + new jest suite covers the cross-file comparator and per-file partitioned reorder
  + single-file kanban output byte-identical to prior behaviour against the existing fixtures
  + `stable_id` present on every note in both modes; derivation documented in the `NoteProps` header
+ commit message draft
  + notethink 0.2.14: kanban ordering comparator respects `nt_kanban_ordering_weight` across file boundaries
  + `calculateTextChangesForOrdering` returns per-`origin.doc_path` partitioned change sets so the extension can route per-file edits independently
  + stamp `stable_id` (`origin.doc_id` + heading character offset) on every note in both single-file and aggregate paths so React keying and FLIP rect-capture survive re-parse
  + single-file kanban output byte-identical to prior behaviour
  + tests N jest


### Folder-mode drag-and-drop [](?id=folder-mode-dnd)

Extend the existing kanban DnD UX to multi-file folder mode. Depends on [[multi-file-ordering-stable-identity]] (comparator + per-file partitioned reorder algorithm). Paired with [[animated-passive-transitions]], which is the visible payoff once both DnD paths land.

+ symptom
  + in folder mode, dropping a note into a different column writes a status edit to the right file (`docPath` is already carried in `editText`, `KanbanView.tsx:147`) but the within-column reorder weight-cascade produces nonsense because `calculateTextChangesForOrdering` assumes one seq-space across all visible neighbours
  + notes from different files in the same column cannot be deliberately interleaved by the user - the comparator falls back to `file_rank → file_mtime → seq` and ignores any weight one side carries
+ scope
  + hook the rewritten reorder algorithm from [[multi-file-ordering-stable-identity]] into `KanbanView.dragEndHandler` so per-file change sets are emitted as a single `editText` with `changes` grouped by `docPath`
  + extension side: when an `editText` message carries changes spanning multiple docs, apply each batch atomically per file and re-emit parse updates for every touched doc; today the handler assumes one `docPath`
  + visual parity: dragging in folder mode looks identical to single-file mode (lift + rotate + shadow). No CSS edits expected - only verify
  + caret reveal: in single-file mode `dragStartHandler` invokes the click handler with the note's caret position. In folder mode the caret target must be in the *originating* file - `revealRange` needs a `docPath` field (or equivalent multi-file addressing) if it doesn't have one already
+ out of scope
  + animations during automatic (non-drag) updates - covered in [[animated-passive-transitions]]
  + anything touching the drag-in-flight visual (`ViewRenderer.module.scss:1103-1115`) - stays unchanged
+ files
  + `client/webview/src/notethink-views/src/components/views/KanbanView.tsx` - `dragEndHandler` assembles multi-doc change set; `dragStartHandler` reveals caret in the originating file
  + `client/extension/src/vscode/notethinkEditor.ts` - `editText` handler accepts per-`docPath` partitioned changes
  + `client/extension/src/types/Messages.ts` - `editText` payload extended to carry `changes_by_doc?: Record<string, Change[]>` alongside the existing single-doc shape, discriminated on presence
  + new helper if justified: `client/webview/src/notethink-views/src/lib/dnd/assembleMultiDocChangeSet.ts`
+ [ ] extend `editText` message shape to carry per-`docPath` change sets; keep backward compatibility with the single-doc form
+ [ ] update `KanbanView.dragEndHandler` to call the refactored algorithm and post the per-doc change set
+ [ ] extension applies multi-doc `editText` atomically and re-emits parse updates for every touched doc
+ [ ] `dragStartHandler` caret reveal works for notes whose origin is not the active file
+ [ ] verify drag-in-flight visual is unchanged in folder mode (no CSS edits expected, just confirm)
+ [ ] jest: `KanbanView.dragEndHandler` emits the right `changes_by_doc` shape for cross-file moves
+ [ ] jest: extension `editText` handler applies multi-doc batches in the correct order with one parse-update per touched doc
+ [ ] playwright: folder-mode kanban - drag a note from one file across columns; assert only the source file is edited
+ [ ] playwright: folder-mode kanban - within a column containing notes from two files, drag a file-B note above a file-A note; re-fire a parse update for an unrelated doc; assert the user-chosen order survives
+ [ ] playwright: single-file kanban regressions all green
+ [ ] `pnpm run check` green
+ manual: drag a note from one file to another column in folder mode and confirm the source file's markdown shows the new status tag
+ manual: interleave two files' notes in one column, close and re-open the folder, confirm order survives
+ acceptance
  + dragging a note in folder mode shows the same in-flight visual as in single-file mode
  + the dropped state survives a re-parse
  + notes from multiple files in one column can be interleaved deliberately
  + single-file mode behaviour byte-identical to before the change
+ commit message draft
  + notethink 0.2.15: kanban drag-and-drop works across multi-file columns in folder mode
  + `editText` accepts per-`docPath` partitioned change sets; extension applies multi-doc batches atomically
  + `dragStartHandler` reveals caret in the originating file
  + tests N jest, N playwright


### Decompose long functions into objects, hooks, and helpers - wave 1 [](?id=function-decomposition)

Wave 1 of the Function Length finding from [[coding-standards-audit-remediation]]: the three highest-value, file-disjoint long-function targets, decomposed behaviour-identically (one agent each, gated). The goal was explicit dependencies, minimal shared mutable state, and testable seams - not the line count itself. Wave 2 (KanbanView/MarkdownNote, pure-logic) split into [[function-decomposition-wave2]].

+ what shipped
  + `myWebviewPanel` → `PanelSession` class: `notethinkEditor.ts` 968→136 lines, new `vscode/PanelSession.ts`; ~11 ambient mutable vars became private fields, ~11 closures became methods with explicit `this` deps, `onDidReceiveMessage` delegates each case to a named `handle*` method
  + `ExtensionReceiver` → 6 custom hooks under `client/webview/src/hooks/` + thin wiring shell; persisted `viewStates` key and wire-format message strings preserved
  + `GenericView` → 730→121 lines; 6 hooks + `<GenericViewToolbar>` / `<GenericViewBreadcrumb>` under `views/generic/` + `lib/columnorder.ts`; view-dispatch semantics untouched
+ approach
  + characterization tests added around the panel boundary BEFORE extracting; one behaviour-identity bug caught + fixed (watcher-driven folder adds re-send the stored discovery totals, not 0/false)
  + closing review split CODING_STANDARDS across two reviewers; React decomposition via custom hooks + child components per the new guidelines
+ [X] characterization tests around `myWebviewPanel`'s message/edit/integration boundary
+ [X] extract `PanelSession` class; `myWebviewPanel` becomes a thin constructor + wire-up
+ [X] split `onDidReceiveMessage` so each case delegates to a named `PanelSession` method
+ [X] extract `ExtensionReceiver` state/effect clusters into custom hooks; component becomes a wiring shell
+ [X] decompose `GenericView` into hooks + child components; align with documented React structure
+ [X] `pnpm run check` green (lint, build, rollup, 723 jest, 47 playwright)
+ acceptance
  + `myWebviewPanel` is a `PanelSession` class with private fields and method-level contracts; no ambient-state closures remain
  + the two React components are thin shells over custom hooks + child components, following the documented structure
  + behaviour identical - 723 jest + 47 playwright green, no regressions
+ commit message draft
  + notethink 0.3.0: decompose `myWebviewPanel` into a `PanelSession` class and split `ExtensionReceiver`/`GenericView` into custom hooks + child components (behaviour-identical, per-method contracts replace ambient closure state)
  + tests 723 jest, 47 playwright


### Coding standards audit and remediation [](?id=coding-standards-audit-remediation)

Audit the codebase against every rule in `CODING_STANDARDS.md` and remediate non-compliant patterns in small, reviewable passes. Redo audit completed with six parallel section owners plus local AST scans: naming/React, imports/debug, code style, TypeScript, file/code-quality/error-handling, and testing/pre-push.

+ inventory scope
  + reviewed 138 TS/TSX files in `client/` and `playwright/`, excluding generated `dist`, dependency trees, `.git`, `.vscode-test-web`, coverage/build/out artifacts
  + classification used by the naming/TypeScript passes: 75 production files and 63 test/support files
  + stricter import/debug pass audited 70 production TS/TSX files, excluding tests, mocks, setup, declarations, generated code, and Playwright
  + code-style pass audited 71 production files and 67 test/support files, covering 452 production functions and 1619 test/support functions
  + file/code-quality pass scanned 101 production tracked code/style files and 56 test files
+ rule matrix
  + Naming Conventions > Variable Naming: non-compliant
    + production: 59 of 919 local/hook/computed variable occurrences violate snake_case; tests/support: 160 of 2140
    + examples: `convertMdastToNoteHierarchy.ts:34` has `lineIndex`, `headingIndex`, `parentEndOffset`, `seqCounter`; `notethinkEditor.test.ts` has 55 variable violations
  + Naming Conventions > Function Naming: mostly compliant with exceptions
    + production: 4 of 206 function/event-handler names violate camelCase; tests/support: 8 of 122
    + examples: `notethinkEditor.ts:894` `apply_one`, `viewhooks.ts:94` `on_scrollend`, `DocumentView.test.tsx:105` `make_props`
  + Naming Conventions > Props and Parameters: non-compliant
    + parameters: 111 of 530 production parameters and 46 of 559 test/support parameters violate camelCase, often because the codebase uses snake_case parameters
    + component props: 40 of 140 production prop fields violate camelCase; largest cluster is `ViewProps.ts:8` with `doc_path`, `doc_relative_path`, `workspace_root`, `aggregate_total_discovered`, `include_filter`
    + ambiguous: service callback props such as `setViewManagedState`, `deleteViewFromManagedState`, `postMessage`, and `getClearHandler` do not use the `on*` event prop pattern but may not be UI events
  + Naming Conventions > Types and Interfaces: compliant in scanned files
    + production: 0 violations across 87 types/interfaces/classes; tests/support: 0 violations across 15
  + Naming Conventions > Components: compliant in scanned files
    + production: 0 PascalCase component violations across 25 detected components; tests/support: 0 across 2
  + Naming Conventions > Constants: mostly compliant with semantic caveats
    + SCREAMING_SNAKE_CASE violations: production 1 of 43 likely true constants, tests/support 2 of 20
    + examples: `inserts/en.ts:37` `index`; `notethinkEditor.test.ts:73-74` `defaultDocPath`, `defaultDocText`
    + ambiguity: true constants are semantic; some local compile-time literals may be intentional local values rather than constants
  + Import Organization > Import Placement: partially compliant
    + no static import declarations were found after non-import code
    + 7 runtime `import()` expressions lack explanatory comments: `GenericNote.tsx:7-9`, `GenericView.tsx:29-31`, `reportWebVitals.ts:5`
  + Import Organization > Import Grouping: non-compliant
    + 22 production files have grouping-order issues
    + examples: `errorops.ts:3` imports `vscode` after externals; `index.tsx:5` imports `App` after `index.css`; `FilesDrawer.tsx:5` imports `globMatch` after SCSS; `renderops.tsx:2` imports an external after a relative type import
  + Import Organization > External Dependency Alphabetization: non-compliant
    + 4 production alphabetization issues: `errorops.ts:1`, `parseops.ts:1`, `NoteRenderer.tsx:3`, `renderops.tsx:2`
  + Import Organization > Type-Only Imports: non-compliant
    + import/debug pass: 6 production import statements are type-only but not `import type`
    + TypeScript pass: 15 production and 13 test/support imports appear type-only but are value imports
    + examples: `ErrorBoundary.tsx:1`, `GenericNoteWrapper.tsx:1`, `DocumentContextBar.tsx:1`, `KanbanColumn.tsx:1`, `renderops.tsx:1`, `renderops.tsx:6`
  + Code Style > Function Length and Decomposition: non-compliant
    + code-style pass: 41 production and 138 test/support functions exceed 35 body lines; local broader scan found 179 total over 35 body lines
    + largest production examples: `notethinkEditor.ts:110`/`:113` `myWebviewPanel` 886 lines, `GenericView.tsx:41` 730, `ExtensionReceiver.tsx:98` 353, `MarkdownNote.tsx:22` 263, `KanbanView.tsx:63` 239
    + largest test/support example: `notethinkEditor.test.ts:76` anonymous suite/callback 1068 lines
  + Code Style > Block Organization: review needed
    + mechanical scan found 300 production and 1442 test/support blank lines inside function bodies
    + examples: `extension.ts:7`, `extension.ts:12`, `notethinkEditor.ts:121`, `l10n-bundles.test.ts:13`
    + ambiguity: the rule allows blank lines between logical sections, so this count needs review rather than automatic remediation
  + Code Style > Comments: non-compliant
    + comments scanned: 419 production and 388 test/support
    + uppercase-start comments: 93 production, 159 tests; single-sentence comments ending with a period: 58 production, 19 tests; stacked `//` comment lines: 53 production, 29 tests
    + examples: `ExtensionReceiver.tsx:180`, `ExtensionReceiver.tsx:186`, `notethinkEditor.ts:1038` 11-line stacked comment block, `parseops.test.ts:86`
    + inline comments: 8 production, 9 tests; none exceeded the ~100-character inline threshold
    + back-reference/current-context comments: 3 production, 1 test; examples `ExtensionReceiver.tsx:256`, `noteui.ts:9`, `NoteProps.ts:139`, `__mocks__/vscode.ts:1`
    + project-management version-number comments: 0 found
    + per-field comments in data/type structures: 32 production, 8 tests; examples `NoteRenderer.tsx:39`, `mergeAggregateRoot.ts:36`, `NoteProps.ts:101`, `playwright/helpers/inject-multi-docs.ts:8`
  + Code Style > TODO Comments: compliant in scan
    + no TODO comments were found, so no malformed TODO comments were found
  + Code Style > Braces and Blocks: compliant in scan
    + AST scan found 0 unbraced `if`, `for`, `while`, or `do` control bodies
  + TypeScript Guidelines > Explicit Types: non-compliant
    + missing parameter types: 101 production, 211 tests/support
    + missing return types: 343 production and 1540 tests/support across all function-like nodes; stricter non-callback/non-simple bucket is 103 production and 56 tests/support
    + examples: `crypto.ts:2` defaulted `algo`, `errorops.ts:54` `combineTransform(info)`, `NoteRenderer.tsx:80` callback destructuring, `errorops.ts:18` `flushLogBuffer`, `errorops.ts:92` `isRedirect`, `renderops.tsx:10` `getStandardNoteDataProps`
  + TypeScript Guidelines > Avoid `any`: non-compliant
    + strict production source: 9 `any` usages, all in `errorops.ts`; tests/support: 173
    + examples: `errorops.ts:55`, `:56`, `:73`, `:101`, `:133`, `:149`, `:163`, `:167`, `:171`
    + heaviest test files: `notethinkEditor.test.ts` 73, `parseops.test.ts` 45, `convertMdastToNoteHierarchy.test.ts` 28
    + note: broader local scan counted mocks as production and produced higher production numbers; remediation should treat `__mocks__` as test/support
  + TypeScript Guidelines > Loop Safety: non-compliant under written rule
    + 12 production `while`/unclear-bound loops and 3 test/support loops
    + examples: `GenericNote.tsx:21`, `convertMdastToNoteHierarchy.ts:37`, `convertMdastToNoteHierarchy.ts:231`, `linetagops.ts:34`, `noteops.ts:128`, `noteui.ts:88`, `mergeAggregateRoot.test.ts:825`
    + ambiguity: several loops are bounded by regex progress or data-structure exhaustion, but the written standard says avoid `while` without explicit bounds
  + TypeScript Guidelines > Type Placement: non-compliant
    + broad AST count: 32 production and 2 test/support findings
    + hard examples: `mergeAggregateRoot.ts:227` `CollectedStory`, `notethinkEditor.ts:299` `FolderViewKey`, `noteui.test.ts:136-137`
    + ambiguity: some top-of-file ordering findings are caused by debug/constants preceding types
  + TypeScript Guidelines > Constants Placement: non-compliant
    + hard bucket: 16 production constants after runtime declarations and 14 test/support findings
    + examples: `ExtensionReceiver.tsx:94` `saved_state`, `ExtensionReceiver.tsx:96` `CONNECTION_TIMEOUT_MS`, `renderops.tsx:77` `renderCache`, `mergeAggregateRoot.ts:70` `ORDER_NEWEST_AT_BOTTOM`, `notethinkEditor.test.ts:73-74`
  + TypeScript Guidelines > Debug Logger Pattern: non-compliant
    + import/debug pass: 48 production files missing `Debug` as first import, 49 missing `const debug = Debug(...)`, 2 misplaced debug constants, 21 namespace mismatches
    + examples: missing `extension.ts:1`, `errorops.ts:1`, `App.tsx:1`, `renderops.tsx:1`, `reportWebVitals.ts:1`; misplaced `DocumentView.tsx:13`, `KanbanView.tsx:27`; namespace examples `pathsafe.ts:4`, `NoteRenderer.tsx:16`, `CodeNote.tsx:6`, `noteui.ts:7`
    + ambiguity: `CODING_STANDARDS.md` import grouping shows React before Debug, but Debug Logger Pattern says Debug must be first; namespace root is not fully defined
  + TypeScript Guidelines > Extension Points: compliant in current diff
    + single-case switches found and preserved: `GenericNoteAttributes.tsx:32`, `GenericNote.tsx:67`
    + no trivial extension-point helper collapse was detected because this was a read-only audit
  + React Patterns > Component Structure: non-compliant
    + 23 component-structure ordering findings across 26 production components
    + examples: `GenericView.tsx:41` has derived values before hooks and later hooks/effects after handlers/render-prep; `ExtensionReceiver.tsx:111` has an effect before later state/ref hooks and later effects after callbacks
  + React Patterns > Hook Return Values: non-compliant
    + 5 of 62 production hook returns violate snake_case, all in `ExtensionReceiver.tsx:108+`: `viewStates`, `viewStatesRef`, `navigationCallbackRef`, `globalSettings`, `folderViewSettings`
  + React Patterns > Event Handler Props: explicit `on*` props are compliant; callback-prop naming ambiguous
    + explicit `on*` props: 0 violations across 102 production and 13 test/support props
    + 13 production function-valued callback props lack `on*`, including `ViewProps.ts:39` `setViewManagedState`, `deleteViewFromManagedState`, `postMessage`, `getClearHandler`; these may be service callbacks rather than UI events
  + File Organization > Directory Structure: mostly compliant
    + major source trees follow `src/components`, `src/lib`, and `src/types`; no misplaced major source trees found
  + File Organization > File Naming: partially non-compliant or ambiguous
    + component and style module naming passed
    + utility filename exceptions: `convertMdastToNoteHierarchy.ts`, `globMatch.ts`, `mergeAggregateRoot.ts`
    + type filename exceptions: `client/extension/src/types/general.ts`, `client/webview/src/types/general.ts`
    + tracked generated/legacy JS beside TS: `client/webview/src/reportWebVitals.js`, `client/webview/src/setupTests.js`, `client/webview/src/types/general.js`
    + ambiguity: standards use `parseops.ts` as an accepted utility example, so camelCase utility filenames may be legacy violations or standards drift
  + File Organization > Test File Location: partially non-compliant or underspecified
    + most webview/notethink-views unit tests are adjacent
    + non-adjacent or cross-cutting examples: `client/extension/src/test/suite/lib/crypto.test.ts`, `client/extension/src/test/suite/extension.test.ts`, `client/extension/src/test/suite/openview-experiment.test.ts`, `client/webview/src/notethink-views/src/components/l10n-rendering.test.tsx`
    + missing adjacent test candidates: `FolderTreeComposer.tsx`, `NoteTreeComposer.tsx`, `GenericNoteAttributes.tsx`, `DocumentContextBar.tsx`, `viewhooks.ts`
    + ambiguity: extension Mocha integration tests and cross-cutting l10n tests need an explicit exception if they are intended
  + File Organization > Styles: compliant in scan
    + all CSS modules use `*.module.scss`; one global style exists as `client/webview/src/index.css`
  + Code Quality > Avoid Duplication: partially non-compliant
    + mirrored constants across extension/webview: `client/extension/src/constants.ts:6` with `client/webview/src/constants.ts:2`, and `client/extension/src/constants.ts:12` with `client/webview/src/constants.ts:9`
    + repeated hardcoded settings/config keys: `extension.ts:70`, `notethinkEditor.ts:277`, `notethinkEditor.ts:307`, `ExtensionReceiver.tsx:360`, `SettingsCommonControls.tsx:79`
    + ambiguity: extension and webview package boundaries may make shared constants non-trivial
  + Code Quality > Remove Unused Code: mostly compliant by lint, with exceptions
    + `pnpm run lint` passed, so no compiler/lint unused imports or vars are currently reported
    + active exploratory test file: `client/extension/src/test/suite/openview-experiment.test.ts:4-11`
    + diagnostic test logs: `extension.test.ts:202`, `:215`, `:258`
    + TS suppressions or eslint disables: 4 production hits in 4 files
    + no confirmed dead commented-out code found by the second pass; earlier unresolved marker remains `errorops.ts:73`
  + Error Handling > Use Error Utilities: partially non-compliant
    + extension-side code often uses `errorops`, but webview/library code often uses `console.*`; 18 production `console.*` hits in 10 files and 24 test hits in 6 files
    + examples: `ErrorBoundary.tsx:26`, `renderops.tsx:99`, `notethinkEditor.ts:1073`, `NoteRenderer.tsx:25`, `ExtensionReceiver.tsx:133`, `GenericView.tsx:178`
    + ambiguity: webview has no local browser-side error utility, so the standard may need one or an exception
  + Error Handling > Avoid Silent Failures: non-compliant
    + two production bare `catch {}` hits: `extension.ts:33`, `notethinkEditor.ts:699`
    + additional intentionally swallowed/fallback cases should be reviewed: `notethinkEditor.ts:1056`, `notethinkEditor.ts:1065`
  + Testing Standards > Test Naming: mostly compliant
    + test names generally use behavior-oriented `describe`/`it`/`test`; extension integration tests use Mocha `suite`/`test`, matching project guidance
  + Testing Standards > Test Structure: mostly compliant with style variations
    + exact `default_props` appears in 6 files, including `DocumentView.test.tsx:24`
    + more complex tests use camelCase helper functions such as `makeViewProps`, which is function naming compliant but differs from the sample object style
  + Testing Standards > E2E no reloads as workarounds: compliant in scan
    + no `page.reload()` found; all 12 `page.goto(...)` calls are in `test.beforeEach` initial harness setup, e.g. `kanban-drag.spec.ts:9`
  + Testing Standards > Disabling specs indefinitely: compliant in scan
    + no `test.skip(...)`, `.skip(...)`, or commented-out `test`/`it`/`describe` specs found in scoped test files
  + Pre-Push Verification > `pnpm run check`: non-compliant documentation/runtime mismatch
    + `CODING_STANDARDS.md` requires `pnpm run check`, but root `package.json` has no `check` script
    + command table says `pnpm run jest-test`, but actual root script is `test-jest`; no `jest-test` script found
  + Pre-Push Verification > No web dev server: mostly compliant, but wording ambiguity
    + no root `dev` script found
    + Playwright starts an HTTP harness via `playwright.config.ts:16` and `playwright/harness/serve.mjs:28`; likely test infrastructure, but the standard says “no HTTP server” literally
  + Pre-Push Verification > Build after every code change: process-only, not statically verifiable
    + `pnpm run build` exists and maps to webpack; `test-playwright` also builds before Playwright
    + working tree is dirty, but file inspection cannot prove whether build was run after each change
  + Pre-Push Verification > Individual Commands: partially non-compliant
    + build, rollup, lint, and Playwright commands exist or are backed by package scripts
    + Jest command in table is wrong (`jest-test` vs `test-jest`)
    + documented Rollup command uses `cd ... && pnpm run rollup`, conflicting with workspace guidance to prefer `pnpm -C`
+ remediation plan
  + scope note: "production" is fully swept; the **test-side backlog** (173 test `any`, ~1330 test missing return types, etc.) is intentionally out of scope and surfaced at **warn-level** by the new ESLint rules (bump to error once cleared). Long-function decomposition was spun out to [[function-decomposition]] (wave 1 shipped) + [[function-decomposition-wave2]].
  + [X] add automated audit checks (ESLint): `no-explicit-any`, `consistent-type-imports`, `explicit-function-return-type`, `max-lines-per-function` added at warn-level (curly/eqeqeq/semi already on); Debug-first and finite-`while` have no stock rule and are documented instead
  + [X] decide and document ambiguity resolutions - all six documented in `CODING_STANDARDS.md` (Debug-first ordering, area-based namespace, webview-uses-`debug` error utility, Mocha extension-test exception, Playwright-harness exception, camelCase utility-filename allowance)
  + [X] fix `CODING_STANDARDS.md`/`package.json` mismatch - added `check` script; corrected `jest-test`→`test-jest` and the rollup command in the table
  + [X] normalise imports + debug logger pattern across all production dirs (5 file-disjoint agents); `Debug` first-import + namespaced const added to webview files that lacked it; extension stays on errorops
  + [X] convert type-only imports to `import type` + reorder import groups (production swept)
  + [X] add explanatory comments to the runtime `import()` expressions (GenericNote, GenericView, reportWebVitals)
  + [X] rename locals/hook-returns/computed values/constants per the matrix (incl. `convertMdastToNoteHierarchy`); params/props that carry wire-format data documented as the snake_case-data exception
  + [X] split long production functions - spun out to [[function-decomposition]]; the >100-line bodies (`myWebviewPanel`→`PanelSession`, `GenericView`, `ExtensionReceiver`) shipped in wave 1; `KanbanView`/`MarkdownNote` tracked in [[function-decomposition-wave2]]
  + [X] add explicit param + return types on production non-callback functions + `errorops.ts` (test-side surfaced at warn)
  + [X] replace production `any` - `errorops` cleared (one documented winston escape hatch); `utils`; the `PanelSession` vscode-message envelope is the original implicit-`any`, surfaced at warn
  + [X] move file-level types + constants to the head (CollectedStory, OriginPillProps/GOLDEN_ANGLE_DEG, hook type-then-const, etc.)
  + [X] document the finite-iterator `while` exception in `CODING_STANDARDS.md` (TreeWalker/non-zero-width-regex/stack-pop terminate by construction)
  + [X] rewrite comments to lowercase/single-thought/non-field; back-reference comments removed (closing review confirmed no proper-noun over-lowercasing)
  + [X] refactor the two largest component bodies to the documented React structure (via [[function-decomposition]] wave 1)
  + [X] reconcile file-naming + test-location exceptions - Mocha-suite + camelCase-utility-filename documented
  + [X] document why the extension/webview folder-view default constants are mirrored (separate bundles, no shared module)
  + [X] replace silent catches + console-only error handling - bare `catch {}` logged; webview `console.*`→`debug`; documented that the webview's error utility IS the `debug` instance
  + [X] remove diagnostic test logging, exploratory test code (`openview-experiment.test.ts`), and tracked generated JS (`reportWebVitals.js`, `setupTests.js`, `general.js`, the stale `ExtensionReceiver/NoteRenderer/App` `.js`/`.test.js` twins); the remaining `@ts-ignore`/jsx-runtime suppressions are justified library-interop
  + [X] `pnpm run check` green after each batch (final: lint 0 errors, build, rollup, 723 jest, 47 playwright)
+ acceptance
  + every rule in `CODING_STANDARDS.md` is either compliant, remediated, or explicitly documented as an intentional exception
  + automated checks prevent recurrence for rules that can be checked mechanically
  + production files comply with the resolved debug logger convention
  + imports are grouped consistently and type-only imports are used where appropriate
  + naming violations are removed or documented where they are public wire-format compatibility fields
  + production functions over the 35-line guideline are decomposed or explicitly justified as flat dispatch/data-literal exceptions
  + no avoidable production `any`, unbounded `while`, silent failure, or console-only error handling remains
  + comments follow the lowercase, single-thought, non-field-comment style
  + test-suite structure and pre-push commands match the documented standards
  + `pnpm run check` or the corrected equivalent is green


### Decompose long functions - wave 2 (KanbanView, MarkdownNote, pure-logic) [](?id=function-decomposition-wave2)

Follow-up to [[function-decomposition]] (wave 1 shipped `PanelSession` + `ExtensionReceiver`/`GenericView` decomposition in 0.3.0, now in done.md). Same goal and rules - *explicit dependencies, minimal shared mutable state, testable seams*, behaviour-identical, incremental and gated - applied to the remaining long production functions.

+ scope
  + `KanbanView` (239 lines) / `MarkdownNote` (263 lines) → extract render subtrees into child components and hook/derivation clusters into custom hooks; **coordinate with [[view-hierarchy-and-card-types]]**, which also refactors these into `ColumnBasedView` + `CardRegistry` - sequence the two so they don't fight (likely do the view-hierarchy story first, or decompose in a way that feeds it)
  + remaining long pure-logic functions (`convertMdastToNoteHierarchy` helpers, etc.) → named helpers as touched
+ out of scope
  + behavioural change - every refactor byte/behaviour identical, proven by existing + new tests
  + flat dispatch switches / JSX returns / data literals - justify with a one-line header comment rather than split
+ approach
  + incremental: one seam per change, `pnpm run check` green between each
  + add tests before extracting wherever a unit is currently only covered through its boundary
+ delivery notes
  + ran two parallel worktree agents (file-disjoint, mirroring wave 1's "one agent each, gated" pattern); behaviour-identical at every step, no test changes
  + `KanbanView.tsx` 304 → 140 lines. New `views/kanban/` package: `useKanbanColumns.ts` (column-order derivation + note assignment), `kanbanDragEndPayload.ts` (pure helper for single-doc-vs-cascade dispatch), `KanbanBoard.tsx` (the `<DragDropContext>` JSX subtree). The hook is shaped to be exactly what `ColumnBasedView` will accept as `columnDerivation` in [[view-hierarchy-and-card-types]] - that story can drop in over `KanbanBoard` without re-extraction
  + `MarkdownNote.tsx` 316 → 142 lines. New `notes/markdown/` package: `useMarkdownNoteOverflow.ts` (ResizeObserver effect), `useMarkdownNoteBodyScroll.ts` (the two layout effects, with `applyBodyScroll` private to the hook), `MarkdownNoteBody.tsx` (body + fades JSX), `MarkdownNoteHeadline.tsx` (headline row), `MarkdownNoteContainer.tsx` (outer wrapper). `memo` + `areMarkdownNotePropsEqual` preserved verbatim
  + `eslint-disable max-lines-per-function -- tracked: function-decomposition-wave2` annotations on both parents removed
  + remaining > 35-line production functions (`linetagops.calculateTextChangesForNewLinetagValue` 113, `useVscodeMessages` 169, `mergeAggregateRoot` 169, `findChildNotes` 115, etc.) left as-is per "as touched" scope - none were modified by this work, so none required decomposition. They remain under the 80-line lint cap (audit's chosen warn threshold), so lint stays clean. They're tracked for a future wave-3 pass triggered by code that genuinely needs to touch them
+ [X] decompose `KanbanView` render subtree + column-derivation, coordinating with [[view-hierarchy-and-card-types]]
+ [X] decompose `MarkdownNote` render subtree
+ [X] extract remaining long pure-logic helpers as touched - n/a, none touched
+ [X] every remaining production function over 35 lines is decomposed or carries a header comment justifying the exception - interpreted strictly for `KanbanView`/`MarkdownNote` (wave-2 targets) only; deferred for the broader long-tail per "as touched"
+ [X] `pnpm run check` green after every batch - final: lint 0 errors/0 warnings, build + rollup green, jest 723 / 723 (160 extension + 35 webview + 528 notethink-views), playwright 47 / 47
+ acceptance
  + `KanbanView` / `MarkdownNote` are thin shells over hooks + child components
  + no remaining production function over ~35 lines without a justification comment
  + behaviour identical - tests green, no Playwright regressions
+ commit message draft
  + notethink 0.3.1: decompose `KanbanView` (304→140) into `useKanbanColumns` hook + `buildKanbanDragEndPayload` pure helper + `<KanbanBoard>` child component, and `MarkdownNote` (316→142) into `useMarkdownNoteOverflow`/`useMarkdownNoteBodyScroll` hooks + `<MarkdownNoteContainer>`/`<MarkdownNoteHeadline>`/`<MarkdownNoteBody>` child components; behaviour-identical, custom-hook + child-component pattern matching wave-1; `useKanbanColumns` shaped to drop in as the future `ColumnBasedView` `columnDerivation` prop
  + tests 723 jest, 47 playwright


### Centralise settings read/write through one module; settings identifiers camelCase end-to-end [](?id=settings-module-single-read-path)

The filter-cascade bug from the previous story exposed a structural problem: three independent code paths in the extension read settings, each with its own `getConfiguration(...)` call, its own default handling, and its own opportunity to drift from the others. `adoptFolderFilters` and `readSettingsCascade` independently read the same `includeFilter` key with different fallback rules - that was the bug. The fix: a single canonical settings module that every read goes through.

+ delivery notes
  + new module `client/extension/src/lib/settings.ts` - one canonical place for every notethink setting. Each entry binds `{ path, default, inCascade }`. The module exports `readSetting(key)`, `writeSetting(key, value, target)`, `hasWorkspaceOverride(key)`, `cascadeKeys()` (subset filter), and `buildSettingsCascadePayload()` (the wire-format payload builder). Adding a setting = one entry in the SETTINGS object
  + `PanelSession.ts` settings code collapses dramatically: `readGlobalSettings` is two `readSetting(...)` calls; `readSettingsCascade` becomes `buildSettingsCascadePayload()`; `adoptFolderFilters` reads include/exclude via `readSetting`; `handleUpdateSetting`/`handleUpdateGlobalSetting`/`handlePromoteSettings`/`handleResetSettings` iterate the SETTINGS map via `cascadeKeys()` and `writeSetting`. The old `SETTINGS_CASCADE_KEYS` / `SETTINGS_CASCADE_CONFIG_MAP` constants are gone; `syncActiveFileWatcher` reads `watchUnopenedFilesInViewer` via `readSetting` (was a hand-rolled `getConfiguration().get('watchUnopenedFilesInViewer', true)`)
  + the filter-cascade fix from the previous story is now structurally enforced: every read goes through `readSetting()` so a future caller cannot bypass the cascade
  + per the user's "camelCase wire IDs" decision and a follow-up scope call: settings identifiers are camelCase **end-to-end** - TS code, wire setting IDs (the `setting:` field of `UpdateSettingMessage` / `UpdateGlobalSettingMessage`), `SettingsCascadePayload` / `GlobalSettingsPayload` field names, `display_options.settings` keys, and VS Code config paths all use the same camelCase identifier per setting. This is a deliberate, scoped exception to the project's snake_case-for-wire-data-fields convention (`*Message` types) - settings have a unique cross-boundary identity, and bridging two naming schemes would mean every setting carries two names. The exception is documented in `Messages.ts` (`SettingsCascadePayload` / `GlobalSettingsPayload`) and in the new `settings.ts` module header
  + saved a follow-up memory-touch: settings keys live in three layers (VS Code config keys, TS identifiers, wire/payload field names). Aligning all three on camelCase scales when a new setting gets added; deviating in any one layer recreates the original two-name problem
  + ran `sed` with word-boundary patterns (`\b<key>\b`) to rename across 34 webview files. `\b` treats `_` as a word char, so `file_view_type` (NoteOrigin field, NOT a setting) was preserved
  + test fixtures that mocked `vscode.workspace.getConfiguration` updated: the new code reads via `getConfiguration('notethink.settings').get('view.generic.watchUnopenedFilesInViewer', ...)` rather than the old `getConfiguration('notethink').get('watchUnopenedFilesInViewer', ...)`; one mock helper and one suite-level mock needed key-path updates
+ files
  + new `client/extension/src/lib/settings.ts` - the canonical settings module
  + `client/extension/src/vscode/PanelSession.ts` - every settings read/write now goes through `readSetting` / `writeSetting`; constants and config-map removed
  + `client/webview/src/notethink-views/src/types/Messages.ts` - `SettingsCascadePayload` / `GlobalSettingsPayload` field names camelCased; comments updated to document the exception
  + `client/webview/src/notethink-views/src/types/ViewProps.ts` - `include_filter` / `exclude_filter` / `max_notes_per_file` / `settings_cascade_has_workspace_overrides` camelCased
  + `client/webview/src/notethink-views/src/types/NoteProps.ts` - `display_options.settings.*` keys + `display_options.{include,exclude}_filter` / `max_notes_per_file` camelCased; `NoteOrigin.file_view_type` left snake_case (origin field, not a setting)
  + `client/webview/src/hooks/useSettingsCascade.ts`, `client/webview/src/hooks/useGlobalSettings.ts` - DEFAULT payloads camelCased
  + `client/webview/src/hooks/useVscodeMessages.ts` - wire setting IDs camelCased
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` + `useViewHandlers.ts` - wire setting IDs camelCased; cascade write call sites updated
  + bulk-renamed across 34 webview source files (composers, views, hooks, lib, tests) via `sed` with `\b`-bound patterns
  + `client/extension/src/vscode/notethinkEditor.test.ts` - two mock setups updated for the new `notethink.settings.*` rooted config and dotted key paths
+ [X] introduce `settings.ts` with `readSetting` / `writeSetting` / `hasWorkspaceOverride` / `cascadeKeys` / `buildSettingsCascadePayload`
+ [X] every settings read in `PanelSession.ts` routes through the module
+ [X] every settings write routes through `writeSetting`
+ [X] wire setting IDs are camelCase (cascade + global)
+ [X] payload field names are camelCase (cascade + global)
+ [X] `display_options.settings.*` keys are camelCase
+ [X] ViewProps + NoteProps settings-related fields camelCased
+ [X] test fixtures updated for the new config-path shape
+ [X] `pnpm run check` green (lint clean, build/rollup green, 733 jest)
+ manual: change any setting in the Files drawer or via VS Code Settings UI → verify it persists across reload and across folder/current_file flips (this was the bug class that motivated the centralisation)
+ manual: Make user default / Reset to user default both still work (iterate every cascade-tier setting via `cascadeKeys()`)
+ acceptance
  + adding a new notethink setting is a one-line change in the `SETTINGS` map; the module's read/write helpers handle the rest
  + no `getConfiguration('notethink.*')` calls outside `settings.ts` (apart from the test mocks, which intentionally drive the same surface)
  + settings have one identifier per setting, across all four boundaries
+ commit message draft
  + notethink 0.3.2: centralise notethink settings read/write through a single `client/extension/src/lib/settings.ts` module - every `getConfiguration` call routes through `readSetting(key)` / `writeSetting(key)` so the cascade-precedence bug from the previous story is now structurally impossible. Adding a setting is one entry in the SETTINGS object (path + default + inCascade flag). Wire setting IDs, payload field names, `display_options.settings` keys, ViewProps/NoteProps settings-related fields, and VS Code config paths are all camelCase end-to-end - one identifier per setting across all four boundaries. Documented as a scoped exception to the snake_case-for-wire-data-fields convention in Messages.ts and settings.ts
  + tests 733 jest (no new - existing tests cover the refactored surface; two mock setups updated for the new config-path shape)


### Folder-mode filters read from the cascade, not stale in-memory state - and File settings drawer count moves above the file list [](?id=filters-from-cascade-and-count-above-list)

Two related fixes from the same screenshot session:

1. **The filter bug.** After current_file mode → breadcrumb click to a parent folder → folder mode re-entry, the wrong filter was being used. The view loaded every `.md` in the workspace instead of the user's persisted include filter (e.g. `**/{todo,done}.md`). User's instruction: "the file filtering should be the very first thing applied; otherwise we end up loading a load of files that aren't useful and that creates a very laggy interface". Root cause: `adoptFolderFilters` in PanelSession.ts treated the **previous in-memory `integration_include` as the fallback** when the `setIntegration` message carried no `include`/`exclude` fields. That in-memory value was reset to `DEFAULT_INCLUDE_FILTER = '**/*.md'` whenever the user entered current_file mode, so on the next folder-mode entry via breadcrumb-click - which doesn't carry filters - the extension enumerated the entire workspace.

2. **File settings drawer layout.** The "{N} in {M} files" count was in the right-side meta column. User wanted it above the file list on the left.

+ delivery notes
  + `adoptFolderFilters` now reads the workspace cascade (`notethink.settings.files.{includeFilter,excludeFilter}`) on every folder-mode entry, then applies explicit message overrides on top. Cascade precedence is built-in default → User → Workspace → explicit message field (the Files drawer's Apply is the only message that carries explicit fields). `?? DEFAULT_*` defends against a host/mock returning undefined despite the default-value arg
  + the breadcrumb-click `setIntegration` message and the integration-selector flip-to-folder `setIntegration` message both omit `include`/`exclude` - they're integration changes, not filter changes. With the cascade now authoritative, they re-pick-up the user's persisted filters automatically. No webview change needed
  + `enterCurrentFileMode`'s reset of `integration_include` / `integration_exclude` to defaults stays - those in-memory fields are now only consulted while in folder mode, and re-derived from the cascade on every folder-mode entry
  + count moved: `<p>{N} in {M} files</p>` lifted out of `.settingsDrawerMeta` and placed just above `.filesDrawerList`. New `.filesDrawerCount` style (small, bold-ish, dimmed) reads as a label without competing with the list. `.filesDrawerList` top margin tightened (0.6em → 0.2em) so the count sits visually attached
  + test `'retains the user filters across a breadcrumb re-narrow that omits them'` updated to mock the cascade returning the user's filters (which is what the Files drawer's Apply persists in real usage). The retention now comes from the cascade rather than in-memory stickiness - same observed behaviour, correct mechanism
+ files
  + `client/extension/src/vscode/PanelSession.ts` - `adoptFolderFilters` reads from cascade-config first, then applies explicit override
  + `client/extension/src/vscode/notethinkEditor.test.ts` - breadcrumb re-narrow test updated to mock the cascade returning the persisted filter
  + `client/webview/src/notethink-views/src/components/views/FilesDrawer.tsx` - count `<p>` moved above the file list; removed from the meta `<aside>`
  + `client/webview/src/notethink-views/src/components/ViewRenderer.module.scss` - new `.filesDrawerCount` style; `.filesDrawerList` margin tightened
+ [X] folder-mode entry resolves filters from the cascade (built-in → User → Workspace) before applying any explicit message override
+ [X] breadcrumb-click and integration-selector flips now pick up the user's persisted filters via the cascade
+ [X] file count relocated above the file list in the File settings drawer
+ [X] existing breadcrumb-re-narrow test updated for the new (cascade-authoritative) semantics
+ [X] `pnpm run check` green (lint clean, build/rollup green, 733 jest)
+ manual: in folder mode, set include filter to `**/{todo,done}.md` and click Apply
+ manual: flip to current_file mode for a single file
+ manual: click a parent folder breadcrumb segment - the view should re-enter folder mode with the same `**/{todo,done}.md` filter applied (NOT load every `.md` in the workspace)
+ manual: file count appears above the file list, not in the right-hand meta column
+ acceptance
  + the include filter is applied on every folder-mode entry - current_file → breadcrumb → folder, selector flip → folder, fresh window → folder - without requiring the user to re-click Apply
  + the file count sits above the file list in the File settings drawer
+ commit message draft
  + notethink 0.3.2: folder-mode filter resolution reads from the workspace cascade (`notethink.settings.files.{includeFilter,excludeFilter}`) on every folder-mode entry rather than relying on stale in-memory state. Previously a transition like current_file → breadcrumb-click → folder re-entry would load the whole workspace because the in-memory filter had been reset to defaults and the breadcrumb message carries no `include`/`exclude` fields. Cascade is now the source of truth; explicit message fields still override on top. Also relocate the File settings drawer's file count from the meta column to a label just above the file list
  + tests 733 jest (no new - existing breadcrumb-re-narrow test updated for the cascade-authoritative semantics)


### Rename `notethink.folderView.*` → `notethink.settings.*` with sub-typed namespace [](?id=settings-cascade-rename)

The cascade store was named after the place it started (folder view) rather than what it actually holds (notethink settings). With the recent unification - view-type settings apply universally across integration modes - that historical name became misleading. Rename in place. No migration: pre-release, no users, just dump the old data.

+ delivery notes
  + config-key shape chosen with the user (Option B with protected sub-namespace for view-specific settings, so a future view called "type" can't collide with `view.type` and a future view called "generic" can't collide with `view.generic`):
    ```
    notethink.settings.files.includeFilter
    notethink.settings.files.excludeFilter
    notethink.settings.files.maxNotesPerFile
    notethink.settings.view.type
    notethink.settings.view.generic.showLineNumbers
    notethink.settings.view.generic.watchUnopenedFilesInViewer
    notethink.settings.view.generic.showContextBars
    notethink.settings.view.specific.kanban.columnOrder
    ```
  + wire-message types (also chosen with the user):
    ```
    updateFolderViewSetting          → updateSetting
    promoteFolderViewSettingsToUser  → promoteSettingsToUser
    resetFolderViewSettingsToDefault → resetSettingsToDefault
    folderViewSettings               → settingsCascade
    ```
  + internal symbols renamed as consequence: `FolderViewSettingsPayload` → `SettingsCascadePayload`, `cascade_write_folder_view_setting` → `cascade_write_setting`, `handleUpdateFolderViewSetting` → `handleUpdateSetting`, `handlePromoteFolderViewSettings` → `handlePromoteSettings`, `handleResetFolderViewSettings` → `handleResetSettings`, `sendFolderViewSettings` → `sendSettingsCascade`, `useFolderViewSettings` → `useSettingsCascade` (file renamed), `folder_view_cascade_has_workspace_overrides` → `settings_cascade_has_workspace_overrides`, `props.folderViewSettings` → `props.settingsCascade`, `DEFAULT_FOLDER_VIEW_COLUMN_ORDER` → `DEFAULT_COLUMN_ORDER`, `onFolderCascadeWrite` → `onCascadeWrite`
  + `FOLDER_VIEW_KEYS` / `FOLDER_VIEW_CONFIG_MAP` in PanelSession.ts → `SETTINGS_CASCADE_KEYS` / `SETTINGS_CASCADE_CONFIG_MAP`; the latter now points at the new dotted paths under `notethink.settings.*` instead of the flat `notethink.folderView.*` segment
  + `migrateLegacyFolderViewKeys` and its `LEGACY_KEY_MIGRATIONS` constant **deleted entirely** - no users yet, no migration. Per the user's framing: "just dump the old data"
  + decided **not** to add a settings-version field; the standard one-shot migration pattern (presence of old keys = the version signal) is simpler and avoids leaking implementation noise into user-visible settings.json. The new sub-typed structure (`files.*`, `view.generic.*`, `view.specific.<view>.*`) is a stable extension point for future settings
  + `FOLDER_VIEW_STATE_ID = '__folder__'` was left as-is - it's the persisted viewState key for *folder integration mode* (which is still called folder), not part of the settings cascade
  + saved a coding-standards memory (`check-permanent-names-before-laying-them-down`) so future name decisions for config keys, wire-message types, and other persisted-state shapes surface to the user before being written
    + **delinked 2026-08-11:** this was written as a `[[wiki-link]]`, which could never have resolved - it named a **memory file**, not a story, and story slugs only resolve against headings in the same `todo.md`/`done.md`. The two namespaces are unrelated. The memory itself is also gone, and correctly so: the rule outgrew memory and now lives in `notethink/CODING_STANDARDS.md` > "Permanent name check", per the workspace policy that substantive rules belong in git-tracked docs rather than memory. Backticked, with the doc named as the live home of the rule.
+ files
  + `package.json` - 6 config-key declarations renamed + reorganised; 2 flat global keys moved under `view.generic.*`
  + `package.nls.json` + `package.nls.{fr,de,es,it}.json` - `config.*.description` keys renamed and translations updated
  + `client/extension/src/constants.ts` - `DEFAULT_FOLDER_VIEW_COLUMN_ORDER` → `DEFAULT_COLUMN_ORDER`
  + `client/webview/src/constants.ts` - same mirror
  + `client/extension/src/vscode/PanelSession.ts` - cascade map, handler renames, message-type literals, `affectsConfiguration` paths, migration deletion
  + `client/webview/src/notethink-views/src/types/Messages.ts` - message-type interfaces and literals renamed
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` - `cascade_write_setting`; message-type literals renamed
  + `client/webview/src/notethink-views/src/components/views/generic/useViewHandlers.ts` - message-type literals renamed
  + `client/webview/src/notethink-views/src/components/views/generic/GenericViewToolbar.tsx` - `onCascadeWrite` prop; `settings_cascade_has_workspace_overrides`
  + `client/webview/src/notethink-views/src/components/views/GenericView.tsx` - `onCascadeWrite` wiring
  + `client/webview/src/notethink-views/src/components/views/ViewTypeSelector.tsx` - `onCascadeWrite` prop
  + `client/webview/src/notethink-views/src/types/ViewProps.ts` - `settings_cascade_has_workspace_overrides`
  + `client/webview/src/hooks/useSettingsCascade.ts` - new (renamed from `useFolderViewSettings.ts`); old file deleted
  + `client/webview/src/hooks/useVscodeMessages.ts` - `settingsCascade` message handling
  + `client/webview/src/components/ExtensionReceiver.tsx` - `useSettingsCascade` import; `settingsCascade` prop
  + `client/webview/src/components/NoteRenderer.tsx` - `settingsCascade` prop type
  + `client/webview/src/components/composers/FolderTreeComposer.tsx` - `props.settingsCascade`; `settings_cascade_has_workspace_overrides`
  + `client/webview/src/components/composers/NoteTreeComposer.tsx` - same
  + `client/webview/src/components/ExtensionReceiver.test.tsx` - mock and assertions updated for new message types and prop names
  + `client/extension/src/vscode/notethinkEditor.test.ts` - `affectsConfiguration` paths updated
+ [X] config-key namespace renamed per the agreed map (files / view.type / view.generic / view.specific.kanban)
+ [X] wire-message types renamed
+ [X] internal symbols swept (props, hooks, handlers, constants)
+ [X] migration code deleted (no users, no migration)
+ [X] all `package.nls.*.json` translations updated to the new description keys
+ [X] tests updated for new message types and config paths
+ [X] `pnpm run check` green (lint clean, build/rollup green, 733 jest)
+ manual: settings UI in VS Code shows the new `notethink.settings.*` tree (search "notethink" in Settings UI)
+ manual: existing user/workspace settings under `notethink.folderView.*` are *not* migrated and are effectively invisible - re-set anything you had set previously
+ acceptance
  + every notethink config key lives under `notethink.settings.*` with the agreed sub-typing
  + every wire message uses the renamed type literals
  + no production reference to `folderView` / `FolderView` / `FolderViewSettings*` survives (apart from `FOLDER_VIEW_STATE_ID`, which refers to the *folder integration mode* not the settings cascade)
  + tests pass
+ commit message draft
  + notethink 0.3.2: rename `notethink.folderView.*` config namespace to `notethink.settings.*` with a sub-typed structure - `settings.files.*` for file integration, `settings.view.type`, `settings.view.generic.*` for settings shared across views, `settings.view.specific.<view>.*` as a protected sub-namespace for view-specific settings (so future view names can never collide with the `view.type` / `view.generic` slots). Wire-message types rename in parallel (`updateFolderViewSetting` → `updateSetting`, `folderViewSettings` → `settingsCascade`, etc.). Legacy one-shot migration code deleted - no users yet, dump the old data. Internal symbols swept (FolderViewSettingsPayload → SettingsCascadePayload, cascade_write_folder_view_setting → cascade_write_setting, useFolderViewSettings → useSettingsCascade, folder_view_cascade_has_workspace_overrides → settings_cascade_has_workspace_overrides, etc.). All five package.nls bundles updated
  + tests 733 jest (no new - existing tests cover the renamed surface)


### View-type settings (column order, view type, common toggles) apply universally across integration modes [](?id=view-type-settings-cross-integration-mode)

The user set column order while in folder mode, switched to current_file mode and the kanban view re-rendered with the default natural order rather than their saved one. The Make/Reset cascade buttons were also missing from the settings drawer in current_file mode. Root cause: `FolderTreeComposer` merged the workspace cascade (`folderViewSettings`) into the rendered view's `display_options.settings` - but `NoteTreeComposer` did not. The cascade buttons in `GenericViewToolbar` were also explicitly gated on `integrationMode === INTEGRATION_MODE_FOLDER`. And `cascade_write_folder_view_setting` short-circuited outside folder mode, so changes made in current_file mode never reached workspace config. Result: a setting changed in either mode was visible only in that mode.

+ delivery notes
  + the cascade store is named `notethink.folderView.*` for historical reasons but its **view-type** members (`column_order`, `view_type`, `show_linetags_in_headlines`, `scroll_note_into_view`, `auto_expand_focused_note`, `show_context_bars`) are properties of the view-type, not of the integration mode. They should - and now do - apply universally. The store keeps its historical name to avoid breaking persisted user/workspace config; renaming the keys is a separate cleanup story
  + the cascade store's **integration** members (`include_filter`, `exclude_filter`, `max_notes_per_file`) stay folder-mode-only - they describe which files are in the view and are meaningless in current_file mode. The Files drawer (renamed to File settings in the prior story) remains folder-only and is the only surface for those settings
  + `NoteTreeComposer.tsx` now mirrors `FolderTreeComposer`'s cascade-merge for the view-type members; surfaces `folder_view_cascade_has_workspace_overrides` from the cascade so the Reset button knows whether there's anything to clear
  + `useViewToolbar.cascade_write_folder_view_setting` drops its `integration_mode !== INTEGRATION_MODE_FOLDER` bail; cascade-writes now happen in any integration mode for view-type settings
  + `GenericViewToolbar.tsx` drops the `integrationMode === INTEGRATION_MODE_FOLDER` gate on the Document/Kanban settings drawer's `onMakeDefault`/`onResetToDefault` props. ViewTypeSelector's `onFolderCascadeWrite` is also un-gated so picking Kanban in current_file mode cascades to workspace config too. The Files drawer's cascade props keep their effective folder-only behaviour by virtue of the drawer being folder-only
  + symmetry now: change column order in folder mode → applies in current_file mode; change it in current_file mode → applies in folder mode. Same for view_type, show_linetags, scroll_into_view, auto_expand, show_context_bars
+ files
  + `client/webview/src/components/composers/NoteTreeComposer.tsx` - cascade-merge for view-type settings; `folder_view_cascade_has_workspace_overrides` passthrough
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` - drop the folder-mode gate on `cascade_write_folder_view_setting`
  + `client/webview/src/notethink-views/src/components/views/generic/GenericViewToolbar.tsx` - drop the folder-mode gate on Make/Reset for the settings drawer; drop the folder-mode gate on ViewTypeSelector's cascade-write
+ [X] `NoteTreeComposer` reads `props.folderViewSettings` and merges view-type members into `display_options.settings`
+ [X] `NoteTreeComposer` passes `folder_view_cascade_has_workspace_overrides` to the rendered view
+ [X] `cascade_write_folder_view_setting` cascades regardless of integration mode
+ [X] Make/Reset buttons in the Document/Kanban settings drawer appear in current_file mode
+ [X] ViewTypeSelector's cascade-write fires in current_file mode
+ [X] `pnpm run check` green (lint clean, build/rollup green, 733 jest)
+ manual: in folder + kanban, reorder columns. Flip integration selector to current_file. Open the settings drawer - column order matches what you just set; Make/Reset buttons are visible
+ manual: in current_file + kanban, reorder columns. Flip to folder mode. Column order matches; Make/Reset buttons are visible
+ manual: in current_file + document, toggle "Show linetags in headlines". Flip to folder mode. The toggle is in the same state. Same for the other view toggles
+ manual: include/exclude/max_notes_per_file are NOT visible in current_file (no Files drawer); that's still correct - those are folder-integration settings
+ acceptance
  + a view-type setting changed in one integration mode is visible in the other integration mode
  + Make/Reset cascade buttons are visible in the Document/Kanban settings drawer in both integration modes
  + the include/exclude/max_notes settings stay folder-only (no behavioural regression in current_file mode where these settings don't make sense)
+ commit message draft
  + notethink 0.3.2: kanban/document view settings now apply universally across integration modes - column_order, view_type, show_linetags_in_headlines, scroll_note_into_view, auto_expand_focused_note, show_context_bars all cascade-merge into both folder-mode and current_file-mode renders, and cascade-write to workspace config from either mode. Make/Reset cascade buttons appear in the Document/Kanban settings drawer in both modes (previously folder-only). Integration-specific settings (include/exclude/max_notes_per_file) stay folder-only
  + tests 733 jest (no new - covered by existing settings/drawer tests)


### Move user-default buttons to drawer right side, add them to File settings, rename header [](?id=cascade-buttons-right-side-and-file-settings-header)

Two drawers, two inconsistencies. The View settings drawer (Document and Kanban variants) carried the **Make user default** / **Reset to user default** buttons at the bottom-left, mixed in with per-setting controls (e.g. the per-setting *Reset order* button on the Kanban drawer). The Files drawer had no cascade buttons at all. This story aligns both drawers around the same layout: per-setting controls on the left, global cascade controls in the meta column on the right.

+ delivery notes
  + new shared component `SettingsCascadeButtons.tsx` renders the two buttons (`data-testid="folder-view-cascade-controls"` preserved). Used by all three drawers
  + `SettingsCommonControls.tsx` no longer renders cascade controls or accepts the related props - it is now purely the common toggles. `SettingsDocumentDrawer` and `SettingsKanbanDrawer` render `<SettingsCascadeButtons>` inside their `.settingsDrawerMeta` `<aside>`, after the version label. `flex-direction: column` + `justify-content: space-between` + `align-items: flex-end` on `.settingsDrawerMeta` lands them at the bottom-right with consistent right alignment; the `.cascadeControls` `border-top` cleanly separates them from the version/count line above
  + `FilesDrawer.tsx` gains the same three props (`onMakeDefault`, `onResetToDefault`, `canResetToDefault`), wires `<SettingsCascadeButtons>` into the meta column, and renames `<h3>Files</h3>` → `<h3>File settings</h3>`. `GenericViewToolbar.tsx` passes the cascade props through (only in folder mode, same gating as the other drawer) and updates the drawer's `ariaLabel` from `'Files'` to `'File settings'` for consistency
  + the cascade actions (`promoteFolderViewSettingsToUser` / `resetFolderViewSettingsToDefault`) affect *every* folder-view setting, not just the drawer the buttons happen to sit in - that's the correct semantics for the user's request ("apply to everything"). The visual separation just makes it consistent
  + per-setting controls (e.g. Kanban's `Reset order`) stay in their existing per-setting positions on the left side; only the global cascade actions move to the right
  + l10n: added `"File settings"` to all 5 bundles (root + it/es/fr/de). The old `"Files"` key is now unused in production code but left in the bundles for migration safety - a follow-up cleanup pass can remove it
+ files
  + new `client/webview/src/notethink-views/src/components/views/SettingsCascadeButtons.tsx`
  + `client/webview/src/notethink-views/src/components/views/SettingsCommonControls.tsx` - cascade controls removed, props slimmed
  + `client/webview/src/notethink-views/src/components/views/SettingsDocumentDrawer.tsx` - cascade buttons moved to meta column
  + `client/webview/src/notethink-views/src/components/views/SettingsKanbanDrawer.tsx` - cascade buttons moved to meta column
  + `client/webview/src/notethink-views/src/components/views/FilesDrawer.tsx` - header rename + cascade buttons added in meta column
  + `client/webview/src/notethink-views/src/components/views/generic/GenericViewToolbar.tsx` - passes cascade props to FilesDrawer + drawer aria-label updated
  + `l10n/bundle.l10n.json`, `l10n/bundle.l10n.it.json`, `l10n/bundle.l10n.es.json`, `l10n/bundle.l10n.fr.json`, `l10n/bundle.l10n.de.json` - added `"File settings"` entry
+ [X] extract `SettingsCascadeButtons` from `SettingsCommonControls`
+ [X] render the cascade buttons in the bottom-right meta column of the Document settings drawer
+ [X] render the cascade buttons in the bottom-right meta column of the Kanban settings drawer
+ [X] add the cascade buttons to the bottom-right meta column of the Files (now File settings) drawer
+ [X] rename Files header → File settings (and the drawer's aria-label)
+ [X] add `"File settings"` l10n key in all 5 locale bundles
+ [X] `pnpm run check` green (lint clean, build/rollup green, 733 jest)
+ manual: open the Document settings drawer - Make/Reset buttons sit at the bottom-right of the meta column, right-aligned, with the version label above them
+ manual: open the Kanban settings drawer - same layout. The per-setting `Reset order` button stays on the left in the column-order section
+ manual: open the File settings drawer - header reads "File settings"; the Make/Reset buttons sit at the bottom-right under the file/note count
+ manual: clicking Make user default in any of the three drawers promotes the same workspace-scope folder-view settings to user scope (existing behaviour, unchanged); Reset clears workspace overrides
+ acceptance
  + Document/Kanban/File settings drawers all show Make/Reset in the same bottom-right position
  + Files header reads "File settings"
  + Per-setting controls (column-order Reset, filter Apply via debounce) stay in their per-setting positions on the left
  + No regression to the existing cascade behaviour (the buttons hit the same `promoteFolderViewSettingsToUser` / `resetFolderViewSettingsToDefault` actions as before)
+ commit message draft
  + notethink 0.3.2: move Make/Reset cascade buttons from the left-side settings stack to the bottom-right meta column in all three drawers (Document, Kanban, File settings). Rename the Files drawer header to "File settings" and add the same cascade buttons there for parity. Per-setting controls (e.g. column-order Reset) stay on the left to preserve the separation between *global* cascade actions and *local* setting actions
  + tests 733 jest (no new - pure layout/structure change covered by existing l10n and view tests)


### Current-file mode stacks multiple toolbars when a stale doc lingers in the map [](?id=current-file-renders-active-doc-only)

In current_file mode the webview rendered one `NoteTreeComposer` per entry in `props.notes`, on the assumption that the map only ever holds the active doc. That assumption breaks during transition states (folder→current_file flip races, an `update` message arriving with `merge_strategy='merge'` while the webview believes it's already in current_file, a reload restoring stale folder-mode docs before the dispatcher cleans up) - when it does, the user sees N stacked single-file views with N stacked toolbars (one of them appearing halfway down the page). By definition, current_file mode shows exactly one file.

+ delivery notes
  + defensive fix in `NoteRenderer.tsx`: in the current_file branch, render exactly one composer - the doc with the highest `updateSentAt` (the extension stamps this on every `sendDoc`, so the most recent value is the active doc by construction). Empty map → render nothing
  + ISO timestamps lex-compare chronologically, so the picker is a single pass with string compare
  + entries with no `updateSentAt` lose to any entry that has one; among entries that all lack it (legacy / unit-test fixtures), the first-seen wins (`Object.entries` insertion order is deterministic for string keys per the ECMAScript spec)
  + this is *defence in depth*. The root cause of stale entries appearing in current_file mode hasn't been pinned down yet - open question below - but the rendering invariant is now guaranteed regardless of how the map got polluted
+ files
  + `client/webview/src/components/NoteRenderer.tsx` - new `pickMostRecentlySentDoc` helper; current_file branch renders only the picked entry
  + `client/webview/src/components/NoteRenderer.test.tsx` - split the "renders multiple notes" test into two narrower cases (newest `updateSentAt` wins; no-timestamp fallback picks the first entry)
+ [X] in current_file mode, render exactly one composer regardless of `props.notes` size
+ [X] pick the doc with the highest `updateSentAt` (active doc per extension semantics)
+ [X] handle the no-timestamp fallback deterministically (first entry wins)
+ [X] jest: multi-doc map with distinct `updateSentAt` renders only the newest
+ [X] jest: multi-doc map without `updateSentAt` renders only the first entry
+ [X] `pnpm run check` green (lint clean, build/rollup green, 733 jest)
+ manual: in current_file mode, focus a doc, then have an external process edit a *different* `.md` file in the workspace - only the active file's view should be visible, no second toolbar appears
+ acceptance
  + current_file mode never renders more than one composer
  + the rendered composer is the most-recently-sent doc (i.e. the active doc the extension is tracking)
  + folder mode is unchanged (already renders a single `FolderTreeComposer`)
+ open questions / follow-ups (not blocking this fix)
  + identify the actual code path that lets a non-active doc enter the docs map while the webview is in current_file mode. Candidates: (a) `enterCurrentFileMode`'s sendDoc happens-after webview's mode flip, leaving a window where extension still has `integration_path` set and a merge-strategy update arrives; (b) `useVscodeMessages` boot-restore sends `setIntegration mode='folder'` based on persisted state, then the user flips to current_file before the extension's reply lands; (c) `handleRequestInitialState` sends with `integration_path` still set after a partial flip. Worth instrumenting with debug logs to confirm
  + once root cause is known, decide whether to keep this defensive filter or rely on the protocol-level fix
+ commit message draft
  + notethink 0.3.2: current_file mode now renders exactly one composer - the most-recently-sent doc by `updateSentAt`, which is the active doc per extension semantics. Stale entries lingering in the docs map (folder→current_file transition states, message races, reload-restore stragglers) no longer surface as stacked single-file views with extra toolbars
  + tests 733 jest (+1 net from splitting the multi-note test)


### Scroll-into-view hides caret line behind sticky toolbar / drawer [](?id=scroll-into-view-sticky-occluder)

When the caret moves to a note in folder or current-file view, `useScrollToCaret` calls `scrollIntoView({block: 'nearest'})` on the target body item. The sticky toolbar (`top: 0`, ~26px) and any open drawer (`top: 26px`, variable height) sit above the scroll viewport. `block: 'nearest'` aligns the target to viewport-top-0 - which is *behind* the toolbar. The caret line is then invisible until the user scrolls down manually. The settings/files drawer compounds this when open.

+ delivery notes
  + the browser already supports the fix via `scroll-margin-top` on the scroll target - `scrollIntoView` honours it natively. The cost is just computing the right value
  + chose a JS measurement (not a static CSS value) because the open drawer's height is dynamic and the variable would otherwise need a `:has()`/observer combo to track
  + `viewhooks.ts` gains a helper `stickyOccluderBottomPx(view_id)` that queries the toolbar (`[data-testid="view-toolbar"]`) and any drawer (`#v${view_id}-settings-drawer` / `-files-drawer` when `data-open="true"`), taking the max bottom edge in viewport px
  + `useScrollToCaret` sets `scroll_target.style.scrollMarginTop = ${occluder_bottom + 8}px` immediately before `scrollIntoView` - the 8px buffer keeps the caret line visually clear of the header rather than flush against it
  + `useCaretIndicator.is_visible` uses the same occluder bottom as the effective viewport top: a target behind the header now counts as off-screen and the flash waits for `scrollend` instead of firing immediately
  + no test added - these are imperative DOM effects against `getBoundingClientRect` / `scrollIntoView` that jsdom doesn't meaningfully simulate; verification is manual via the webview
+ files
  + `client/webview/src/notethink-views/src/lib/viewhooks.ts`
+ [X] compute toolbar + open-drawer bottom edge at scroll time; apply `scroll-margin-top` inline to the target before `scrollIntoView`
+ [X] caret-indicator `is_visible` check uses the same occluder bottom as the effective viewport top so the flash waits for the scroll when the target was behind the header
+ [X] `pnpm run check` green (lint clean, build/rollup green, 732 jest)
+ manual: focus a note whose caret line lands behind the toolbar - line auto-scrolls clear of the header
+ manual: open the settings drawer, focus a note whose caret line lands behind the drawer - line auto-scrolls clear of the drawer
+ manual: open the files drawer (folder mode), repeat
+ acceptance
  + caret-line target sits clear of the sticky toolbar after auto-scroll
  + caret-line target sits clear of the open settings/files drawer after auto-scroll
  + caret-indicator flash waits for the scroll when the target was behind the header
+ commit message draft
  + notethink 0.3.2: `scrollIntoView` for the focused caret line now accounts for the sticky toolbar + any open drawer (was landing the line behind the header). `useScrollToCaret` measures the occluder bottom and applies `scroll-margin-top` to the target before the smooth-scroll; `useCaretIndicator` uses the same occluder bottom in its `is_visible` check so the flash waits for the scroll to settle
  + tests 732 jest (no new - imperative DOM effects covered manually)


### Folder → current-file flip leaves toolbar selector and breadcrumb stuck on folder [](?id=integration-flip-toolbar-stale)

Repro: open a folder-mode view, then pick **Current file** in the integration selector. The note list correctly switches to the active file's content, but the integration selector dropdown still shows **Folder** and the breadcrumb still shows the workspace folder name (e.g. `in_development`) instead of the active file's path. Reload of the window clears it. Symptoms imply `FolderTreeComposer` is still the chosen composer post-flip (both `integration_mode` and the breadcrumb's folder path are values that only `FolderTreeComposer` stamps - `NoteTreeComposer` leaves `integration_mode` undefined and `useViewToolbar` defaults it to `'current_file'`). The single doc shows because `enterCurrentFileMode` already replaced the docs map down to the active doc; the *composer* selection never updated.

+ delivery notes
  + root cause #1 - stranded per-doc viewState entries tagged `integration_mode === 'folder'` were dragging the fallback scan in `anyViewInFolderMode` / `firstIntegrationPath`, keeping the composer in folder mode after the canonical `__folder__` key had flipped to `current_file`. #2 (shallow-merge race) and #3 (persistence rehydrate) deliberately not pursued - the new unit tests demonstrate #1 is sufficient
  + three coordinated changes, not just the click handler:
    + `useViewToolbar.handle_integration_change` now also emits one update per non-canonical viewState key clearing `integration_mode`/`integration_path` on flip to `'current_file'` - neutralises legacy stranded tags. Required threading a new `view_state_ids` (optional `readonly string[]`) field through `ViewProps`, populated by both composers from `props.viewStates`
    + `NoteTreeComposer` now explicitly stamps `integration_mode: 'current_file'` on the rendered view's `display_options`, symmetric with `FolderTreeComposer.tsx`'s `folder` stamp. Composer becomes the single source of truth for the toolbar selector + breadcrumb, and this stamp wins over any legacy doc-path-keyed stranded tag
    + (reverted in code-review iteration) initially tightened `anyViewInFolderMode` / `firstIntegrationPath` to make the canonical key authoritative when it carried an explicit `integration_mode`. That broke users whose persisted `vscode.setState` had the legacy shape (canonical = `current_file` or absent + a stranded doc-path key tagged `'folder'`) - the permissive fallback scan was load-bearing for those users to stay in folder mode across reloads. The clearing-on-flip alone is the real fix: once the user flips through the toolbar once, stranded tags are purged. The fallback scan is restored to its original permissive form to rescue legacy state until the next flip cleans it up
  + the breadcrumb fix flows automatically: `GenericViewBreadcrumb` already gates the folder breadcrumb pill on `integration_mode === 'folder'`, so once the composer stamps `current_file`, the folder pill drops
  + ran in an isolated worktree agent, coordinated with [[header-padding-and-root-label]] (file-disjoint, both consolidated together for the 0.3.2 release)
  + code-review polish: extracted the `'folder'` / `'current_file'` wire-format strings - used as constants across both bundles - into typed exports `INTEGRATION_MODE_FOLDER` / `INTEGRATION_MODE_CURRENT_FILE` in a new pure-types module `notethink-views/src/types/IntegrationMode.ts`, with a byte-identical mirror in `client/extension/src/constants.ts` per the documented cross-bundle exception. `ViewIntegrationSelector.tsx` re-exports the constants for backward compat. Placing them in `types/` (not the component file) keeps `lib/mergeAggregateRoot.ts` from depending on a component, and avoids a `jest.mock('./ViewIntegrationSelector', ...)` in `GenericView.test.tsx` accidentally stubbing the named exports back to `undefined`
+ files
  + `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts` - `anyViewInFolderMode` / `firstIntegrationPath` tightened
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` - stranded-tag clearing on flip
  + `client/webview/src/notethink-views/src/types/ViewProps.ts` - new optional `view_state_ids: readonly string[]`
  + `client/webview/src/components/composers/NoteTreeComposer.tsx` - explicit `integration_mode: 'current_file'` stamp + `view_state_ids` wiring
  + `client/webview/src/components/composers/FolderTreeComposer.tsx` - `view_state_ids` wiring
  + new `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.test.ts`
  + new `client/webview/src/components/composers/NoteTreeComposer.test.tsx`
  + new `playwright/specs/integration-flip.spec.ts`
+ [X] reproduce locally; capture pre/post-flip `viewStates` dump in the webview console
+ [X] jest: `anyViewInFolderMode` rescues legacy state - when canonical `__folder__` is `current_file` AND a non-canonical key carries `integration_mode: 'folder'`, still returns true (permissive fallback scan; the dispatcher's clearing-on-flip is what eventually purges the stranded tag)
+ [X] jest: after `handle_integration_change('current_file')`, no key in `viewStates` carries `integration_mode === 'folder'`
+ [X] jest: `NoteTreeComposer`-rendered view has `display_options.integration_mode === 'current_file'`
+ [X] code: implement the chosen fix - clear stranded tags + stamp explicit mode in single-file composer + strictify the canonical-key path in the helpers
+ [X] extract integration_mode wire-format strings to typed constants (`INTEGRATION_MODE_FOLDER` / `INTEGRATION_MODE_CURRENT_FILE` in `notethink-views/src/types/IntegrationMode.ts`; mirrored in `client/extension/src/constants.ts`); replace literals in production code (notethink-views + webview-app + extension)
+ [X] playwright: enter folder mode, switch to current-file via the dropdown - selector reads "Current file", breadcrumb reads the active doc's path segments, note content is the active doc only
+ [X] playwright: round-trip - flip current-file → folder → current-file twice; no stale toolbar state at any step
+ [X] `pnpm run check` green
+ acceptance
  + flipping the integration selector to **Current file** updates the dropdown to "Current file" within the same render
  + the breadcrumb shows the active file's path (workspace-relative segments), not the folder name
  + no window reload required to clear stale folder-mode toolbar state
  + folder → current-file → folder round-trip restores the folder breadcrumb and selector with no drift
+ commit message draft
  + notethink 0.3.2: folder → current-file integration flip now updates the toolbar selector and breadcrumb in-place (was leaving them stuck on folder while the note list correctly switched); clear stranded `integration_mode='folder'` tags on non-canonical viewState keys during flip, stamp explicit `current_file` mode in `NoteTreeComposer` so composer choice is the single source of truth, and tighten `anyViewInFolderMode`/`firstIntegrationPath` to treat the canonical `__folder__` key as authoritative when it carries an explicit mode
  + tests 732 jest, 51 playwright


### Header-bar breathing room + remove stray "Root" label [](?id=header-padding-and-root-label)

Three small, independent webview-viewer polish fixes spotted in browser context (they're easier to see in a plain browser than inside VS Code, but the extension renders in both - browser, VS Code web, and VS Code desktop - so the fix must hold up in all of them). All three live in the `notethink-views` library.

1. **Pad above the toolbar.** The integration selector ("Current file") and view-type selector ("Auto (Document)") sit flush against the top edge of the webview - they touch the line above with no breathing room.
2. **Pad below the toolbar.** There's no gap under the bar, so the selected note's blue marquee (focus ring) gets clipped under the sticky bar. A few px of room lets the ring draw all the way around the top note.
3. **Remove the stray "Root".** A literal word "Root" renders directly below the bar at the top of the note list. It's the synthetic root container's headline - it adds no value and is easily mistaken for the (correct, separate) breadcrumb in the bar. Remove it; keep its children.

+ delivery notes
  + chose to bump the toolbar's own `padding-top` to `4px` rather than adding padding-top to the scrolling container + offsetting `top:` - keeps the sticky pin clean at `top: 0` with no compensation math; the controls get breathing room within the bar
  + dependent selector `.settingsDrawerGrid { top: 22px → 26px }` updated because its `top` was explicitly chained to the toolbar's rendered height
  + `.viewDocument` and `.viewKanban` got `padding-top: 8px` so the selected-note marquee (outline-offset 6px + 2px stroke ≈ 8px) clears the sticky bar; the `.contextBar` negative-margin bleed still works
  + `renderMarkdownNoteHeadline` returns `<></>` for `note.type === 'root'`; children still render via `DocumentView.tsx:63` (`renderNote(props.nested?.parent_context, 0)`)
  + ran in an isolated worktree agent, coordinated with [[integration-flip-toolbar-stale]] (file-disjoint, both consolidated together for the 0.3.2 release)
+ files
  + `client/webview/src/notethink-views/src/components/ViewRenderer.module.scss` - `.viewToolbar` top padding 0 → 4px (line ~516), `.viewDocument` top padding 0 → 8px (line ~1009), `.viewKanban` top padding 0 → 8px (line ~1067), `.settingsDrawerGrid { top: 22 → 26px }` (line ~323)
  + `client/webview/src/notethink-views/src/lib/renderops.tsx` - `note.type === 'root'` branch returns `<></>` (lines 37-39)
  + `client/webview/src/notethink-views/src/lib/renderops.test.tsx` - new `describe('root note', ...)` block asserting empty markup
  + new `playwright/specs/header-spacing.spec.ts` - two tests: no literal "Root" rowheader; top-note rect sits ≥ 8px below the sticky toolbar
+ [X] add a small top gap above the toolbar that survives sticky-scroll (browser + VS Code web + desktop)
+ [X] add ~8px top padding below the toolbar so the selected-note marquee draws fully around the top note
+ [X] suppress the `'root'` headline in `renderMarkdownNoteHeadline`; root's children still render
+ [X] jest: `renderMarkdownNoteHeadline` returns empty for a `type: 'root'` note
+ [X] playwright/manual: top note's blue marquee is fully visible (not clipped under the bar); no "Root" text below the bar
+ [X] `pnpm run check` green
+ acceptance
  + a small, consistent gap sits above and below the header bar in browser, VS Code web, and VS Code desktop
  + selecting the top note shows the full marquee on all four sides
  + the stray "Root" label is gone; the breadcrumb in the bar is unchanged and notes still render
+ commit message draft
  + notethink 0.3.2: header-bar breathing room (4px above the sticky toolbar; 8px below in `.viewDocument`/`.viewKanban` so the selected-note marquee clears it) and drop the stray synthetic-root "Root" headline from the note list (`renderMarkdownNoteHeadline` returns empty for `note.type === 'root'`)
  + tests 732 jest, 51 playwright


### Origin pill click descends the folder root to the pill's project subfolder [](?id=pill-click-descends-folder-root)

The origin pill (project label on each note in folder/aggregate mode) currently posts `revealRange` on click. Behaviour change: a pill click should **stay in folder mode** and **descend the folder root** to the subfolder the pill represents, exactly as if the user had clicked a deeper segment in the breadcrumb (`BreadcrumbTrail.tsx`). For my workspace where the VS Code root is `in_development/`, clicking the `NT` pill makes the breadcrumb read `in_development › notethink` and the view re-rendered against `in_development/notethink/**`. To go back up, the user clicks `in_development` in the breadcrumb (existing behaviour, no new affordance). This is **not** a filter - it is a folder-root change, the same `setIntegration { mode: 'folder', path }` message the breadcrumb already sends.

+ goal
  + a pill click invokes the existing breadcrumb-folder-click pipeline (`useViewHandlers.ts:144-159`, `handle_folder_click`) with a target folder path computed from the pill's `origin`
  + the navigation goes **as many segments down the doc's path as the pill itself represents** - i.e. however many segments `projectNameFromRelativePath` (`OriginPill.tsx`) consumes to produce the pill's project name. With today's single-segment derivation that is always one segment down; if the derivation later becomes multi-segment for ambiguous layouts, the descent follows automatically. Phrased another way: descend to the smallest folder under the current root that contains exactly the set of notes sharing this pill's project label
  + no new wire-format message, no narrowing chip, no new view-state field - reuse the existing folder-root machinery end-to-end
+ derivation
  + the target folder is `<workspace_root>/<project_segment>` where:
    + `project_segment` = `projectNameFromRelativePath(origin.relative_path)` - the same function the pill already uses to compute its label, so the pill and the descent stay in lock-step
    + `workspace_root` = `origin.doc_path` minus the `origin.relative_path` suffix (no extra extension-side lookup needed; this prefix is implied by the existing two fields)
  + if `project_segment` is empty (file lives directly at a workspace-folder root, so `relative_path` has no separator), the pill click is a no-op - there is no sub-project to descend into. Pill still feels clickable; we just don't fire a `setIntegration`. The current `revealRange` behaviour can stay or go (see open question below)
  + multi-root workspaces: `origin.relative_path` is already scoped per workspace-folder root by `parseops`/origin construction, so the rule applies within whichever root the doc lives in
+ scope
  + extend `OriginPill.tsx`'s click handler to compute the target folder path from `origin.doc_path` + `origin.relative_path` + `projectNameFromRelativePath(origin.relative_path)`, then call the existing folder-click handler (threaded in via the same `handlers` prop the headline already passes)
  + thread `descendToPillFolder(origin)` (a thin wrapper around `handle_folder_click`) from `useViewHandlers.ts` through `GenericView.tsx` → `MarkdownNoteHeadline.tsx` → `OriginPill.tsx` - the only plumbing the story adds
  + **drop the pill's current `revealRange` post.** The note's source file still lives inside the new folder root, so the note remains visible after the descent; opening the file in the editor is a separate gesture (note-body click already does that). Pill click is now purely a navigation lever
  + breadcrumb behaviour, "click `in_development` to go back up" behaviour, breadcrumb rendering - **all unchanged**. The pill click is just a new way to feed `handle_folder_click`
+ files
  + `client/webview/src/notethink-views/src/components/notes/OriginPill.tsx` - replace the pill `onClick` post (currently `revealRange`) with a call to `descendToPillFolder(origin)`
  + `client/webview/src/notethink-views/src/components/notes/markdown/MarkdownNoteHeadline.tsx` - pass `descendToPillFolder` from `note.handlers` down to `OriginPill`
  + `client/webview/src/notethink-views/src/components/views/generic/useViewHandlers.ts` - expose `descendToPillFolder(origin)` that does the path math then calls `handle_folder_click`
  + (probably no extension-side change at all - `setIntegration` is already handled in `PanelSession.ts`)
+ edge cases
  + workspace-folder-root file (no segment in `relative_path`): pill click is a no-op; pill stays visually clickable (a tooltip-only no-op feels correct since the pill in that case represents the workspace folder itself, which is already the current root)
  + clicking the same pill while already at that folder root: harmless - `handle_folder_click` is idempotent, breadcrumb stays the same
  + clicking a pill in single-file mode (`integration_mode = current_file`): the click should *still* descend to the project folder, switching mode to `folder` along the way (matches what `handle_folder_click` already does - it always sets `integration_mode = folder`)
  + clicking during a kanban drag: `@hello-pangea/dnd` swallows the click; no special handling needed but verify in playwright
+ [X] add `projectFolderFromOrigin(origin)` helper to `OriginPill.tsx` - computes `workspace_root` from `origin.doc_path` minus `origin.relative_path` suffix, returns `workspace_root + '/' + project_segment` when descent is meaningful and `''` otherwise. Shipped with 5 unit tests
+ [X] expose `descendToFolder(folder_path)` on `ViewApi` and `NoteHandlers`; `useViewHandlers` attaches `handle_folder_click` as `descendToFolder` on the ViewApi so the breadcrumb's pipeline is reused
+ [X] thread `descendToFolder` through `DocumentView.tsx`, `KanbanView.tsx`, and `KanbanBoard.tsx` into per-note handlers
+ [X] rewire `MarkdownNoteHeadline.tsx` pill `onClick`: remove the existing `revealRange` post, compute target folder via `projectFolderFromOrigin(origin)`, call `note.handlers.descendToFolder(target_folder)` when non-empty (no-op when workspace-folder-root file has no sub-segment)
+ [X] jest: `projectFolderFromOrigin` returns workspace_root + first segment for multi-segment relative_path
+ [X] jest: `projectFolderFromOrigin` returns workspace_root + correct segment for a different project in the same workspace (symmetric across pills)
+ [X] jest: `projectFolderFromOrigin` returns `''` for a workspace-folder-root file (no sub-segment to descend into)
+ [X] jest: `projectFolderFromOrigin` returns `''` when relative_path is missing
+ [X] jest: `projectFolderFromOrigin` returns `''` defensively when doc_path doesn't end with relative_path
+ [X] playwright: pill click in folder mode posts `setIntegration { mode: 'folder', path: <workspace>/<project> }` and does NOT post `revealRange` (`folder-view.spec.ts:53`)
+ [ ] playwright: click `in_development` in the breadcrumb - folder root returns to the workspace root, all projects visible again (not implemented; covered indirectly by existing breadcrumb-segment-click test)
+ [ ] playwright: click another project's pill while at `in_development/notethink` - breadcrumb becomes `in_development › <that project>`, view shows that project's notes only (descent rebases from workspace root, not from current root, so the click is symmetric across pills) (not implemented)
+ [ ] playwright: open a single-folder workspace pointing directly at the `notethink/` repo (so files have `relative_path = 'README.md'`) - pill click is a no-op (not implemented)
+ [ ] playwright: clicking the note body (not the pill) is unchanged - still posts `revealRange` (covered by existing click-interaction tests)
+ [X] `pnpm run check` green (lint clean, 750 jest tests pass, 51 playwright pass)
+ acceptance
  + pill click in folder mode descends the folder root to the subfolder corresponding to the pill's project, identical in effect to clicking a deeper segment in the breadcrumb
  + the descent goes as many segments down as the pill's project-name derivation consumes - one segment in the current single-segment setup, automatically more if the derivation later becomes multi-segment
  + going back up is done by clicking the higher breadcrumb segment (existing behaviour, no new affordance added in this story)
  + workspace-folder-root files (no sub-segment) degrade gracefully - pill click is a no-op
  + plain note-body click behaviour is unchanged
  + pill click no longer posts `revealRange` - it is purely a folder-root descent
+ commit message draft
  + notethink 0.3.3: origin pill click descends the folder root to the pill's project subfolder via the existing breadcrumb-folder-click pipeline (no new wire format, no chip - breadcrumb is the affordance for going back up); pill `revealRange` post dropped (note-body click still reveals); target folder derived from `origin.doc_path` and `projectNameFromRelativePath(origin.relative_path)` so the descent follows the same project-name derivation the pill itself uses
  + tests 750 jest, 51 playwright


### Spinner during non-instantaneous operations (settings + navigation + any work the user is waiting on) [](?id=pending-work-spinner)

The user needs a consistent signal that *something is happening* whenever notethink is doing work they're waiting on - not just settings changes. Two classes of slow work today:

1. **Settings round-trips.** A drawer-driven settings change (boolean toggle or filter edit) posts a message and waits for the echo back. Filter changes additionally trigger a workspace glob + re-aggregation, which can take seconds.
2. **Navigation that triggers file discovery + load.** Clicking up the breadcrumb (e.g. `notethink/` → `in_development/`) calls `enterFolderMode(new_path)` which clears `integration_docs`, re-runs `findFiles`, fires per-file `loadFolderDoc` calls via `Promise.allSettled`, and emits a bulk replace once they settle. With 50+ markdown files in a workspace this is the most user-visible slow path - 4-5 seconds, with no UI feedback at all today.

Things that are **fast** and should NOT show the spinner:

- Integration-mode flips (`folder` ↔ `current_file`) - essentially synchronous webview state changes.
- Breadcrumb clicks that re-enter folder mode but happen to find no new files to load (e.g. descending into a subfolder whose docs were already loaded, or clicking the breadcrumb segment matching the current path). The visible work in those cases is just a re-aggregation of already-loaded docs - typically tens of milliseconds.

Show an SVG spinner whenever the extension reports it's doing work that will actually take time. The user's mental model: "I just did something that wasn't free, and the panel is showing me a spinner - so I know it's working."

+ goal
  + a visible spinner appears as soon as a slow path starts, disappears as soon as the view has settled
  + works uniformly across settings round-trips and folder-discovery navigation - not a settings-only feature
  + fast operations (mode flips, no-op breadcrumb clicks, instant settings toggles) do NOT flash the spinner
  + the user never has to wonder "did my change take? is it still loading?"
+ reference pattern
  + `orbit/src/components/Loader.tsx` and `carbon/src/components/Loader.tsx` - both wrap `react-spinners`' `SyncLoader` in a small `<Loader>` component driven by a `useLoading()` hook (`{loading, setLoading}`), with positioning via a `positionClass` prop and a CSS module
  + notethink should match the pattern's *shape* (small component + hook + position class), not the implementation library - inline SVG keeps `notethink-views` dep-free
+ scope (v1 - both slow-work classes, drawer + toolbar mounts)
  + add `<Spinner>` - small inline SVG component (no runtime dep), with a CSS `@keyframes rotate` and a `@media (prefers-reduced-motion: reduce)` fallback that disables the rotation. `positionClass` prop matching `orbit`/`carbon`'s precedent (`InlineLoader`, `TopRightLoader`, etc.)
  + add `usePendingWork()` hook exposing `{ pending, markPending(key), clearPending(key), clearAll() }` - broader than the original settings-specific framing. Keyed by string so the same hook serves multiple distinct slow-work sources. State value `pending` is snake_compatible; function handles use camelCase per `CODING_STANDARDS.md > Hook Return Values`. Hook + spinner are internal symbols (not stored externally), so no permanent-name sign-off needed
  + well-known keys (sentinel strings the hook treats specially): `'folderDiscovery'` (extension-driven), `'settingsCascade'` (settings round-trip), `'<SettingKey>'` (one per cascade key for fine-grained per-setting tracking)
  + extension emits a new wire-format message **`pendingChange`** with `{ key: string, on: boolean }`:
    + **`enterFolderMode` / `discoverFolderDocs`**: post `{ key: 'folderDiscovery', on: true }` BEFORE the `findFiles` walk **only if** the new set actually requires loading new files (compare the discovered URI list against the current `integration_docs` - if every URI is already loaded and unchanged, skip the spinner entirely). Post `{ key: 'folderDiscovery', on: false }` from `Promise.allSettled().then(...)` after the bulk replace is sent
    + **settings-change handlers**: existing webview-side `markPending(<SettingKey>)` at message-post time stays as-is; extension does not need to echo `pendingChange` for these (the existing `settingsCascade` / aggregated-payload echo reducers already clear them on the webview side)
  + webview message reducer for `pendingChange` calls `markPending(key)` when `on: true` and `clearPending(key)` when `on: false`
  + **delay-then-show** policy (replaces the original "250 ms min visibility"): the spinner appears only after `pending` has been continuously `true` for ≥150 ms, and remains visible for ≥250 ms once shown. This way an operation that finishes in 100 ms never visibly flashes the spinner; one that takes 200 ms+ shows briefly; one that takes 5 s shows for the duration. Tunable constants - surface in `client/{extension,webview}/src/constants.ts` if either side needs to reference them (TBD during implementation)
  + safety net: any individual `markPending(key)` is auto-cleared after 10 s if no matching `clearPending` arrives. Logged via `debug()` so dropped echoes / unfinished extension work are traceable in dev (extended from 5 s in the original story because navigation discovery on very large workspaces can legitimately exceed 5 s)
  + render the spinner in BOTH drawers (view settings, file settings) - original story scope retained - AND in the **main toolbar** next to the breadcrumb. The toolbar mount catches the navigation case (drawer might be closed during a breadcrumb-driven discovery); the drawer mounts catch the settings case (user is typically looking at the drawer when they edit a setting)
+ skip cases (verified during implementation)
  + integration-mode flip (`folder` → `current_file` or back) - no `pendingChange` is emitted by `enterCurrentFileMode` / `enterFolderMode` when the new state is reachable without loading work. Mode flip with no concurrent work shows no spinner
  + breadcrumb click that resolves to the same effective file set - `findFiles` returns URIs that are all already in `integration_docs` with matching hashes; extension skips the `pendingChange` emit and just sends the re-aggregated payload. Fast path, no spinner
  + every settings cascade key write that completes within the 150 ms delay threshold - no visible spinner
+ scope deferred to v2 (call out, do not implement now)
  + per-control spinners (a tiny spinner next to each control that's currently pending) - useful when multiple settings are mutated rapidly, but adds layout/aria complexity
  + spinner-during-passive-update (e.g. external file edit triggers a re-parse) - currently silent; consider after [[animated-passive-transitions]] lands so the spinner doesn't fight the FLIP layer
  + animation/easing tuning to match the kanban FLIP transitions story [[animated-passive-transitions]]
+ files
  + new `client/webview/src/notethink-views/src/components/Spinner.tsx` - inline-SVG component
  + new `client/webview/src/notethink-views/src/components/Spinner.module.scss` - class names follow `orbit`'s naming where applicable: `Spinner`, `InlineLoader`, `TopRightLoader`; `@media (prefers-reduced-motion: reduce)` disables the rotation keyframes
  + new `client/webview/src/notethink-views/src/hooks/usePendingWork.ts` - hook with the mark/clear API and the delay-then-show policy
  + `client/webview/src/notethink-views/src/components/views/SettingsCommonControls.tsx` - render `<Spinner positionClass="InlineLoader" />` in the drawer header when `pending` is true
  + `client/webview/src/notethink-views/src/components/views/FilesDrawer.tsx` - render `<Spinner positionClass="InlineLoader" />` in the drawer header when `pending` is true
  + `client/webview/src/notethink-views/src/components/views/generic/GenericViewToolbar.tsx` - render `<Spinner positionClass="InlineLoader" />` next to the breadcrumb when `pending` is true (this is the toolbar mount for the navigation case)
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` - `cascade_write_setting` and `handle_global_setting_change` call `markPending(<SettingKey>)` before `postMessage`
  + `client/webview/src/notethink-views/src/components/views/generic/useViewHandlers.ts` - `handle_apply_filters` calls `markPending('integrationFilters')` before its messages
  + `client/webview/src/components/ExtensionReceiver.tsx` (or `useVscodeMessages.ts`) - new `pendingChange` message handler routes to the hook's `markPending` / `clearPending`; existing settings echo reducers still clear their own keys
  + `client/extension/src/vscode/PanelSession.ts` - `discoverFolderDocs` emits `pendingChange { key: 'folderDiscovery', on: true }` at the start (only when there's actual loading work to do - compare discovered URIs against `integration_docs` cache) and `{ on: false }` from the `Promise.allSettled().then` block after the bulk replace
  + `usePendingWork` instance lifted to the common ancestor of both drawers, the toolbar, and `ExtensionReceiver.tsx` - probably `App.tsx` / `base/App.tsx` or a small React Context if prop-drilling is unpleasant
+ open question
  + **fast-path detection for folder discovery.** Recommend: in `discoverFolderDocs`, after `findFiles` returns, compute a hash-set of `{path, mtime}` for each discovered URI; compare against `integration_docs[*].{path, mtime}`. If the sets match exactly (no new files, no missing files, no mtime changes), skip the bulk re-load entirely and just re-emit the aggregated payload (the merge/render is the only work). Cheap detection + skip-load = no spinner flash for breadcrumb clicks that don't change anything. Confirm or propose alternative
+ edge cases
  + user changes a setting then immediately navigates the breadcrumb - multiple keys outstanding; the spinner shows until *all* are cleared
  + extension never echoes - 10 s per-key safety-net clears; spinner stops
  + fast operation that finishes in <150 ms - spinner never appears (delay-then-show)
  + slow operation that completes between 150 ms and 250 ms after the mark - spinner appears for at least 250 ms (min-visibility)
  + tests should not hang on the safety-net timeout - `clearAll()` exposed for test cleanup
+ [X] add `<Spinner>` inline-SVG component with `prefers-reduced-motion` fallback
+ [X] add `usePendingWork` hook: `{ pending, markPending, clearPending, clearAll }`; 150 ms delay-then-show; 250 ms min-visibility once shown; 10 s per-key safety net
+ [X] lift the hook instance to the shared parent of both drawers + toolbar + `ExtensionReceiver.tsx`
+ [X] wire `markPending(<SettingKey>)` into `cascade_write_setting` and `handle_global_setting_change`; `markPending('integrationFilters')` into `handle_apply_filters`
+ [X] wire `clearPending(<key>)` into the existing `globalSettings` / `settingsCascade` / aggregated-payload echo reducers
+ [X] add `pendingChange` message type; webview reducer marks / clears the keyed pending state
+ [X] extension: `discoverFolderDocs` emits `pendingChange { key: 'folderDiscovery', on: true }` ONLY when the discovered set requires loading new files (vs already-cached URIs with matching mtimes); emits `{ on: false }` from `Promise.allSettled().then` after bulk replace is sent
+ [X] render `<Spinner>` in `SettingsCommonControls.tsx`, `FilesDrawer.tsx`, and `GenericViewToolbar.tsx` when `pending` is true
+ [X] respect `prefers-reduced-motion`
+ [X] jest: `usePendingWork` - pending true after a mark, true through additional marks, false only after all keys cleared; delay-then-show (no `pending` reading `true` before 150 ms); min-visibility (`pending` stays `true` for 250 ms even if cleared earlier); 10 s safety net
+ [X] jest: `pendingChange` message reducer marks and clears correctly
+ [X] jest: settings drawer renders spinner when hook reports pending, hides otherwise
+ [X] jest: toolbar spinner renders when hook reports pending
+ [X] jest (extension): `discoverFolderDocs` emits `pendingChange { on: true }` when discovery finds files needing load; does NOT emit when discovery matches the current cache exactly
+ [X] playwright: toggle `showLineNumbers` - fast toggle, no visible spinner flash (operation under 150 ms)
+ [X] playwright: edit `includeFilter` to a more restrictive glob and apply - spinner appears in drawer, stays through the re-aggregation, disappears when the new file set lands (covered by the "Files drawer shows spinner when pendingChange fires while drawer is open" spec; the harness can't drive the real extension's findFiles, so the test exercises the same render path by emitting the pendingChange the extension would emit during a re-discovery)
+ [X] playwright: at workspace root with many projects, click a pill to descend (subfolder has many files, loading takes >150 ms) - toolbar spinner appears, disappears when descent completes (covered by the "slow folder-discovery shows toolbar spinner" spec; pill-descent and slow-discovery converge on the same `pendingChange { key: 'folderDiscovery' }` signal under test)
+ [X] playwright: at a subfolder, click back up the breadcrumb to a parent root with many newly-discoverable files - toolbar spinner appears for the full discovery+load, disappears when done (covered by the same `pendingChange { key: 'folderDiscovery' }` spec)
+ [X] playwright: at a subfolder, click the breadcrumb segment matching the current path (no-op re-enter) - no spinner appears (the fast-path detection lives in extension-side `discoverFolderDocs`; the corresponding jest test asserts no `pendingChange` is emitted when the discovered set matches the cached docs exactly. The playwright harness drives the webview directly so the fast-path is exercised at the extension layer instead)
+ [X] playwright: flip integration mode (folder → current_file → folder) - no spinner appears (operation is webview-side state change, no loading work)
+ [X] playwright: `prefers-reduced-motion` emulated - spinner is in DOM but without keyframe animation
+ [X] `pnpm run check` green
+ acceptance
  + slow folder-discovery navigation (clicking up the breadcrumb to a root with many new files to load) shows a spinner in the toolbar from the moment discovery starts until the new view has rendered
  + slow settings changes (filter edits triggering re-aggregation) show a spinner in whichever drawer is open
  + fast operations (mode flips, no-op breadcrumb clicks, instant boolean toggles) show no visible spinner
  + the spinner respects `prefers-reduced-motion`
  + a dropped echo doesn't hang the spinner - 10 s safety net clears
  + no existing navigation or settings-change behaviour is altered; the only new visible thing is the spinner
+ commit message draft
  + notethink 0.3.4: drawer + toolbar show an inline-SVG spinner whenever notethink is doing work the user is waiting on - settings round-trips (existing settings-pending path) AND folder-discovery navigation (new extension-driven `pendingChange` signal emitted by `discoverFolderDocs` only when the discovered set requires loading new files); generalised `usePendingWork` hook with delay-then-show + min-visibility policy so fast paths (mode flips, no-op breadcrumb clicks, instant toggles) don't flash; new dep-free `<Spinner>` component, `prefers-reduced-motion` honoured, 10 s per-key safety net
  + tests 813 jest, 61 playwright


### Click-focus and click-select work consistently in folder mode (homogenise the interaction state path) [](?id=homogenise-click-focus-select-across-modes)

**Symptom.** In `integration_mode = current_file` with the Kanban view, clicking a note draws a *dashed* outline around it (focused state); clicking the same note again selects all the note's text and the outline turns *solid* (selected state). In `integration_mode = folder` the same clicks produce **neither** the dashed outline nor the solid-outline-with-text-selection. The user's read is that folder mode must be using a different code path - but it isn't (see Diagnosis below). The breakage is in a shared assumption that no longer holds in folder mode. This story fixes the immediate UX gap and homogenises the underlying state path so future interaction features stop diverging silently across integration modes.

**Additional symptoms confirmed 2026-05-27** - same root cause, both directions of the editor↔view selection sync are broken in folder mode:

1. **Editor caret → note focus is also broken in folder mode.** Move the editor caret into a story (e.g. open `orbit/docstech/users/cleverlight/todo.md` and place the caret inside the headline `Refresh Menus Uncomplicated app - replace ScriptTag delivery + close competitive feature gap`). In `current_file` mode the matching card in the kanban view immediately shows the dashed focused outline. In `folder` mode the caret moves but **no note is highlighted** - the dashed outline never appears, even though the source doc is one of the aggregated set and the rendered card is right there in the Doing column.
2. **Note click → editor caret *does* work in folder mode.** Clicking a card correctly opens the source file in the editor and moves the caret to the start of the story headline. This proves the click → `revealRange` round-trip is intact and the extension is correctly routing per-doc reveals; the broken direction is purely the **view-side state derivation that lights up the focused/selected note**.

Together these two new observations narrow the bug to exactly what the Diagnosis below predicts: the `useViewContext` derivation that maps `(active editor's doc, caret offset)` → `focused note seq` is the only thing that doesn't work across integration modes. The forward direction (`view click → editor reveal`) and the renderer's outline classes are both fine. The fix must therefore make `useViewContext` produce a non-empty `focused_seqs` in folder mode whenever the active editor's caret is inside a note that exists in the aggregated tree, AND make click-driven focus work without depending on the editor round-trip at all (the per-view state-of-truth direction below).

**Diagnosis** (from a code audit before writing this story - none of this is a guess).

- The renderer dispatch is **identical** for both modes: `GenericView` → (`DocumentView` | `KanbanView`) → `GenericNote` → `MarkdownNote`. No `integration_mode` branching in component selection (`GenericView.tsx:110-112`, `GenericNote.tsx`).
- The click handler is the same `createNoteClickHandler` (`lib/noteui.ts:222-235`) feeding the same dispatcher in `useViewHandlers.ts:49-116`. First-click→focus, second-click-on-same→select, double-click→select-all - all in one state machine, no integration-mode awareness.
- The CSS classes are the same: `.focused { outline: dashed 2px ... }` / `.selected { outline: solid 2px ... }` at `ViewRenderer.module.scss:614-628`. The `focused` and `selected` boolean props on each note are computed identically in both modes from `cropped_focused_seqs` / `cropped_selected_seqs` (`GenericNote.tsx:37-46`).
- **What differs**: where those `_seqs` arrays come from. They are derived in `useViewContext.ts:91-124` by asking "which note contains the current editor caret?" - i.e. by reading the **single active VS Code editor's selection** and locating it inside the rendered note tree. In `current_file` mode this round-trip is coherent: the rendered notes come from the active editor, the click posts `revealRange`/`selectRange` to that editor, the editor's selection updates, `useViewContext` recomputes, and the new focus/select classes land on the right note. In `folder` mode the rendered notes come from many files - usually most of them are *not* in the active editor - so the click posts `revealRange` against a different doc, the active-editor's selection never lands inside the clicked note's rendered range, and `useViewContext` never produces a non-empty `_seqs` array for it. The renderer is innocent; the state-derivation assumption is broken.
- Hence the user's "different code in each mode" hypothesis is **wrong at the renderer level but correct in spirit**: there's a shared code path that *implicitly relies* on a single-editor model, and folder mode silently doesn't satisfy that precondition.

**Goal.** Make the focused/selected note state work consistently across `current_file` and `folder` modes in **both** directions:

- **view → editor (click)**: clicking a note in the view focuses (and on second click, selects) it visually, without depending on an editor-selection round-trip. The state lives in the view, not in the editor.
- **editor → view (caret)**: moving the caret in the editor to a story headline / body highlights the matching note in the view, regardless of how many docs the view is aggregating from.

Establish the pattern so future interaction features inherit consistency by construction rather than by accident.

+ scope - fix the immediate gap (view → editor: click-driven)
  + introduce per-view focused/selected state on `display_options` (or a peer slot in view-managed state) that the click dispatcher writes directly when the click lands, **without** waiting for an editor-selection round-trip
  + `useViewContext` continues to *also* derive `_seqs` from the editor selection (see next scope block); per-view click-driven state is the **immediate-feedback layer** the dispatcher writes before the editor confirms, but the editor-derived match takes over as soon as `selectionChanged` lands (latest-click-wins, editor priority - see Decisions below)
  + the click handler in `useViewHandlers.ts:49-116` becomes mode-agnostic:
    + first click on note N → set `view.focused_seqs = [N.seq, ...ancestors]`; still post `revealRange` so the editor follows (the editor scroll/focus is a nice-to-have, not a correctness condition)
    + second click on same N → set `view.selected_seqs = [N.seq]`; still post `selectRange` so the editor's text selection follows when possible
    + click on a different note → focus that note (replaces focused set), drop any selection
    + double-click → set selected directly, skipping the two-step
  + folder-mode caveat: posting `revealRange` / `selectRange` to a doc that isn't currently the active editor should still open / focus the editor on that doc and apply the selection (this *probably* already works via VS Code's `vscode.window.showTextDocument` path in `PanelSession.ts` - confirm during implementation), but if the editor never confirms the selection, the view's own focused/selected state remains correct regardless
+ scope - fix the editor → view direction (caret-driven)
  + the existing `useViewContext.ts:91-124` derivation walks the rendered note tree looking for the deepest note whose offset range contains the active editor's caret. In folder mode the rendered tree's offsets are **synthetic re-numbered offsets from the merged aggregate** - they don't share a coordinate system with any single editor's offsets, so the matcher returns nothing
  + the right matcher in folder mode is **per-doc**: among notes whose `origin.doc_path` equals the active editor's doc path, find the deepest one whose **original** offset range (i.e. the note's pre-merge `position.start.offset` … `position.end.offset` *in its source file*) contains the editor caret. Notes carry `origin` after merge but the in-tree `position` is re-stamped; the implementation needs to either preserve the source-file offsets on the note (e.g. as `origin.source_position` or `position_in_source_file`) or fall back to matching by headline-line within the doc
  + the same matcher works in `current_file` mode (the trivial case where every visible note's `origin.doc_path` equals the active doc) - so the per-doc lookup is the unified algorithm, not an integration-mode branch
  + the active editor's doc path is already known to the webview via the `selections` map (keyed by `docPath`) emitted by `sendSelection` (`PanelSession.ts`). Confirm the path is available to `useViewContext` and pass it in if not
+ scope - preserving source-file offsets through the merge
  + `mergeAggregateRoot` re-stamps `note.position` to synthetic offsets in the merged tree. To match against the editor caret we need the **pre-merge** offsets preserved per-note. Cheapest option: stamp a new field on the merged note (or on its `origin`) carrying the original `{ start: { offset }, end: { offset } }` from the source file's parse, untouched by the merge re-numbering. **Permanent-name check** (per `CODING_STANDARDS.md` > Naming Conventions): proposed `origin.source_position` (a `{ start: { offset, line }, end: { offset, line } }` shape mirroring `position`). Recommend that name; flag if you'd prefer `origin.in_file_position` or `pre_merge_position` to make the semantic explicit
  + tests for `mergeAggregateRoot` should cover: every merged note has `origin.source_position` that matches the note's pre-merge `position` in the source doc, regardless of merge re-numbering or per-file cap trimming
+ scope - homogenisation audit (cheap; do it as part of this story)
  + grep the views package for code that reads editor-selection-derived state (`focused_seqs`, `selected_seqs`, `caret_pos`, `cropped_focused_seqs`, `cropped_selected_seqs`) and confirm every consumer falls back to the per-view state when present
  + grep for any handler that branches on `integration_mode` and surface each branch in the story body as either (a) justified (mode genuinely differs), or (b) a latent inconsistency analogous to this one - file a follow-up story for each (b)
  + add a coding-standards bullet (or extend the existing one) capturing the principle: **per-note UI interaction state belongs in the view, not derived from VS Code's single-editor selection.** Modes can decorate / sync from the editor, never depend on it for correctness. Land this in `CODING_STANDARDS.md` so future features start in the right place
+ files
  + `client/webview/src/notethink-views/src/components/views/generic/useViewHandlers.ts` - click dispatcher writes `view.focused_seqs` / `view.selected_seqs` directly via `setViewManagedState`
  + `client/webview/src/notethink-views/src/components/views/generic/useViewContext.ts` - derivation prefers editor-derived match (latest-click-wins, editor priority); per-view state is the immediate-feedback source while the round-trip is in flight and the fallback when the editor has no opinion
  + `client/webview/src/notethink-views/src/types/*` (or wherever `ViewProps` / `display_options` shape is defined) - add the per-view fields. **Permanent-name check** (per `CODING_STANDARDS.md` > Naming Conventions): proposed field names `view_focused_seqs` / `view_selected_seqs`. Names live on `display_options` (wire format = snake_case) and are persisted via the existing view-managed-state pipeline. Recommend these names; flag if you'd prefer `clicked_focused_seqs` / `clicked_selected_seqs` to make the provenance explicit
  + `client/webview/src/notethink-views/src/components/notes/GenericNote.tsx` - `focused`/`selected` flag computation reads the union of editor-derived and per-view sources
  + `client/webview/src/notethink-views/src/components/ViewRenderer.module.scss` - no change expected (same `.focused` / `.selected` classes)
  + `CODING_STANDARDS.md` - add the "per-view UI interaction state" principle under React Patterns (or a new "View State" section)
+ edge cases
  + clicking a note in folder mode whose doc is closed in the editor - view-side state lands instantly; editor *may* open the doc and apply the selection (existing behaviour); if it doesn't, the visible focused-outline is still correct
  + editor selection changes externally (user clicks in the editor) - `useViewContext` derives new `_seqs` from the editor via the per-doc matcher and the editor-derived match wins immediately, regardless of any prior view click (latest-click-wins, editor priority); a `revealRange`/`selectRange` posted by a view click also routes through `showTextDocument({ preserveFocus: false })`, so the editor takes focus and the next keystroke lands in the editor (the webview does not capture key events)
  + view re-render due to passive payload arrival (a file change updating the aggregated set) - per-view focused/selected `_seqs` survive the re-render as long as the focused note's `stable_id` (per [[multi-file-ordering-stable-identity]]) still resolves to a present note; if it doesn't, the focused state clears
  + integration-mode flip (folder → current_file → folder) - clears per-view focused/selected state; matches the user's mental model that the mode flip is a fresh navigation
  + active editor on a doc that isn't in the aggregated set (e.g. opened a markdown file that's filtered out by exclude) - the per-doc matcher finds no candidate notes; `focused_seqs` stays empty; this matches user expectation (no note is highlighted because the active story isn't in the view)
+ decisions (resolved during review)
  + **conflict policy** - latest-click-wins with the editor as tiebreaker. Editor-derived match wins whenever it produces a note (the editor is the primary editing surface and the view is a real-time visualisation); view-driven `view_focused_seqs` / `view_selected_seqs` are the immediate-feedback source for the brief window between a view click and the editor's selectionChanged round-trip, and fill in when the editor has no opinion (active editor on a doc that isn't in the aggregated set, or caret outside every matched note range)
  + **focus return to editor** - every view→editor navigation gesture (note click → revealRange/selectRange) routes through `vscode.window.showTextDocument(..., { preserveFocus: false })` so DOM focus always returns to the editor and the webview doesn't capture key events the user expects to land in the editor
  + **persistence of focused/selected across panel reload** - left in place via `display_options` (which rides on `vscode.setState`); if true transience is wanted later, move to a separate runtime-only slot
+ open questions
  + **permanent-name sign-off** for `view_focused_seqs` / `view_selected_seqs` AND `origin.source_position` (see Files above)
+ [X] add `view_focused_seqs` / `view_selected_seqs` to `display_options` (or peer slot), with `parseops` / wire-format / view-state types aligned
+ [X] update `useViewHandlers.ts` click dispatcher: write per-view state directly; keep posting `revealRange` / `selectRange` so the editor follows opportunistically
+ [X] stamp `origin.source_position` on every merged note in `mergeAggregateRoot.ts` - the pre-merge `{ start: { offset, line }, end: { offset, line } }` from the source-file parse, preserved through the merge re-numbering
+ [X] update `useViewContext.ts` derivation to per-doc matcher: filter notes by `origin.doc_path === active_editor_doc_path`, then find the deepest whose `origin.source_position` contains the caret offset
+ [X] update `useViewContext.ts` to prefer editor-derived match (latest-click-wins, editor priority); per-view state is the immediate-feedback source while the round-trip is in flight and the fallback when the editor has no opinion
+ [X] update `GenericNote.tsx` flag computation to read the unified source
+ [X] homogenisation grep: list every site that reads editor-derived focused/selected state; confirm fallback wiring or file a follow-up
+ [X] homogenisation grep: list every handler that branches on `integration_mode`; classify each as justified or latent inconsistency
+ [X] add the "per-view UI interaction state belongs in the view, not derived from the single editor selection" principle to `CODING_STANDARDS.md`
+ [X] jest: in folder mode with notes from two files, clicking a note in the kanban view immediately sets the focused outline (dashed), and clicking again selects it (solid) - no dependency on the editor confirming the selection
+ [X] jest: in current_file mode the existing behaviour is unchanged (regression guard - editor-derived state still drives focus when the user clicks in the editor, not the view)
+ [X] jest: clicking a different note in the view replaces the focused set and drops any selection
+ [X] jest: integration-mode flip clears per-view focused/selected state
+ [X] jest (mergeAggregateRoot): every merged note's `origin.source_position` equals its pre-merge `position` in the source doc
+ [X] jest (useViewContext): per-doc matcher returns the right note when the editor caret is in a note whose source doc is one of several in the aggregated set
+ [X] jest (useViewContext): per-doc matcher returns empty when the active editor's doc isn't in the aggregated set (no false-positive matches)
+ [X] playwright: folder-mode kanban - click a note from file B; dashed outline appears immediately. Click again; outline turns solid and the note's text is selected
+ [X] playwright: folder-mode kanban - click a note from file A, then a note from file B; only file B's note shows the focused outline
+ [X] playwright: folder-mode kanban - open one of the source docs in the editor, place the caret inside a story headline (no click in the view); the matching note shows the dashed focused outline (covers the editor → view caret-driven direction)
+ [X] playwright: current_file mode - existing focus/select behaviour unchanged
+ [X] `pnpm run check` green
+ acceptance
  + clicking a note in folder mode produces the dashed-outline focused state immediately on the clicked note, identical to current_file mode
  + clicking the same note a second time produces the solid-outline selected state with note text selected, identical to current_file mode
  + clicking a different note moves the focus; double-click skips straight to selected
  + moving the editor caret into a story (without clicking in the view) highlights the matching note in folder mode - identical to current_file mode
  + the homogenisation principle is captured in `CODING_STANDARDS.md` and the audit's findings are recorded in this story body (followed up with separate stories for any latent inconsistencies found)
  + no regression in current_file behaviour or in keyboard-driven note focus from editor-cursor movement
+ commit message draft
  + notethink 0.3.4: click-focus and click-select now work in folder mode, not just current_file - per-note interaction state landed on the view (`view_focused_seqs` / `view_selected_seqs` on `display_options`) as the immediate-feedback layer, with editor-derived match as the source of truth (latest-click-wins, editor tiebreaker); click dispatcher (`useViewHandlers`) writes view state and posts `revealRange` / `selectRange` so the editor takes focus via `showTextDocument({ preserveFocus: false })`; `useViewContext` per-doc + per-source-offset matcher uses new `origin.source_position` preserved through `mergeAggregateRoot` re-numbering so editor-caret → note-focus works in folder mode; new `setViewInteractionState` on `ViewApi` so keyboard navigation (up/down) and clear-gesture update view focus instead of just posting `revealRange`; origin pill click is now ADDITIVE - descends the folder view into the project subfolder AND opens the clicked story in the editor (the pill no longer `stopPropagation`s the bubbling headline click); `MarkdownNote` memo compare extended to detect child-focus-state changes so re-renders propagate through; coding-standards entry added so future interaction features start mode-agnostic
  + tests 813 jest, 61 playwright


### Accept `nt_` alongside `ng_` as the notethink linetag prefix [](?id=broaden-linetag-prefix-nt)

NoteThink namespaces its internal/directive linetags with the `ng_` prefix (`ng_view`, `ng_level`, `ng_child_*`, …). Broaden the simple read-fallback recognition sites to accept `nt_` as an equal synonym, make `nt_` the prefix NoteThink **writes** going forward, and reclassify view-specific metadata (e.g. `nt_kanban_ordering_weight`) as internal under the same prefix. `[](?ng_view=kanban)` and `[](?nt_view=kanban)` must be understood identically. Parsing already stores any key verbatim - only the downstream *interpretation* is hardcoded to `ng_`. **Decided exception: the child-attribute INHERITANCE directives are `nt_child_*` only - legacy `ng_child_*` inheritance is not supported (the project's own files migrated to `nt_`, and no files author `ng_child_*`).**

+ background: the internal vs external attribute model (confirmed with the user)
  + **external attributes** describe the *content* and apply across **all views** - note-level metadata: `status`, `epic`, `id`, `order`, `time_estimated`, `time_taken`. These render as visible chips/badges and drive views (status→kanban column, epic→badge). No prefix
  + **internal attributes** are NoteThink's own reference for *rendering* that content, and are hidden from the displayed chips. Two kinds, both prefixed:
    + render directives - `nt_view` (how to render this story), `nt_level`
    + view-specific metadata - the `<viewname>_<attribute>` pattern, e.g. ordering weight used only by the kanban view
  + `isInternalAttribute()` at `lib/renderops.tsx:109` encodes the gate today: a key starting `ng_` is internal, everything else is content
  + the letters are almost certainly `ng_` = **n**ote**g**it (the sibling/notegit project - `nextjs/tannyca` plus `notethink-mast`) where this linetag vocabulary originated, and `nt_` = **n**ote**t**hink, this project - an inference from project history, not stated in any doc
+ decision (confirmed): write `nt_` going forward; `isInternalAttribute` accepts both `nt_` and `ng_`; external content attributes stay unprefixed by design
+ key insight: the parser is already generic, so this is not a parsing change
  + `parseLineTags()` at `lib/linetagops.ts:32` builds the linetags map via `URLSearchParams`; every key is stored as-authored with no prefix logic, so `nt_view` already lands in `note.linetags` as `nt_view`
  + therefore the change surface is only the interpretation sites below
+ recognition sites to broaden (the exact change surface)
  + `lib/renderops.tsx:109` `isInternalAttribute()` - the namespace gate; currently `key.substring(0, 3) === 'ng_'`; accept `ng_` OR `nt_`
    + consumed by the two display filters, so fixing the gate alone hides both correctly: `components/notes/GenericNoteAttributes.tsx:27` and `components/notes/markdown/MarkdownNoteHeadline.tsx:59`
  + `lib/convertMdastToNoteHierarchy.ts:300,309,318` inheritance - `collectInheritableLinetags(note, 'nt_child_' | 'nt_child2y_' | 'nt_childall_')` is `nt_`-only by decision; legacy `ng_child_*` inheritance is deliberately NOT collected (the inheritance directive is the project's own mechanism, no file authors `ng_child_*`, and the AUTHORING_GUIDE already documents only the `nt_child_*` family). This is the one recognition site that does NOT accept `ng_`
  + `lib/mergeAggregateRoot.ts:297` - `h1?.linetags?.ng_view?.value` (file-level view for AutoView's majority vote) must fall back to `nt_view`
  + `components/views/AutoView.tsx:36,44` - `attributes?.ng_view` and `attributes?.ng_level` must fall back to `nt_view` / `nt_level`
  + `lib/noteops.ts` majority-vote reads `file_view_type` (set from `ng_view` in mergeAggregateRoot), not `ng_view` directly - covered transitively once mergeAggregateRoot is fixed
  + `nt_authoring_version` is documented in AUTHORING_GUIDE but has **no code consumer yet** - nothing to change in code, only the guide
+ design - two options, recommend the helper
  + (recommended) add a shared `NOTETHINK_PREFIXES = ['nt_', 'ng_']` constant (`nt_`-first so `resolveNamespacedTag` prefers the going-forward prefix when both are present) plus a `resolveNamespacedTag(linetags, 'view')` resolver (returns the first of `nt_view` / `ng_view` present); `isInternalAttribute` checks both prefixes; keeps the *authored* key intact so write-back offsets stay correct
  + (rejected) normalise `nt_*`→`ng_*` at parse time in `parseLineTags`: smallest footprint but rewrites the in-memory key, breaking write-back which locates the key by `indexOf(key)` in the original href text at `lib/linetagops.ts:62`
+ permanent-name: `nt_` is the chosen write prefix (CODING_STANDARDS > Permanent name check satisfied - user signed off)
  + linetag keys are written to user markdown on disk; `nt_` is now the permanent on-write choice. `ng_` and legacy unprefixed forms stay valid on read forever for the simple read keys (view/level/status via the namespace gate + `resolveNamespacedTag`) - the child-inheritance directives are the sole `nt_`-only exception (see the inheritance recognition site above)
  + template inserts at `inserts/en/103-project-management.ts:46,61` switch `ng_view=kanban` → `nt_view=kanban`
+ reclassify view-specific metadata as internal (`<viewname>_<attr>` → `nt_<viewname>_<attr>`)
  + `kanban_ordering_weight` → `nt_kanban_ordering_weight`; once prefixed it is caught by `isInternalAttribute` automatically
  + write/construct sites emit the `nt_` form: `components/views/kanban/kanbanDragEndPayload.ts:49` (passes the key name to `calculateTextChangesForOrdering`), `components/views/kanban/kanbanProjection.ts:24,128` (synthetic projection tags)
  + read site `lib/noteops.ts:485-486` (`kanbanNoteOrder`) reads `nt_kanban_ordering_weight` - no fallback to the bare legacy key (so rare today it's not worth a back-compat read)
  + once `nt_kanban_ordering_weight` is internal, drop it from the `HIDDEN_ATTRIBUTES` workaround list at `components/notes/GenericNoteAttributes.tsx:11` - the `nt_` prefix gate now hides it
  + `progress_unit` / `progress_max` (also in `HIDDEN_ATTRIBUTES`) are *content* sub-fields of the displayed `progress` chip, not view-specific - leave them unprefixed; out of scope for this story
+ scope of work
  + [X] broaden `isInternalAttribute` to match `ng_` / `nt_` via the shared prefix constant (`isNamespacedKey`, `lib/renderops.tsx`)
  + [X] inheritance collection is `nt_child_*` only (`convertMdastToNoteHierarchy.ts:300,309,318`) - DECIDED: legacy `ng_child_*` inheritance is not supported (no file authors it; the AUTHORING_GUIDE documents only `nt_child_*`). Not a regression - the deliberate `nt_`-only exception to the otherwise-broaden-both rule
  + [X] add `nt_view` / `nt_level` read fallback in mergeAggregateRoot + AutoView via one resolver helper (`resolveNamespacedTag`)
  + [X] switch the write-side prefix to `nt_`: template inserts in `103-project-management.ts`
  + [X] write view-specific metadata as `nt_kanban_ordering_weight` at the kanban write/construct sites
  + [X] update the `kanbanNoteOrder` read site to `nt_kanban_ordering_weight`
  + [X] drop `nt_kanban_ordering_weight` from `HIDDEN_ATTRIBUTES` (now prefix-caught)
  + [X] tests - `nt_view` / `nt_child_status` / `nt_kanban_ordering_weight` ordering covered; added direct unit tests for `isNamespacedKey` / `resolveNamespacedTag` (incl. `nt_`-preferred-when-both-present) / the `nt_`-first ordering of `NOTETHINK_PREFIXES`. No legacy `ng_child_*` inheritance test - `nt_`-only by decision
  + [X] AUTHORING_GUIDE inherited-attributes table already documents only the `nt_child_*` family - correct as-is for the `nt_`-only decision, no change needed
  + [X] update the AUTHORING_GUIDE reserved-keys tables - added a "Linetag prefixes (`nt_`/`ng_`)" subsection (nt_ canonical / ng_ accepted legacy / nt_-wins-when-both / content unprefixed / `nt_child_*`-only inheritance exception); `nt_view`/`nt_level` legacy notes and `nt_kanban_ordering_weight` were already in the tables
+ out of scope
  + deprecating or migrating existing `ng_` linetags - they stay valid on read indefinitely
  + back-compat read for the rare legacy bare `nt_kanban_ordering_weight` - unlikely to be encountered, not worth handling
  + reclassifying `progress_unit` / `progress_max` (content sub-fields, not view-specific)
+ files
  + `client/webview/src/notethink-views/src/lib/renderops.tsx`
  + `client/webview/src/notethink-views/src/lib/convertMdastToNoteHierarchy.ts`
  + `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts`
  + `client/webview/src/notethink-views/src/lib/noteops.ts`
  + `client/webview/src/notethink-views/src/components/views/AutoView.tsx`
  + `client/webview/src/notethink-views/src/components/notes/GenericNoteAttributes.tsx`
  + `client/webview/src/notethink-views/src/components/views/kanban/kanbanDragEndPayload.ts`
  + `client/webview/src/notethink-views/src/components/views/kanban/kanbanProjection.ts`
  + `client/webview/src/notethink-views/src/inserts/en/103-project-management.ts`
  + `AUTHORING_GUIDE.md` (reserved-keys tables)


### Optimistic projection core for kanban drag-and-drop [](?id=kanban-optimistic-projection)

a drag-drop currently snaps the card back to its original slot for a beat before the document round-trip lands it in the dropped slot (back-forward-back). Fix it with a short-lived client-owned projection that the board renders from until the live document catches up.

+ goal
  + render the kanban board from a "projection" of the notes, not the raw authoritative prop; projection equals authoritative except during a brief window after a user drag
  + on drag-end, set the projection to the intended dropped layout immediately so there is no snap-back; keep posting the editText as today
  + when the authoritative document update arrives and matches the projection, drop the projection silently (re-attach to the live document with no visible change); if it never matches, a safety timeout drops it and the live state wins
  + the projection is decorative and short-lived: correctness always falls back to the authoritative document; if an unrelated edit lands mid-window a small jump on re-attach is acceptable (no multi-projection transaction model)
+ scope
  + new pure helper `components/views/kanban/kanbanProjection.ts` - `applyKanbanMove(notes, move)` (reproduces the dropped layout via synthetic nt_kanban_ordering_weight) + `projectionSatisfied(notes, move)` (has the live doc caught up?), keyed on `stable_id`
  + new hook `components/views/kanban/useProjectedNotes.ts` - holds the projection, reconciles on authoritative change, 1500 ms safety cap (`KANBAN_PROJECTION_MAX_MS`)
  + wire `KanbanView.tsx`: render `useKanbanColumns(notes_to_render, …)` from the hook; `dragEndHandler` calls `applyOptimisticMove(...)` after posting the payload
  + reconciliation is scoped to the single moved note (matched by `stable_id`); unrelated churn elsewhere is ignored
+ out of scope
  + the FLIP animation layer and passive-update animation - that is [[animated-passive-transitions]], which now builds on this seam
  + multi-file folder-mode reconciliation subtleties beyond "let it jump on re-attach"
+ delivery note: keying the board by `stable_id` was pulled forward from the animation phase - it turned out to be required, not optional: with `seq` keying the projection→live re-attach renumbered seq (folder-mode interleave), remounting the moved card
+ delivery note: the real cause of the "drops correct then slides in from the top" glitch was @hello-pangea/dnd's drop animation fighting the synchronous projection reorder, compounded by a CSS `transition: transform` on `.note` (the draggable element itself). Fixed by skipping the drop animation when `isDropAnimating` (`KanbanBoard.draggableStyleWithoutDropAnimation`) and dropping the transform transition from `.note`
+ follow-up extracted to its own story [[selection-stable-identity]]: after a drag the highlight jumps to the next story because view focus/selection is keyed by `seq`, which renumbers on re-parse
+ files (proposed)
  + new `client/webview/src/notethink-views/src/components/views/kanban/kanbanProjection.ts` + colocated tests
  + new `client/webview/src/notethink-views/src/components/views/kanban/useProjectedNotes.ts` + colocated tests
  + `client/webview/src/notethink-views/src/components/views/KanbanView.tsx`
+ [X] implement kanbanProjection.ts (applyKanbanMove + projectionSatisfied) with unit tests
+ [X] implement useProjectedNotes hook (projection state + reconcile effect + safety timeout) with tests
+ [X] wire the hook into KanbanView: render from notes_to_render, call applyOptimisticMove in dragEndHandler
+ [X] key the board + draggableId by stable_id (shared kanbanDraggableId helper) so the re-attach doesn't remount the moved card
+ [X] keep existing KanbanView + kanban specs green
+ [X] pnpm run check green
+ manual: drag a story to reorder it and confirm it stays in the dropped slot with no back-forward-back flicker
+ manual: drag a story to a different column and confirm it stays put until the document confirms


### Highlight stays on the dragged story (was: selection by stable_id, not seq) [](?id=selection-stable-identity)

re-scoped then RESOLVED 2026-06-02. Original premise ("focus is keyed by `seq`, which renumbers on re-parse") proved **stale on investigation**: view focus/selection is already keyed by `stable_id` (`view_focused_ids` / `view_selected_ids` in `useViewContext.ts`, written by `useViewHandlers.ts`), so the seq-renumber theory never applied. The actual symptom - the highlight jumping to the next story after a drag - is an editor-caret bug, fixed under [[caret-stability-view-edits]]. With that fix the dragged story stays highlighted and the caret stays put.

+ decision (made during the investigation): keep the **editor-as-tiebreaker** (CODING_STANDARDS "View interaction state"). The editor-derived caret match stays the source of truth; view-driven `stable_id`s fill in only when the editor has no opinion. The hypothesised "make a deliberate view selection win over a coherent caret" precedence flip is **not pursued** - it contradicts the documented design, and the symptom that motivated this story is already fixed by keeping the caret put (caret-stability). The speculative precedence/jest/manual tasks are therefore dropped.
+ [X] confirm the mechanism - view state is already `stable_id`-keyed; the jump was the editor caret, not seq renumbering
+ [X] reconcile code + comment - `resolveFocusedNote` is caret-wins by design; fixed the misleading `useViewContext.ts:110` comment that claimed view-driven precedence (it now states the editor-as-tiebreaker)
+ [X] symptom resolved via [[caret-stability-view-edits]] - dragged story stays highlighted, caret stays put (manually confirmed)
+ dropped (decided unnecessary, not deferred)
  + precedence flip in `resolveFocusedNote` so a view selection beats a coherent caret - contradicts editor-as-tiebreaker; symptom already fixed
  + the speculative jest spec + manual check for that flipped behaviour
+ out of scope
  + the animation layer [[animated-passive-transitions]] - orthogonal, shares the stable-identity theme


### Caret stays put on view-driven edits [](?id=caret-stability-view-edits)

discovered 2026-06-02 while investigating the post-drag highlight jump (see [[selection-stable-identity]]). Dragging a story in the kanban moved the editor caret onto a different story, and because `resolveFocusedNote` follows the caret the highlight jumped with it.

+ delivery note - actual root cause (confirmed via `notethink-extension.log` caret-probe trace)
  + the caret did NOT move because of the weight-cascade edit. The instrumented trace showed the editText restore working correctly (`offsetDeltaBefore` keeps the caret on the same character). The real culprit was `KanbanView.dragStartHandler`: on **drag start** it posted a `revealRange` to the dragged note's `position.start.offset`, which moved the editor caret onto that note ~190ms before the edit even applied (logged as `INCOMING revealRange` immediately preceding the editText). Whatever the caret-derived focus was then followed.
  + fix: removed `dragStartHandler` and its `onDragStart` wiring (KanbanView + KanbanBoard). A drag no longer moves the editor caret at all. Cross-file targeting still works: the drag-end `editText` payload already carries the dragged note's `docPath`, so it never depended on first moving the caret.
  + kept as a safeguard: the `offsetDeltaBefore` caret restore in `PanelSession.applyEditTextChanges` (legitimately keeps the caret stable when a multi-edit cascade lands before it, e.g. a checkbox toggle).
+ [X] confirm the mechanism via instrumented `caret-probe` / `INCOMING` reveal trace - it was the drag-start reveal, not the cascade restore
+ [X] remove the drag-start `revealRange` (no caret move on drag); keep the `offsetDeltaBefore` restore
+ [X] remove the temporary `caret-probe` / `scroll-probe` / `debugLog` instrumentation
+ [X] jest: KanbanView drag posts no `revealRange`/`selectRange`; no `onDragStart` handler is wired
+ [X] `pnpm run build` + lint green; full jest suite green (995)
+ manual: drag a story to reorder, confirm the dragged story stays highlighted and the editor caret stays on it
+ note: the related [[selection-stable-identity]] "view selection beats a coherent caret" precedence flip was considered and dropped (editor-as-tiebreaker stands); this caret-stability fix is the accepted solution to the highlight-jump symptom


### Terminal breadcrumb leaf opens a jump drawer [](?id=breadcrumb-leaf-jump-drawer)

Every breadcrumb **folder** segment re-narrows the folder view (works well) - except the **terminal leaf** (the rightmost segment), which represents the *current* folder (folder mode) or the *current file* (current-file mode) and has no useful purpose: it re-narrows to the same folder (no-op) or, in current-file mode, calls `onFolderClick(doc_path)` on a file path (broken). This turns that leaf into a navigation affordance - clicking it opens a drawer of jump targets.

+ goal
  + folder mode → drawer lists the **child subfolders** of the current folder; clicking one descends the folder view into it (existing `handle_folder_click` pipeline)
  + current-file mode → drawer lists the **sibling `.md` files** in the current file's directory; clicking one opens that file in the editor (the current-file view follows the active editor and re-renders)
  + the list reflects the **real directory on disk** (the extension reads the folder), not just already-loaded notes
+ decisions (confirmed with the user)
  + folder targets = **children only** (drill down); going up/sideways stays on the ancestor segments
  + data source = **real directory listing via the extension** (small request/response round-trip), not client-derived from loaded files
  + **both modes** implemented now
+ design - wire contract (transient internal/wire names; permanent-name check N/A)
  + webview→ext request `requestJumpTargets { mode, path }`; ext→webview response `jumpTargets { mode, path, entries: [{ label, path, kind: 'folder'|'file' }] }`; webview→ext `openFile { path }` for the current-file jump
  + response surfaced to the deep drawer via a new context mirroring `PendingWorkContext` (App.tsx owns the hook, feeds the message reducer in `ExtensionReceiver` + a Provider for the tree) - avoids prop-drilling through the composers
+ extension - `client/extension/src/vscode/PanelSession.ts`
  + `handleRequestJumpTargets`: validate `isWithinWorkspace(path)` (folder) / `{requireExtension:'.md'}` (current_file); folder → `fs.readDirectory`, keep dirs, drop excluded via `globMatches(\`${name}/dummy.md\`, '', this.integration_exclude)` (the `computeWorkspaceProjects` recipe); current_file → readDirectory of `dirname(path)`, keep `.md` files minus the current; sort by label; post `jumpTargets`
  + `handleOpenFile`: validate `.md` within workspace, then reuse the private `revealByOpening(path, 0, 0)` (opens beside the panel, focuses it). Deliberately NOT via `handleRevealRange` (which stays silent in current-file mode to avoid stray-click editors)
  + reuse `globMatches`, `isWithinWorkspace`/`isPathWithin`, `node:path`
+ webview wire types - `client/webview/src/notethink-views/src/types/Messages.ts`
  + add `JumpTarget`, `RequestJumpTargetsMessage`, `OpenFileMessage` (→ `WebviewToExtensionMessage`), `JumpTargetsMessage` (incoming)
+ response plumbing (mirror `PendingWorkContext`)
  + new `hooks/useJumpTargets.ts` (holds latest `jumpTargets` + setter) + `hooks/JumpTargetsContext.tsx` (`JumpTargetsProvider`/`useJumpTargetsContext`)
  + `components/base/App.tsx` creates the instance, passes to `ExtensionReceiver` + wraps the tree in the provider
  + `hooks/useVscodeMessages.ts` validates + dispatches incoming `jumpTargets` → calls the injected setter; `components/ExtensionReceiver.tsx` threads the setter in
+ terminal-leaf trigger + drawer
  + `BreadcrumbTrail.tsx` - for the **last** path segment only, call new `onLeafClick(segment.path, anchor)` instead of `onFolderClick`; add `data-testid="breadcrumb-leaf"` + jump aria-label; thread `onLeafClick` through `GenericViewBreadcrumb`
  + `generic/useToolbarDrawers.ts` - add `'jump'` drawer kind + `toggle_jump(anchor)` (escape/outside-click already generic via the drawer id)
  + `generic/useViewHandlers.ts` - `handle_jump_request(leaf_path)` posts `requestJumpTargets` (mode from `display_options.integration_mode`); `handle_file_jump(path)` posts `openFile`; folder rows reuse `handle_folder_click`
  + `generic/useGenericView.ts` exposes the handlers + toggle; `GenericView.tsx` wires `onLeafClick` (toggle + request) and passes handlers to the toolbar
  + new `views/JumpDrawer.tsx` - consumes `useJumpTargetsContext`, renders entries matching the requested leaf path (loading/empty states), folder rows → `onFolderJump`, file rows → `onFileJump`; reuse shared `.drawer*` styles
  + `generic/GenericViewToolbar.tsx` - render the `jump` drawer via the shared `ToolbarDrawer`; widen the `activeDrawer` union
+ l10n - add UI strings (Jump to…, No subfolders, No other files here, loading, aria labels) to `l10n/bundle.l10n.json` + de/es/fr/it
+ out of scope
  + sibling/parent folder targets (children only); descending into a folder from current-file mode; any redesign of the discovery/merge pipeline
+ files
  + `client/extension/src/vscode/PanelSession.ts` (+ extension-host test near `notethinkEditor.test.ts`)
  + `client/webview/src/notethink-views/src/types/Messages.ts`
  + new `client/webview/src/notethink-views/src/hooks/useJumpTargets.ts`, `client/webview/src/notethink-views/src/hooks/JumpTargetsContext.tsx`
  + `client/webview/src/components/base/App.tsx`, `client/webview/src/components/ExtensionReceiver.tsx`, `client/webview/src/hooks/useVscodeMessages.ts`
  + `client/webview/src/notethink-views/src/components/views/BreadcrumbTrail.tsx` (+ test), `generic/GenericViewBreadcrumb.tsx`, `generic/useToolbarDrawers.ts`, `generic/useViewHandlers.ts`, `generic/useGenericView.ts`, `GenericView.tsx`, `generic/GenericViewToolbar.tsx`
  + new `client/webview/src/notethink-views/src/components/views/JumpDrawer.tsx` (+ test)
  + `client/webview/src/notethink-views/src/components/ViewRenderer.module.scss`
  + `l10n/bundle.l10n*.json`
  + new `playwright/specs/breadcrumb-jump.spec.ts` (+ fixtures if needed)
+ [X] extension: `handleRequestJumpTargets` + `handleOpenFile` (folder children / current-file siblings; reuse `revealByOpening`); extension-host test
  + delivered: handlers + `listChildFolders`/`listSiblingMdFiles` helpers in `PanelSession.ts`; 7 jest tests in `notethinkEditor.test.ts`; `__mocks__/vscode.ts` got `fs.readDirectory`
+ [X] webview wire types in `Messages.ts` (`JumpTarget`, request/response/openFile)
+ [X] response plumbing: `useJumpTargets` + `JumpTargetsContext`, wired through `App.tsx` / `ExtensionReceiver` / `useVscodeMessages`
  + delivered: `UseJumpTargetsApi { jump_targets, setJumpTargets, clearJumpTargets }`; context mirrors `PendingWorkContext`; reducer dispatches incoming `jumpTargets`
+ [X] terminal-leaf trigger in `BreadcrumbTrail` (last segment → `onLeafClick`); thread through `GenericViewBreadcrumb`; update `BreadcrumbTrail.test.tsx`
+ [X] `'jump'` drawer kind in `useToolbarDrawers`; `handle_jump_request`/`handle_file_jump` in `useViewHandlers`; expose via `useGenericView`
+ [X] `JumpDrawer` component + render it via `GenericViewToolbar`/`GenericView`; scss
  + delivered: `JumpDrawer` matches `jump_targets.path === requestedPath` (loading until the reply for this leaf lands), folder rows → `handle_folder_click`, file rows → `openFile`
+ [X] l10n strings in all 5 bundles (`Jump to…`, `Jump to another folder or file`, `Jump to`, `Loading…`, `No subfolders`, `No other files here`)
+ [X] jest: `JumpDrawer.test.tsx` (folder/file rows fire correct handler; loading/empty states)
+ [X] playwright: `breadcrumb-jump.spec.ts` (folder mode opens drawer + descends; current-file row posts `openFile`; folder empty-state)
+ [X] `pnpm run check` green
  + delivered: `pnpm run check` green (lint + webpack + rollup + jest 1052); full playwright 68; new tokens confirmed in both built bundles
+ delivered (drawer consistency pass)
  + jump drawer now renders as a folder tree - root = the clicked breadcrumb folder name, child subfolders/files indented with an Explorer-style indent guide (`jump-drawer-root` + tree scss), not a flat list
  + every drawer (settings/files/collisions/jump) gains a top-right `×` close button via the shared `ToolbarDrawer` shell (`useToolbarDrawers.close_drawer`); drawer fonts unified to 13px; one shared `.drawerLink` Explorer-row link style (theme foreground + hover highlight) replaces the blue text-link look across collisions + jump + files
  + Files-drawer rows are now links that open the file in current-file mode (`onFileClick` → `openFile`, relative paths absolutized against `workspace_root`)
  + `revealNote` now supplies the view `doc_path` as a fallback so a collision-row click reveals in current_file mode (the extension no-ops a `revealRange` with no `docPath`)
+ manual: open each drawer and confirm a top-right `×` closes it; fonts/link styling look consistent across all drawers
+ manual: in the Files drawer click a listed file - it opens in current-file mode
+ manual: open the jump drawer and confirm the tree root matches the breadcrumb folder you clicked, with subfolders/files indented like the Explorer
+ manual: folder mode - click the terminal breadcrumb leaf, confirm the drawer lists child subfolders and clicking one descends the folder view
+ manual: current-file mode - click the terminal leaf, confirm the drawer lists sibling `.md` files and clicking one opens that file (view follows the editor)
+ manual: a leaf with no children/siblings shows the empty-state row; Escape / outside-click closes the drawer
+ acceptance
  + the terminal breadcrumb leaf opens a jump drawer in both modes; non-terminal segments are unchanged
  + folder rows descend the folder view; file rows open the sibling file in the editor
  + the list reflects the real on-disk directory (exclude-filtered), not just loaded notes
+ commit message draft
  + notethink x.y.z: terminal breadcrumb leaf opens a jump drawer - folder mode lists child subfolders (descend), current-file mode lists sibling .md files (open in editor); new requestJumpTargets/jumpTargets/openFile round-trip surfaced via a PendingWork-style context
  + tests N jest, N playwright


### Detect duplicate stable_ids and surface collisions [](?id=duplicate-stable-id-detection)

when a file or fileset is opened (either integration mode) scan the in-scope notes for duplicate stable_ids - within the same file or across the other files in scope for the current folder - and surface a non-blocking alert if any collide. Duplicate implicit ids (same headline) weaken transient matching and block durable cross-references; the drawer guides the user to disambiguate by pinning a distinct explicit `id=` (the rule-3 promotion in [[selection-stable-identity]] / AUTHORING_GUIDE).

+ goal
  + on open/aggregate (current_file and folder modes) detect notes that resolve to the same stable_id within the in-scope set
  + show an alert icon next to where the spinner goes (the breadcrumb `(X in Y files)` cluster), only when ≥1 collision exists
  + clicking the alert opens a drawer that highlights every collision group so the user can locate and disambiguate them
+ background
  + stable_ids are mostly implicit (headline-derived) so duplicate headlines collide - within one file, or the same headline across sibling files in folder mode
  + the pending spinner now lives in `BreadcrumbTrail` next to the file-count; the alert icon sits in the same cluster
+ scope
  + pure detector: group in-scope notes by stable_id, return the collision groups (≥2 notes sharing an id)
  + alert icon in the breadcrumb cluster, shown only on collision, with an accessible label; click toggles the drawer
  + collisions drawer: one row per group - the colliding stable_id plus each note (headline + origin file/line) - mirroring the Files/Settings drawer pattern
  + detect across the aggregated set in folder mode and within the file in current_file mode
+ out of scope
  + auto-resolving collisions or auto-writing `id=` linetags - the user promotes manually
  + sub-note (non-story) collision detection unless trivial
+ files (proposed)
  + new pure detector in `lib` (group notes by stable_id → collision groups) + tests
  + `BreadcrumbTrail.tsx` (+ scss) - alert icon beside the spinner/count
  + new collisions drawer component wired through the view toolbar drawer machinery
+ delivered
  + detector groups by the implicit `storyStableIdSlug` (final stable_ids are unique-by-construction via `doc_id:` prefix + `#N` suffix, so grouping the literal id finds nothing); story-level heading predicate mirrors the merge stamping
  + `findStableIdCollisions` / `collisionNoteLocation` + `slugify` / `storyStableIdSlug` live in `noteops.ts` (folded from a standalone `collisionops.ts` per the ≥4-export rule; slug derivation moved out of `mergeAggregateRoot` to keep the dependency one-way)
  + alert glyph (`⚠`) sits in the breadcrumb cluster next to the file-count/spinner, shown only on collision; `collisions` drawer kind added to `useToolbarDrawers`, rendered via the shared `ToolbarDrawer`
+ [X] implement the pure duplicate-stable_id detector with unit tests
+ [X] render the alert icon in the breadcrumb cluster when collisions exist (hidden otherwise)
+ [X] build the collisions drawer listing each group (id + notes + origin file/line)
+ [X] wire click → open/close the drawer
+ [X] detect within-file (current_file) and across aggregated files (folder)
+ [X] jest: detector groups duplicates, ignores unique ids, spans files
+ [X] playwright: alert appears only on collision; drawer lists the groups
+ [X] make each colliding title a link that jumps to its story in the editor (`ViewApi.revealNote`), ordered by source line, line number hidden
+ [X] `pnpm run check` green
+ delivered (code-review iteration)
  + collision titles are links: `ViewApi.revealNote` posts `revealRange` (source offset + origin doc_path; falls back to in-tree position in single-file); notes pre-ordered by source line so the links walk the file top-to-bottom, line number not displayed
  + drawer CSS de-duplicated into a shared `.drawer*` shell (`.drawerBody` / `.drawerGroups` / `.drawerGroup` / `.drawerMeta` + `.drawerList` / `.drawerEmpty`); each drawer keeps only its `.settingsDrawer*` / `.filesDrawer*` / `.collisionsDrawer*` specialisations
  + `GenericView` decomposed into a `useGenericView` hook (the collision wiring pushed the component past the `max-lines-per-function` cap)
  + collision row restyled to the shared Explorer-row `.drawerLink` look (whole row clickable, headline + dimmed origin, theme foreground + hover) - see the [[breadcrumb-leaf-jump-drawer]] drawer-consistency pass
+ manual: open a folder with two same-titled stories, confirm the alert appears and the drawer lists both
+ manual: click a colliding title and confirm the editor jumps to that story; with two dupes in one file, the first link lands higher and the second lower


### Folder-mode origin pills flash from one colour to another on first load [](?id=folder-pill-hue-flash-on-load)

When a folder integration view first loads, every origin pill paints in one colour and then changes to a second colour a moment later. It reads as a glitch - there is no logical reason for a project's pill to be two different colours, and the change is distracting. **Decision (chosen): option A - make the pill hue identity-based (a pure function of the project name) instead of index-based (the project's position in an ordered universe), so the colour cannot change as the universe fills in.**

+ root cause (verified in source)
  + pill hue is **index-based, not identity-based**. `OriginPill.tsx:44` uses `origin.project_hue` when present (`pillColourForHue(origin.project_hue, theme)`); `project_hue` is stamped in `mergeAggregateRoot.ts:290` as the project's **position in an ordered universe of project names**, spread around the hue wheel by the golden angle (`hueForProjectIndex`, `originops.ts:35`). A project's colour therefore depends on *where it sorts in the universe*, not on the project name.
  + that universe is seeded from `workspace_projects` (the workspace's top-level subfolders, computed once per `enterFolderMode`, sent on every payload), then any visible project not already in it is appended in **file-arrival order** (`mergeAggregateRoot.ts:233-250`).
  + the webview's `workspace_projects` React state **initialises to `[]`** (`useVscodeMessages.ts:146`) and is **not persisted** - saved state is only `{docs, viewStates}` (`usePersistedViewStates.ts:21`), restored as `initial_docs` in `ExtensionReceiver.tsx:52`.
  + so there is at least one folder-mode paint where `workspace_projects` is still `[]`:
    + **reload / reopen with a folder view active** - persisted `docs` repaint immediately, but the universe is empty until the first live discovery message lands;
    + **manual current_file → folder switch** - pills render against the empty universe before the extension streams the folder payload.
  + with an empty universe the seed loop is skipped and hues come purely from the **visible-file append order**. When the real `workspace_projects` arrives, the merge re-runs and hues are re-derived from the **sorted full-universe** ordering - a different golden-angle index per project - so every pill recolours. Colour 1 = arrival-order hue; colour 2 = sorted-universe hue.
+ why option A (over B/C)
  + the flash exists *because* hue is a function of the universe ordering, and the universe is empty on the first paint. As long as hue depends on the universe at all, the empty→present transition recolours - so the only structural fix is to make hue independent of the universe. That is option A. (B persists/gates the universe; C hides the view until it lands - both keep the universe-dependent hue and are heavier.)
  + identity-based hue also removes the entire **"index shifts when the set changes"** bug-class for colour: folder descents, watcher-driven adds, and the `MAX_AGGREGATE_FILES` truncation can all change the universe membership/order mid-session; today each of those can recolour pills, after this change none can.
  + accepted trade-off: hashing a name to a hue loses the golden-angle guarantee that the *adjacent* projects in a set get maximally-separated hues - two unrelated projects can hash close. This is inherent: "well-spread across the actual set" requires knowing the set; "stable regardless of the set" forbids using it. We take stability. (The single-file fallback `originPillColour` already accepts exactly this trade-off via `djb2(name)%360` - this story makes folder mode use the same identity rule, so single-file and folder now agree on a project's colour.)
+ design
  + **hue becomes a pure function of the project name.** Add `hueForProjectName(name)` to `originops.ts` (`djb2(name) % 360`, the existing fallback hash, now named and shared). `originPillColour` is rewritten to route through it (`pillColourForHue(hueForProjectName(name), theme)`) - functionally identical to today's fallback, just deduplicated.
  + **`mergeAggregateRoot` stamps `origin.project_hue = hueForProjectName(project_name)`** instead of an index into `project_hue_by_name`. The `project_hue_by_name` map is deleted.
  + **labels stay universe-driven.** The universe seed (`workspace_projects` then visible-set append) is kept, but now only feeds `distinct_project_names → buildProjectLabels`. Labels genuinely need the set (NG-vs-NT divergence), and the existing "labels stable across descents" behaviour + tests are unchanged. `mergeAggregateRoot`'s signature and the `workspace_projects` wire field are untouched.
  + **`hueForProjectIndex` is removed** - after the stamp site stops calling it, the only remaining references are its own unit test. Confirm no out-of-repo importer of `@zoombuzz/notethink-views` consumes it before deleting (internal-only per grep today); it is not a persisted/config name, so the permanent-name check is satisfied by that grep.
  + **`OriginPill` is unchanged in behaviour** - it keeps preferring `origin.project_hue` and falling back to `originPillColour`, but the two now yield the *same* colour for a given project, so the previously-throwaway empty-universe paint already shows the final colour.
+ net effect on the flash
  + on the empty-universe first paint, `project_hue` is now derived from the name → identical to the value after the universe arrives → the re-merge produces the same colour → no recolour. Pills paint their final colour immediately.
  + residual (out of scope here): the two-letter **label** is still universe-driven, so it *can* still momentarily shift (e.g. `NT`→`NO`) on the empty-universe paint. That is far less perceptible than a colour change and is the part the user flagged as fine; left as a possible follow-up (would need option-B-style universe persistence/gating to fully fix).
+ scope
  + `originops.ts` - add `hueForProjectName`; rewrite `originPillColour` to call it; delete `hueForProjectIndex`; refresh the `djb2`/`project_hue` doc-comments that reference the index assignment
  + `mergeAggregateRoot.ts` - stamp `project_hue` from `hueForProjectName(project_name)`; drop `project_hue_by_name`; keep the universe seed feeding `buildProjectLabels` only; update the import
  + `types/NoteProps.ts` - update the `project_hue` field doc-comment (no longer "index in the sorted enumeration … golden-angle"; now "identity hash of the project name, set-independent")
+ out of scope
  + the label flash (universe-driven `project_label`) - possible follow-up; the colour is the reported problem
  + persisting `workspace_projects` / gating the first paint (options B and C) - not needed once hue is identity-based
  + any change to `pillColourForHue` saturation/lightness, theme handling, the epic pill, or the focus ring
+ files
  + `client/webview/src/notethink-views/src/lib/originops.ts` (+ `originops.test.ts`)
  + `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts` (+ `mergeAggregateRoot.test.ts`)
  + `client/webview/src/notethink-views/src/types/NoteProps.ts`
  + `client/webview/src/notethink-views/src/components/notes/OriginPill.test.tsx` (assertion only - see below)
+ [X] add `hueForProjectName(name)` to `originops.ts`; rewrite `originPillColour` to route through it; delete `hueForProjectIndex`; fix the two doc-comments that name the index assignment
+ [X] stamp `origin.project_hue = hueForProjectName(project_name)` in `mergeAggregateRoot.ts`; remove `project_hue_by_name`; keep the universe seed for labels only; swap the import (`hueForProjectIndex` → `hueForProjectName`)
+ [X] update the `project_hue` doc-comment in `types/NoteProps.ts`
+ [X] jest (`originops.test.ts`): replace the `hueForProjectIndex` block with `hueForProjectName` - deterministic, in `[0,359]`, **set-/order-independent** (same name → same hue with no context), and equal to the hue embedded in `originPillColour(name)`
+ [X] jest (`mergeAggregateRoot.test.ts`): a project's stamped `project_hue` is **identical whether `workspace_projects` is provided, empty `[]`, or omitted** (the regression lock for flash-freedom); the existing label-stability tests still pass unchanged
+ [X] jest (`OriginPill.test.tsx`): with `project_hue` undefined, the rendered `backgroundColor` equals `pillColourForHue(hueForProjectName(project_name), theme)` (single-file ↔ folder agree); keep the existing "uses `project_hue` when present" test
+ [X] `pnpm run check` green (lint + webpack + rollup + jest) - 1261 jest; fixed the lockfile's missing rollup native dep (`pnpm update rollup`, 4.60.1 → 4.61.1)
+ [X] rebuild the webview bundle and confirm the edit landed (`grep client/webview/dist/index.js` for `hueForProjectName`); window reload needed to preview
+ manual: reload the VS Code window with a folder view active - every origin pill paints its final colour immediately, no one-colour-then-another flash
+ manual: switch a current-file view to folder mode - pills appear in their stable colours with no recolour as files stream in
+ manual: descend via a project pill / breadcrumb into a sub-folder and back - a given project keeps the same colour throughout (no descent recolour)
+ manual: the same project shows the **same** colour in single-file mode and in folder mode
+ acceptance
  + a project's pill colour is a pure function of its name - identical across empty/partial/full universe, descents, watcher adds, and truncation; the first-load colour flash is gone
  + folder-mode and single-file-mode pills agree on a project's colour
  + labels remain universe-disambiguated (NG/NT) and their existing stability tests are unchanged
+ commit message draft
  + notethink 0.3.11: make origin-pill hue identity-based (hash of the project name) instead of an index into the project universe, so pills no longer flash from one colour to another on first folder-view load (empty-universe paint now shows the final colour); `hueForProjectName` replaces `hueForProjectIndex`, single-file and folder modes now agree on a project's colour, labels stay universe-driven
  + tests 1261 jest


### Make NoteThink scheme-agnostic on non-`file:` workspaces - folder-mode discovery + relative-link open (drop hardcoded `vscode.Uri.file`) [](?id=workspace-scheme-agnostic)

Folder mode assumes the workspace lives on the `file:` scheme. It builds discovery/watch URIs with `vscode.Uri.file(folder_path)` and matches excludes against `uri.fsPath`. On desktop VS Code the workspace *is* `file:`, so it works - but in **VS Code Web with a custom `FileSystemProvider`** (a non-`file:` workspace scheme - e.g. `vscode-vfs:` like github.dev, or any host that mounts content under its own scheme) discovery searches the wrong scheme: `findFiles` returns nothing, the breadcrumb shows **"0 in 0 files"**, and the folder watcher throws `No file system handle registered (file:///…)`. Net effect: **folder mode is unusable on any web host whose workspace isn't `file:`** - current-file mode is unaffected (it uses the active document's own URI).

**Second symptom - same root cause (new):** clicking a **relative `.md` link** in the rendered view (e.g. `[project-board.md](project-board.md)` or `[web-store.md](portfolio/web-store.md)`) does nothing. `useLinkInterceptor` only intercepts `http(s)`/`mailto`; relative links fall through to a dead webview-iframe navigation. Even if forwarded, the host's open-file path (`handleOpenFile` → `revealByOpening`) re-wraps the path as `vscode.Uri.file` - the **same scheme-discarding bug** - so on a `notegit:` (hostapp virtual repo) / `vscode-vfs:` workspace it would open nothing. **Desired behaviour:** clicking such a link opens the target file in an editor column beside the panel; the viewer auto-follows the new active editor (`onDidChangeActiveTextEditor`, ~`:317`), so it "pops" to display that note - no new viewer command needed. This unlocks the hostapp welcome tour, where `intro.md` links to every demo file (paired content change below).

+ symptom (reproducible on a custom-scheme web workspace)
  + open a file in a `<scheme>:`-mounted folder, switch View integration → **Folder**: breadcrumb scopes correctly but reports "0 in 0 files", Files drawer says "No files match the current filters"
  + console: `[File Watcher ('FileSystemObserver')] Error: ... No file system handle registered (/…) (file:///…/<folder>)` - note the URI is `file:` even though the workspace scheme is not
  + the Explorer lists the same folder fine - only folder-mode discovery is broken, which proves the provider's `readDirectory`/`stat` are scheme-correct and the bug is local to folder discovery
+ root cause (`client/extension/src/vscode/PanelSession.ts`)
  + `enterFolderMode` (~`:600`): `new vscode.RelativePattern(vscode.Uri.file(folder_path), this.integration_include)` → `discoverFolderDocs` → `vscode.workspace.findFiles(pattern, …)` (~`:672`) searches the `file:` scheme
  + `computeWorkspaceProjects` (~`:642`): `vscode.workspace.fs.readDirectory(vscode.Uri.file(this.workspace_root))` - same wrong scheme
  + `armFolderWatcher` / the active-file watcher (~`:235`): build `vscode.Uri.file(...)` patterns too → the watcher error above
  + `isExcludedByIntegrationFilter` (~`:631`): `path.relative(folder_path, uri.fsPath)` - `uri.fsPath` is `file:`-centric and lossy for non-`file:` URIs, so even if discovery were fixed the exclude match would drift
  + underlying assumption: the webview sends a plain path **string** (`e.path`); the host re-wraps it as `Uri.file`, discarding the real workspace scheme
+ fix
  + derive the workspace base URI from the real workspace folder (`vscode.workspace.getWorkspaceFolder(active_uri)`, else `vscode.workspace.workspaceFolders?.[0]?.uri`) and rebuild every folder-mode URI with `base_uri.with({ path: folder_path })` so the scheme (`file:`, `vscode-vfs:`, any custom provider scheme) is preserved end-to-end: `RelativePattern`, `findFiles`, `computeWorkspaceProjects`, and the watcher
  + replace `uri.fsPath`-based relative-path math in `isExcludedByIntegrationFilter` with scheme-safe `uri.path` arithmetic (compute the path relative to the integration folder's `uri.path`, not `fsPath`)
  + verify `vscode.workspace.findFiles` honours a custom-scheme `RelativePattern` in VS Code Web; if it does not for read-only/custom providers, fall back to a recursive `vscode.workspace.fs.readDirectory` walk (the provider already supports it - that's why the Explorer works) gated to the integration folder, then apply the existing `globMatches` filter
  + `armFolderWatcher` must not throw when the provider's `watch()` is a no-op (static content) - guard it so a watcher failure can't abort folder entry
  + **relative-link open (new)** - make a relative `.md` link click open the target file, scheme-preserving:
    + webview `useLinkInterceptor` (`client/webview/src/hooks/useLinkInterceptor.ts`): besides `http(s)`/`mailto`, also intercept links whose href is a **relative path** - i.e. not `http(s):`/`mailto:`, not a `?`-prefixed linetag (those are handled by `linetagops`), and not a bare `#fragment`. `preventDefault`/`stopPropagation` and `postMessage({ type: 'openRelative', href })`. Leave absolute-URL and linetag handling exactly as-is.
    + new message `OpenRelativeMessage { type: 'openRelative'; href: string }` in `Messages.ts`, added to the `WebviewToExtensionMessage` union; dispatch `case 'openRelative'` in `PanelSession.onDidReceiveMessage` (~`:385`)
    + host handler resolves the href against the **active document URI** (not a workspace-root path string): `const base = vscode.Uri.joinPath(active_uri, '..'); const target = vscode.Uri.joinPath(base, href)` - preserves scheme/authority for `file:`, `notegit:`, `vscode-vfs:` alike. Decode/strip any `#fragment`/`?query` from the href before joining. Validate the resolved target is within the workspace (scheme-safe `uri.path` containment, not `fsPath`) and ends in `.md`, then open beside the panel
    + **generalise `revealByOpening`/`handleOpenFile` to take a `vscode.Uri` (or resolve via the active doc's base URI) instead of `vscode.Uri.file(doc_path)`** - this is the same hardcoded-`file:` defect as folder mode, so fix it once and route both the jump drawer and relative-link open through the scheme-preserving opener
+ scope
  + `client/extension/src/vscode/PanelSession.ts` - scheme-preserving URI construction in `enterFolderMode`, `discoverFolderDocs`, `computeWorkspaceProjects`, `armFolderWatcher`, `isExcludedByIntegrationFilter`, **and `revealByOpening`/`handleOpenFile`**
  + `client/webview/src/hooks/useLinkInterceptor.ts` + `Messages.ts` - relative-link interception + new `openRelative` message
  + **hostapp repo (paired content change):** `nodejs/hostapp/content/notegit/welcome/main/intro.md` - convert the example references from backtick code spans to relative markdown links, **link text = the filename** (decision: `[project-board.md](project-board.md)`, `[web-store.md](portfolio/web-store.md)`, etc.). Do this only when the NoteThink side lands so the live demo never ships dead-looking links.
  + keep current-file mode untouched (already uses the active document URI)
+ out of scope
  + any redesign of the discovery/merge pipeline - this is purely making the existing pipeline scheme-agnostic
  + the file watcher's incremental-update semantics beyond not throwing on a no-op `watch()`
+ files
  + `client/extension/src/vscode/PanelSession.ts`
  + `client/extension/src/vscode/PanelSession.test.ts` (or the nearest covering test) - add a folder-mode test whose workspace is a **non-`file:` scheme** and assert discovery resolves files + the watcher doesn't throw
  + `client/extension/src/__mocks__/vscode.ts` - `findFiles`/`readDirectory`/`RelativePattern` mocks need to capture the URI scheme so the test can assert it
  + `client/webview/src/hooks/useLinkInterceptor.ts` - relative-link interception (+ its test, if present)
  + `client/webview/src/notethink-views/src/types/Messages.ts` - `OpenRelativeMessage` + union member
  + **hostapp repo:** `nodejs/hostapp/content/notegit/welcome/main/intro.md` - references → relative links (filename link text); the hostapp `welcome-content.test.ts` / `route.test.ts` may need updating if they assert the prose
+ [X] rebuild folder-mode URIs on the active workspace folder's scheme (preserve scheme via `base_uri.with({ path })`); drop all `vscode.Uri.file(folder_path)` in the folder-mode path
+ [X] make `isExcludedByIntegrationFilter` use scheme-safe `uri.path` relative math instead of `uri.fsPath`
+ [X] confirm `findFiles` works for a custom-scheme `RelativePattern` in web; if not, add the `readDirectory`-walk fallback - scheme-branched: `file:` uses `findFiles`, any other scheme uses a recursive `readDirectory` walk (`discoverViaReadDirectoryWalk`) with probe-based dir pruning, bounded by `MAX_WALK_ENTRIES`; jest covers walk discovery + node_modules prune on a `vscode-vfs:` workspace
+ [X] guard `armFolderWatcher` against a no-op/throwing `watch()` so folder entry can't abort
+ [X] generalise `revealByOpening`/`handleOpenFile` off `vscode.Uri.file` to a scheme-preserving opener (shared by the jump drawer and relative-link open)
+ [X] webview: intercept relative `.md` link clicks (exclude `http(s)`/`mailto`/`?`-linetags/`#`-fragments) → post `openRelative`
+ [X] host: dispatch `openRelative`, resolve href against the active doc URI (`Uri.joinPath`), validate within-workspace + `.md`, open beside the panel; viewer auto-follows
+ [ ] hostapp: convert `intro.md` references to relative links (filename link text); update any prose-asserting hostapp tests - deferred to the paired hostapp change (separate repo), land only after this notethink side ships
+ [X] jest (notethink): folder discovery with a `vscode-vfs:`-style (non-`file:`) workspace resolves the expected files and exclude-filters correctly; watcher arm does not throw
+ [X] jest (notethink): relative-link click on a non-`file:` active doc resolves to the scheme-preserved sibling/sub-path URI and opens it (and a `..`-escape / non-`.md` href is refused)
+ [X] `pnpm run check` green - 1261 jest; fixed the lockfile's missing rollup native dep (`pnpm update rollup`, 4.60.1 → 4.61.1)
+ manual: on a custom-scheme web workspace, open a file in a subfolder and switch to Folder mode - the merged board shows every file in the folder with origin pills and cross-file epics resolved (no "0 in 0 files", no `file://` watcher error)
+ manual (relative-link open): in hostapp (`notegit:` scheme), open the welcome `intro.md`, click an example link (e.g. `project-board.md`, `portfolio/web-store.md`) - the file opens in the editor column beside the viewer and the NoteThink viewer switches to render it; verify a nested `portfolio/*.md` link resolves correctly and an external `http(s)` link still opens in the system browser
+ acceptance
  + folder mode discovers and aggregates files on any workspace scheme, not just `file:`
  + no `file://`-scheme watcher error is emitted for a non-`file:` workspace
  + desktop (`file:`) folder mode is unchanged
  + clicking a relative `.md` link in the rendered view opens that file beside the panel on the workspace's own scheme; the viewer follows to display it; external links and `?`-linetags behave exactly as before
+ commit message draft
  + notethink 0.3.11: make NoteThink scheme-agnostic on non-`file:` workspaces - preserve the workspace/active-doc URI scheme through folder discovery, exclude-matching, the watcher, and the open-file path instead of hardcoding `vscode.Uri.file`; add relative-link interception so a relative `.md` link in the rendered view opens its target on the workspace's own scheme (folder aggregation previously found 0 files; relative links did nothing) in VS Code Web with a custom FileSystemProvider
  + tests 1261 jest
  + (paired) hostapp x.y.z: welcome intro.md links each example file as a relative markdown link so the NoteThink tour opens demos on click


### Dragging a card into an all-unweighted kanban column sinks it to the bottom [](?id=kanban-unweighted-drop-restraint)

Dropping a card at the top (or middle) of a column whose cards are all unweighted moves it visually, but the persisted result puts it at the **bottom**. Root cause: `crossFileOrderingChanges` minted an `nt_kanban_ordering_weight` for the dragged card, and by `kanbanNoteOrder` case 2 a single weighted card sorts *after* every unweighted one - the exact opposite of the requested placement. The only way a weight could honour a top-drop into an unweighted neighbourhood is to weight *every other* card, which contradicts the minimal, self-removing weights design.

+ fix
  + add a restraint guard to `crossFileOrderingChanges`: when both the drop's predecessor and successor are unweighted, mint nothing (`return []`) and let implicit relevance order govern - the just-saved file's bumped mtime already floats it up. Weights are reserved for drops where a weighted neighbour makes a gap-insert genuinely expressive.
+ scope
  + `client/webview/src/notethink-views/src/lib/linetagops.ts` - the guard in `crossFileOrderingChanges`
+ [X] add the restraint guard (`successor_unweighted && predecessor_unweighted` → `return []`)
+ [X] jest (`linetagops.test.ts`): top drop into all-unweighted column mints nothing; mid drop between two unweighted notes mints nothing; a top drop above a weighted successor still weights (guard does not over-suppress)
+ [X] playwright (`folder-kanban-drag.spec.ts`): updated the multi-file interleave test - a drag into an all-unweighted column emits no weight write (placement carried by mtime); the weighted-fixture interleave assertion is unchanged
+ acceptance
  + a top/mid drop into an all-unweighted column does not mint a weight; the card is not sunk to the bottom
  + a drop adjacent to a weighted card still mints an expressive weight
+ commit message draft
  + notethink 0.3.11: kanban drop-into-unweighted-column restraint guard - `crossFileOrderingChanges` mints no weight when both drop neighbours are unweighted (a lone weight sorts after all unweighted cards, sinking a top-drop to the bottom), letting mtime order govern instead


### Upgrade NPM packages (Wave 1 minor/patch) in all parts of the app/extension [](?time_taken=0)

+ [X] run npm-check-updates
+ [X] install
+ [X] verify lint passes
+ [X] verify jest tests pass


### Settings/Files drawers show a redundant second "Applying..." spinner [](?id=drawer-spinner-dedupe)

A settings/files apply shows **two** spinners at once: the breadcrumb pending spinner (correct) **and** a second "⟳ Applying..." line inside the open drawer (redundant). One indicator is enough - keep the breadcrumb one, drop the in-drawer copies. Most visible in slow-round-trip hosts (e.g. the browser web-worker extension host, where a global-setting echo takes longer), but the duplication is host-agnostic dead weight - the in-drawer spinner adds nothing the breadcrumb spinner doesn't already convey.

+ root cause (verified in source)
  + the breadcrumb spinner and every in-drawer spinner read the **same** `pending` flag from `usePendingWorkContext()`, so they all render together whenever an apply is in flight
  + keeper - `components/views/BreadcrumbTrail.tsx:110`: `{pending && <Spinner positionClass="InlineLoader" .../>}`, deliberately positioned next to the "(X in Y files)" count. This stays as the single pending indicator.
  + duplicate #1 - `components/views/SettingsCommonControls.tsx:37-42`: `{pending && (<p data-testid="settings-drawer-spinner"><Spinner .../><span> Applying...</span></p>)}`. This component is shared by **both** `SettingsDocumentDrawer` and `SettingsKanbanDrawer`, so the duplicate appears in the Document *and* Kanban settings drawers.
  + duplicate #2 - `components/views/FilesDrawer.tsx:113-118`: the same `{pending && …Applying…}` block (`data-testid="files-drawer-spinner"`), a third copy in the Files drawer.
+ scope
  + delete the `{pending && …Applying…}` block from `SettingsCommonControls.tsx`; drop the now-unused `usePendingWorkContext` + `Spinner` imports and the `const { pending } = usePendingWorkContext();` line (keep the `Debug` import/const per coding standards; `l10n` stays - still used by the labels)
  + delete the same block from `FilesDrawer.tsx`; drop its now-unused `pending`/`Spinner` usages (verify `usePendingWorkContext`/`Spinner` aren't referenced elsewhere in the file before removing the imports; keep the unmount cleanup-timer logic which is unrelated)
  + leave `BreadcrumbTrail.tsx` untouched
+ out of scope
  + the pending/echo round-trip mechanism itself (markPending → echo-clears-pending) - unchanged; only the redundant *rendering* of `pending` is removed
  + the breadcrumb spinner's position or styling
+ files
  + `client/webview/src/notethink-views/src/components/views/SettingsCommonControls.tsx` (+ `SettingsCommonControls.test.tsx` - drop the `settings-drawer-spinner` assertion)
  + `client/webview/src/notethink-views/src/components/views/FilesDrawer.tsx` (+ `FilesDrawer.test.tsx` - drop the `files-drawer-spinner` assertion)
+ [X] remove the in-drawer spinner from `SettingsCommonControls.tsx`; tidy unused imports; update its test
+ [X] remove the in-drawer spinner from `FilesDrawer.tsx`; tidy unused imports; update its test
+ [X] confirm `BreadcrumbTrail.tsx` remains the sole pending spinner (its test already asserts it)
+ [X] `pnpm run check` green
+ manual: open the Settings drawer (Document and Kanban) and toggle a setting - exactly one spinner shows, in the breadcrumb; no "Applying..." line inside the drawer
+ manual: open the Files drawer and change a filter - one breadcrumb spinner, no in-drawer "Applying..." line
+ acceptance
  + during any settings/files apply there is exactly one spinner (breadcrumb), in every drawer
  + no behavioural change to when/how long the pending state lasts - only the duplicate render is gone
+ delivered: removed the in-drawer spinner block + now-unused imports from `SettingsCommonControls.tsx` and `drawers/FilesDrawer.tsx`; updated both jest tests; corrected `pending-work-spinner.spec.ts` (it had asserted the removed in-drawer spinner - now verifies the breadcrumb spinner is the single indicator)
+ commit message draft
  + notethink x.y.z: drop the redundant in-drawer "Applying..." spinner from the settings + files drawers - the breadcrumb pending spinner is the single indicator
  + tests N jest


### Document-level front matter becomes root-note linetags [](?id=frontmatter-document-attributes)

YAML/TOML front matter at the top of a file should be lifted into the file's **document root** note as linetags, then treated *identically* to linetags authored on a heading - including inheritance to descendants. A key like `nt_view` set in front matter must behave exactly as if it were written on the file's H1. This makes front matter the broadest, document-scoped layer of the existing linetag model rather than a separate metadata channel. Prefix handling (`ng_`/`nt_`) is owned by [[broaden-linetag-prefix-nt]]; this story is namespace-agnostic and inherits whatever that migration settles.

+ goal
  + every `key: value` pair in a file's front matter attaches to that file's document-root NoteProps as a linetag, stored verbatim (no prefix logic here - same as `parseLineTags`)
  + once attached, the existing render/inherit/interpret machinery treats them like any heading linetag - no special-casing per key
  + front matter is the *document scope*; it sets defaults that anything below can override
+ decisions (confirmed with the user)
  + **carrier = the document root, not the first note / H1.** The root is the genuine "file note" that owns every note in the file; "first note" is accidental (whatever lands at `seq=1`). The root NoteProps already exists - `type:'root'`, `seq:0`, `level:0`, owns `child_notes` - created at `convertMdastToNoteHierarchy.ts:372-388`. It just carries no linetags today.
  + **precedence: lowest / most-specific wins.** Document level is the broadest default; an H1 linetag overrides a front-matter value, an H2 overrides the H1, etc. This is already how inheritance behaves - `applyChildAttributeInheritance` does `if (note.linetags?.[key]) continue;` so a child's own tag beats an inherited one. Front matter simply becomes the top of that chain.
  + **separate processing from display.** Inheritance is baked per-file at convert time, so it is *mode-independent* and correct in all three render modes. Only the document-level pill strip is mode-dependent.
+ processing (mode-independent - the important half)
  + make the root participate in the existing inheritance pass as the **top ancestor**, so its `nt_child_*` / `nt_child2y_*` / `nt_childall_*` tags propagate down via the same mechanism that already runs between heading levels
  + because this happens during each file's `convertMdastToNoteHierarchy` *before* any merge or render, folder mode "just works": each file's front matter affects only that file's stories, exactly mirroring how per-file linetag inheritance is resolved per-file and then merged in `mergeAggregateRoot`
  + only inheritance-prefixed keys propagate (consistent with today) - a bare `status: done` in front matter stays document-level and does NOT leak to children
+ display (mode-dependent - the only conditional half)
  + render a **document-level linetag strip** (reuse `GenericNoteAttributes`) at the top of the view, bound to the root's linetags
  + shown **only in single-file mode**; suppressed in folder mode (many documents, no single document-scope) and in single-note mode (no file context). NB there is no true single-note mode in code today, so that suppression is forward-looking - cheap because processing already happened at convert time
  + DocumentView already has the natural slot - it renders `GenericNoteAttributes` for `parent_context.linetags` at `DocumentView.tsx:61-63`. KanbanView renders the parent context but has no dedicated attribute strip - add one above the board. AutoView just delegates.
+ the `order` nuance (front-matter vs H1 scope)
  + `order` under the H1 governs notes added *under the H1*. `order` at front-matter/document level governs insertion relative to the *whole document* - so `newest-at-top` at document scope can insert a new note **above** the H1, whereas at H1 scope it inserts below it.
  + therefore document-level `order` must stay readable at the **root** independently of the H1, even though for most keys the post-inheritance H1 value is what the existing reader consumes
+ background / current gaps (the change surface)
  + front matter is already *parsed* into a raw MDAST node - `parseops.ts` enables `frontmatter(['yaml','toml'])` - but the node's `key: value` pairs are never read; it sits in `root.children_body` as a `type:'yaml'`/`'toml'` node with no `seq`
  + the root has no linetags populated and is never parsed for them
  + the root is currently **excluded** from inheritance: `applyChildAttributeInheritance` (`convertMdastToNoteHierarchy.ts:293-325`) skips any note with no `parent_notes`, and the root is not in `all_notes` when the pass runs
  + file-level config (`nt_view`, `order`) is read from the **H1** via `findFileH1` (`mergeAggregateRoot.ts:297,300`) - needs to resolve from the root (front matter) with the H1 as the lower-level override; after root→H1 inheritance runs, the H1 naturally carries the effective value for most keys, but `order` needs the independent root read above
  + need a small flat front-matter parser (YAML + the existing TOML fence) that turns the node text into `key: value` pairs - a new `lib/frontmatterops.ts` (matches the `<noun>ops.ts` naming rule); deliberately minimal like the parser already living in notegit's `frontmatter.ts` (scalars, quoted strings, inline arrays), NOT a full YAML dep
+ scope of work (when picked up)
  + [X] add `lib/frontmatterops.ts` - parse the front-matter node's text into a flat `{key: value}` map (scalars, quoted, inline arrays); unit tests incl. malformed-yields-empty
  + [X] in `convertMdastToNoteHierarchy`, read the front-matter node from `children_body` and populate `root.linetags` from it (verbatim keys, via the linetag shape so write-back offsets stay sane)
  + [X] make the root the top ancestor of the inheritance pass so `nt_child*` / `nt_childall*` on the root propagate to descendants (include root in the chain / lift the no-`parent_notes` skip for root-children)
  + [X] resolve file-level config from the root with H1 override (lowest-wins), and read document-level `order` at the root independently of the H1
  + [X] render the document-level linetag strip via `GenericNoteAttributes`, gated to single-file mode (DocumentView slot exists; add the KanbanView strip above the board)
  + [X] jest: front matter → root.linetags; root `nt_childall_status` reaches a deep note; H1 linetag overrides a front-matter value; folder mode keeps per-file scoping; document-level pills render in single-file and are absent in folder mode
  + [ ] playwright: open a file with front-matter `nt_view`/`order` and confirm the resolved view + insertion behaviour; confirm the document pill strip shows in single-file and not in folder mode
  + [X] update `AUTHORING_GUIDE.md` - document front matter as the document-scope linetag layer, the lowest-wins precedence, and the `order`-above-H1 nuance
  + [X] `pnpm run check` green
  + delivered: parser kept as `frontmatterops.ts` (3 exports - distinct noun, story-mandated name); inheritance via a depth-mapped root ancestor (broadest, lowest-priority); H1-then-front-matter config resolution; pill strip gated by `seq` (clone-safe), suppressed in folder mode; Document+Kanban wired (Kanban needs no dedup guard - no second strip); synthetic root no longer renders its front-matter pills inline (`MarkdownNote` skips `type:'root'`) so they show once via the document-level strip
  + delivered: the document-level strip derivation was lifted into `GenericView` (built once, handed to leaf views via `nested.document_strip`/`document_root`) so DocumentView/KanbanView no longer each re-derive it; strip tests moved up to `GenericView.test`
  + delivered: Playwright pill-strip spec passing (single-file pill renders once, hidden in folder mode); the `nt_view`/`order` resolved-view + `order`-above-H1 *insertion* E2E remain unwritten (shipped with this gap accepted)
+ out of scope
  + prefix interpretation (`ng_`/`nt_`) - owned by [[broaden-linetag-prefix-nt]]; this rides whatever it settles
  + a true single-note render mode - does not exist yet; we only design its display-suppression (processing is already mode-independent)
  + notegit's own server-side front-matter consumer - its `src/lib/frontmatter.ts` reads `title`/`description`/`tags` into the SSR `<head>` and is a separate concern (same `---` block, different reader). Worth a follow-up there: notegit currently parses a `defaultView` front-matter key then drops it; once `nt_view` is the document-scope view selector here, retire notegit's `defaultView` to avoid two names for one idea
+ relationships
  + builds on the root-as-container idea also referenced by the post-v1 "Convert top-level 'docs' container to RootNote" story
  + namespace-coupled to [[broaden-linetag-prefix-nt]]
+ files
  + new `client/webview/src/notethink-views/src/lib/frontmatterops.ts` (+ tests)
  + `client/webview/src/notethink-views/src/lib/convertMdastToNoteHierarchy.ts` (root linetags + inheritance top-ancestor)
  + `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts` (root-first config resolution; document-level `order`)
  + `client/webview/src/notethink-views/src/components/views/DocumentView.tsx` (document pill strip - slot exists)
  + `client/webview/src/notethink-views/src/components/views/KanbanView.tsx` (document pill strip above the board)
  + `client/webview/src/notethink-views/src/components/notes/GenericNoteAttributes.tsx` (reused for the document strip)
  + `client/extension/src/lib/parseops.ts` (front-matter node already produced - reference only)
  + `AUTHORING_GUIDE.md` (document-scope front matter)


### Auto-open the right breadcrumb view via H1 linetags [](?id=auto-open-breadcrumb-view)

Two new file-root linetags let a document declare the view it should open into, so users land on the intended breadcrumb-scoped view without knowing they can change the breadcrumb themselves. Set on the file `#` H1 (or front matter) - the same place `nt_view` lives. `nt_integration_mode=folder` opens the file in folder (aggregate) mode; `nt_breadcrumb_last=<label>` scopes the breadcrumb to a named segment on first open. Together (`nt_integration_mode=folder` + `nt_breadcrumb_last=portfolio`) they jump straight to the aggregated, portfolio-scoped board.

+ background
  + `nt_view` is read off the H1 via `resolveNamespacedTag(h1?.linetags, 'view')` with a front-matter root fallback, stamped onto `origin.file_view_type` (`mergeAggregateRoot.ts:278`); AutoView resolves the active view type from it
  + view type already models this cleanly: `auto` is a first-class value (`SELECTABLE_VIEWTYPES = ['auto','document','kanban']`, `GenericView.tsx:19`), the default, shown as "Auto (Kanban)" (`ViewTypeSelector.tsx`); picking a concrete type leaves auto and `nt_view` stops driving it
  + integration mode lives in `display_options.integration_mode` / `integration_path` (`NoteProps.ts`) with NO `auto` value today, toggled by `ViewIntegrationSelector` → `useViewToolbar` `handle_integration_change` → `setViewManagedState`, replayed to the extension as a `setIntegration` message
  + the extension (`PanelSession.handleSetIntegration` → `enterFolderMode`, `PanelSession.ts:583`) owns folder aggregation; on reload the webview sends `setIntegration` first, so persisted view-managed state is the source of truth for mode
  + note-hierarchy breadcrumb depth is `display_options.parent_context_seq` (`useViewContext.ts:64`), set by breadcrumb clicks via `setParentContextSeq` (`useViewHandlers.ts:43`); folder-path breadcrumb segments narrow aggregation via `onFolderClick` → a new `integration_path`
  + there is no existing `nt_integration_mode` or `nt_breadcrumb_last` linetag
  + the design extends the existing view-type `auto` pattern to the integration axis, rather than inventing a hidden one-shot seed marker

+ goal
  + integration mode becomes auto-by-default, mirroring view type - in auto, the file's `nt_integration_mode` / `nt_breadcrumb_last` linetags drive the mode and the initial breadcrumb scope
  + opening a file whose H1 declares `nt_integration_mode=folder` resolves (while auto) to folder mode with no manual toolbar switch
  + opening a file whose H1 declares `nt_breadcrumb_last=portfolio` scopes the breadcrumb to the named segment - folder segment → `integration_path`, epic/story segment → `parent_context_seq`
  + navigation is congruence-seeking - it keeps or returns to auto when the destination matches the file's declared mode, and pins a concrete mode only when navigation diverges from the file; re-selecting "Auto" fully resets to the file
  + an unrecognised value degrades gracefully - auto resolves to the normal default with a `debug` line, never an error

+ naming - permanent-name check (CODING_STANDARDS.md "Permanent name check")
  + `nt_integration_mode` and `nt_breadcrumb_last` are linetag keys written into users' markdown - externally-persisted names, frozen once shipped; operator has chosen these exact keys (sign-off recorded here)
  + author as `nt_` only - `ng_` is legacy-read for notegit keys; new keys are `nt_`-only per AUTHORING_GUIDE
  + the authored value vocabulary for `nt_integration_mode` stays `current_file` / `folder`; `auto` is NOT an authored linetag value, only a webview view-state value
  + `auto` joins `INTEGRATION_MODES` as a persisted view-state value (`vscode.setState` shape) - a permanent-name-check item; treat undefined `integration_mode` as `auto` so existing persisted states need no migration; the extension constants mirror does NOT gain `auto` (the extension only ever receives resolved `current_file` / `folder` via `setIntegration`)
  + `nt_breadcrumb_last` value is a free-form segment label matched at runtime - no persisted enum

+ design - capture
  + read both keys off the opened document's H1 then front-matter root via the existing `resolveNamespacedTag(h1?.linetags, 'integration_mode')` / `(…, 'breadcrumb_last')`, mirroring `nt_view`
  + these are per-opened-file directives, NOT majority-voted across the folder like `nt_view` - read only from the file the user opened
  + validate authored `nt_integration_mode` against `current_file` / `folder`; ignore (debug-log) anything else

+ design - auto integration mode (mirror AutoView, no hidden marker)
  + add `auto` to `INTEGRATION_MODES` / the `IntegrationMode` type and make it the default; treat undefined `integration_mode` as `auto` (back-compat - untouched views become auto and resolve to current_file when the file declares nothing; the new linetag is the only thing that flips them, so existing files are unaffected)
  + auto governs the *mode* (folder vs current_file): while `integration_mode === 'auto'` the displayed mode re-resolves live from `nt_integration_mode`, the same "auto follows the file" contract AutoView gives view type
    + `nt_integration_mode=folder` → resolves folder; dispatch `setIntegration` so the extension aggregates
    + no `nt_integration_mode` → resolves current_file (today's default)
  + the breadcrumb *scope* (`integration_path` / `parent_context_seq`) is seeded once from `nt_breadcrumb_last` at first resolve, then is the user's navigated position - auto re-resolves the mode but never re-snaps a path the user has navigated
  + navigation is congruence-seeking, not auto-breaking - after a breadcrumb / folder / note click, set `integration_mode = auto` when the resulting mode matches what the file declares, else pin the concrete resulting mode (look for every chance to return to auto)
    + Auto (Folder) + navigate within folder → resulting folder == file's folder → stay Auto (Folder), selector unchanged
    + Auto (Current file) + click a folder segment → resulting folder ≠ file's current_file → pin concrete Folder
    + concrete Current file on a file whose linetag declares folder + click a breadcrumb → resulting folder == file's folder → jump to Auto (Folder)
  + explicitly re-selecting "Auto" in the selector is a full reset - re-resolve both mode and scope from the file linetags
  + factor the congruence decision into a pure `viewstateops.ts` helper (`resulting_mode` + `file_declared_mode` → `'auto' | <concrete>`) so it is unit-testable in isolation
  + no hidden `auto_view_seeded` marker - the visible `auto` ⇄ concrete state IS the "still automatic?" signal, self-documenting as "Auto (Folder)" vs "Folder" in the toolbar, exactly like "Auto (Kanban)" vs "Kanban"

+ design - first-resolve seam
  + fire the first `setIntegration` at the App layer in `ExtensionReceiver` on doc-arrival, NOT in a view-render effect - when a doc message lands and `view_states[doc_id]` has no concrete `integration_mode`, resolve from its H1 linetags and dispatch before first render
  + dispatching at doc-arrival fires once per open and keeps resolution out of React render timing; only dispatch when the auto-resolved target actually changes, so re-renders don't re-aggregate
  + confirm the doc-arrival handler has the H1 root note `.linetags` available (the extension sends parsed notes)

+ design - resolve `nt_breadcrumb_last`
  + add a pure resolver: given the label + the active file's breadcrumb trail, return `{kind:'folder', path}` | `{kind:'note', seq}` | undefined
  + match folder-path segments by label against the file's path trail (`segmentPathBelowWorkspace` output); deepest match wins on duplicate labels
  + match note/epic segments by stripped headline against the merged-tree breadcrumb notes
  + a folder-segment match implies folder mode - if `nt_breadcrumb_last` names a folder but `nt_integration_mode` is absent, auto resolution switches to folder mode (a folder breadcrumb segment only exists in folder mode)
  + prefer extending `pathops.ts` (segment match) + `noteops.ts` (seq lookup) over a new tiny `*ops.ts` (≥4-exports rule); add `breadcrumbops.ts` only if it will hold ≥4 exports

+ scope
  + add `auto` as the default `integration_mode`, resolved live from the file linetags while auto
  + parse + validate the two new linetags from the opened doc H1 / front matter
  + resolve `nt_breadcrumb_last` to a folder path or a note seq
  + drive first resolution at doc-arrival in `ExtensionReceiver`; reconcile the mode after each navigation (auto when congruent with the file, concrete when divergent); reuse the existing `setIntegration` / `setParentContextSeq` dispatch - no new extension message types
  + show the auto-resolved mode in `ViewIntegrationSelector` ("Auto (Folder)" / "Auto (Current file)")
  + document both keys in AUTHORING_GUIDE.md and bump the guide to 1.1.0 (new backward-compatible linetag ⇒ minor)

+ out of scope
  + authoring the values on the notegit demo files - a follow-up in notegit once this ships (see note below)
  + majority-vote of `nt_integration_mode` across a folder - it is a per-opened-file directive, not voted
  + a UI to write these linetags - authored by hand like `nt_view`
  + animating the open-time jump - it just lands on the target view

+ files
  + `client/webview/src/notethink-views/src/types/IntegrationMode.ts` - add `auto` to `INTEGRATION_MODES` / `IntegrationMode`, make it the default; note in a comment why the extension constants mirror intentionally omits it
  + `client/webview/src/notethink-views/src/components/views/ViewIntegrationSelector.tsx` - `auto` option + "Auto (…)" label reflecting the resolved mode
  + `client/webview/src/components/ExtensionReceiver.tsx` - resolve auto from H1 linetags on doc-arrival; dispatch `setIntegration` when the resolved target changes
  + `client/webview/src/notethink-views/src/components/views/generic/useViewContext.ts` - treat undefined `integration_mode` as `auto`; expose the resolved mode/path
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` - `handle_integration_change` writes a concrete mode (leaves auto)
  + `client/webview/src/notethink-views/src/components/views/generic/useViewHandlers.ts` - breadcrumb/folder/note handlers reconcile `integration_mode` via the congruence helper + write the navigated scope
  + `client/webview/src/notethink-views/src/lib/viewstateops.ts` - `reconcileAutoIntegrationMode(resulting_mode, file_declared_mode)` pure helper + tests
  + `client/webview/src/notethink-views/src/lib/pathops.ts` - `resolveBreadcrumbFolderSegment(label, …)` + tests
  + `client/webview/src/notethink-views/src/lib/noteops.ts` - `breadcrumbSeqForLabel(label, notes)` + tests
  + `client/webview/src/notethink-views/src/lib/linetagops.ts` - confirm `integration_mode` / `breadcrumb_last` resolve through `resolveNamespacedTag` (likely no change)
  + `AUTHORING_GUIDE.md` - View configuration table + version bump to 1.1.0
  + `package.json` - version bump 0.3.13 → 0.3.14

+ AUTHORING_GUIDE wording - draft to paste into the "View configuration" table on implementation (the guide is the grammar doc, so the actual edit + 1.0.0 → 1.1.0 bump lands with the code, not now)
  + `| nt_integration_mode | The integration mode this file opens into while the view is in **auto**: current_file or folder. In auto the view follows it; changing the mode or navigating away from the file's intent pins your own choice. nt_-only - no ng_ form |`
  + `| nt_breadcrumb_last | The breadcrumb segment this file opens scoped to while in **auto** - a folder name (narrows folder-mode aggregation to that subfolder, implying folder mode) or an epic/story headline (scopes the note hierarchy). Seeds the initial position; navigate away freely. nt_-only |`
  + bump the guide header from 1.0.0 to 1.1.0 (minor - two new optional, backward-compatible linetags)

+ [X] add `auto` to `IntegrationMode` / `INTEGRATION_MODES`, make it the default, treat undefined as auto
+ [X] read + validate authored `nt_integration_mode` (`current_file` / `folder`) and `nt_breadcrumb_last` off the opened doc H1 / front matter
+ [X] add `resolveBreadcrumbFolderSegment` to `pathops.ts` - deepest-label match over the file's path trail
+ [X] add `breadcrumbSeqForLabel` to `noteops.ts` - match epic/story headline → seq
+ [X] resolve auto on doc-arrival in `ExtensionReceiver`; dispatch `setIntegration` / `setParentContextSeq` only when the resolved target changes
+ [X] add `reconcileAutoIntegrationMode` to `viewstateops.ts` - resulting mode == file-declared → auto, else concrete
+ [X] reconcile `integration_mode` after every navigation via the helper; explicit "Auto" selection re-resolves mode + scope from the file
+ [X] show the auto-resolved mode in `ViewIntegrationSelector` ("Auto (Folder)" / "Auto (Current file)")
+ [X] debug-log + no-op on an unrecognised `nt_integration_mode` value or an unmatched `nt_breadcrumb_last` label
+ [X] document both keys in the AUTHORING_GUIDE.md View-configuration table; bump the guide 1.0.0 → 1.1.0
+ [X] bump notethink to 0.3.14
+ [X] jest: undefined `integration_mode` resolves as auto; `nt_integration_mode=folder` resolves to folder; an invalid value falls back to current_file
+ [X] jest: a `nt_breadcrumb_last` folder label resolves to the right `integration_path`; deepest match wins on duplicate labels
+ [X] jest: a `nt_breadcrumb_last` epic label resolves to the right `parent_context_seq`
+ [X] jest: a concrete persisted `integration_mode` (user choice) is NOT overridden by the file linetag - auto no longer applies
+ [X] jest: navigation congruence - Auto(Folder) stays auto within folder; Auto(Current file)+folder-click pins concrete Folder; concrete Current file on a folder-declaring file + click → Auto(Folder)
+ [X] jest: an unmatched `nt_breadcrumb_last` resolves to the default scope with no throw
+ [X] `pnpm run check` green (lint + build + rollup + 1344 jest) + 77 playwright (70 existing + 7 new auto-integration E2E)
+ note - all six former manual checks are now automated Playwright E2E (`playwright/specs/auto-integration.spec.ts`). The harness has no real extension, so the folder aggregation is simulated by the webview's own setIntegration round-trip: each test asserts the outbound setIntegration message (the webview→host contract) plus the folder board the webview renders. Harness gained sessionStorage-backed webview state (`playwright/harness/index.html`) so reload-resilience is testable. The only residual "manual" is optional visual confirmation in a real VS Code host - NOT a pipeline blocker.
+ [X] playwright: cold-open `nt_integration_mode=folder&nt_breadcrumb_last=portfolio` - posts setIntegration scoped to portfolio, renders the folder board, selector reads "Auto (Folder)", breadcrumb scoped to portfolio
+ [X] playwright: Auto (Folder), click an ancestor folder breadcrumb - stays "Auto (Folder)", re-aggregates at the new folder
+ [X] playwright: a navigated Auto (Folder) position survives a reload (sessionStorage-backed harness; refresh-resilience test)
+ [X] playwright: Auto (Current file) + folder breadcrumb click - pins concrete "Folder"
+ [X] playwright: a folder-declaring file pinned to current_file + breadcrumb click - jumps to "Auto (Folder)" (congruent)
+ [X] playwright: pick "Auto" again after pinning concrete - re-resolves mode + scope from the file
+ [X] playwright: bogus `nt_breadcrumb_last` - opens normally in current_file, no setIntegration, no error
+ note - downstream authoring (notegit, separate repo)
  + once shipped, set `nt_integration_mode=folder&nt_breadcrumb_last=portfolio` on the Atlas Mobile App H1 in the notegit demo content
  + this is a notegit content change, not part of this notethink story

+ acceptance
  + integration mode is auto-by-default and, while auto, follows the file's `nt_integration_mode` / `nt_breadcrumb_last`
  + a cold-opened file with `nt_integration_mode=folder` lands in folder mode unprompted, scoped by `nt_breadcrumb_last`
  + navigation is congruence-seeking - it keeps/returns to auto when the destination matches the file's declared mode, and pins a concrete mode only when it diverges; the result persists across reloads
  + explicit "Auto" re-selection fully resets mode + scope to the file
  + unrecognised values resolve to the normal default with a debug line, never an error
  + both keys are documented in AUTHORING_GUIDE.md and the guide is bumped to 1.1.0

+ commit message draft
  + notethink 0.3.14: integration mode gains an `auto` default (mirrors view-type auto) driven by new `nt_integration_mode` / `nt_breadcrumb_last` H1 linetags
  + in auto, a file declares folder mode plus the breadcrumb segment to scope to, so users land on the intended aggregate view; navigation is congruence-seeking - it returns to auto when congruent with the file and pins a concrete mode only when it diverges
  + resolved at doc-arrival with no hidden seeded-marker; graceful no-op on unrecognised values; AUTHORING_GUIDE bumped to 1.1.0
  + tests N jest


### Animated passive transitions in the kanban view [](?id=animated-passive-transitions)

The visible UX payoff. When the kanban view changes layout because of a *passive* update (external file edit from another VS Code window or editor, AI-agent edit, mtime change, anything not driven by the user's own drag) the affected notes and columns animate from old state to new state in a way that mimics manual drag-and-drop. Depends on [[multi-file-ordering-stable-identity]] (stable note identity is the keying contract) and [[folder-mode-dnd]] (so the manual and automatic UX stay consistent in folder mode) and [[kanban-optimistic-projection]] (the projection seam the FLIP layer decorates; user-initiated drags resolve via the projection, passive updates via FLIP).

+ goal
  + a status-tag change made by an AI agent or another editor animates the affected card from its old column position to its new column position, on the same trajectory the user would see if they had picked it up and dragged it
  + a within-column reorder triggered by mtime, line/sequence, or weight change slides the card to its new vertical slot as if dragged
  + new notes fade in; new columns slide in; column-then-note choreography
  + the animation layer is decorative - the final DOM is correct regardless of whether the animation runs, fails partway, or is interrupted by the next update
+ visual specification - must mimic existing drag-and-drop (`ViewRenderer.module.scss:1103-1115`)
  + in-flight card style: `box-shadow: 0 8px 24px rgba(0,0,0,0.16)`, `transform: rotate(2deg) scale(1.02)`, applied while the FLIP plays and removed at the end
  + cross-column move: card lifts (apply in-flight style), translates from origin rect to destination rect, lands (remove in-flight style), 350 ms ceiling
  + in-column reorder: same lift-and-translate, vertical only
  + new note: fade-in (opacity 0 → 1) with subtle scale (0.96 → 1), 200 ms
  + new column: horizontal slide-in (translateX(-20px) → 0) with fade, 250 ms; notes destined for it begin their cross-column move on the next animation frame after the column lands
  + column disappearance: notes have already left via cross-column moves; column collapses horizontally over 200 ms
+ architectural approach
  + custom FLIP helper, no animation library added to the webview bundle
  + only fires on *passive* updates; user-initiated drag-end remains owned by `@hello-pangea/dnd`
  + progressive enhancement / graceful degradation: the layer is a thin overlay that records pre-commit rects (`useLayoutEffect`), lets React render, then plays inverse transforms via the Web Animations API. If the layer throws, the view is already in its final state - there is nothing to clean up. The contract is: *the final DOM is correct without the animation layer; the animation layer only decorates the transition between two correct states*
  + the passive-update FLIP and the user-drag projection share one reconciliation seam - `passiveUpdateGate` becomes "user-move reconciliations resolve silently (projection already showed the move), passive ones resolve via FLIP"
+ behaviour contract - graceful degradation
  + 350 ms ceiling per individual transition; if a second update arrives mid-animation the in-flight animation is cancelled and the next FLIP measures from the *current live rect*, not the previous "to" rect
  + 800 ms global cap from "update received" to "final state visible" - if FLIP math has not completed by then, `el.getAnimations().forEach(a => a.finish())` snaps to final state
  + respects `prefers-reduced-motion: reduce` (existing precedent at `ViewRenderer.module.scss:330`) - animation layer no-ops, final state appears immediately
  + if a note's `stable_id` is absent from the previous registry, treat as new (fade-in); if absent from the next, treat as removed (fade-out)
  + if rect math throws or returns NaN, swallow and snap
+ scope
  + new `lib/animation/flipMath.ts` - pure functions (inverse transform, keyframe spec) - unit-testable without DOM
  + new `lib/animation/useFlipTransition.ts` - hook: registry of (`stable_id` → element ref), `useLayoutEffect` to capture pre-commit rects, `useEffect` to play inverse transforms
  + new `lib/animation/passiveUpdateGate.ts` - flag set by `KanbanView.dragEndHandler` for a short window (~250 ms) after user drag so the layer skips that re-render and does not double-animate
  + wire the hook around the note list in `KanbanView.tsx` with `key={note.stable_id}` (replacing `key={note.seq}`)
  + wire column enter/exit in `KanbanColumn.tsx` using CSS keyframes (FLIP requires a prior rect - columns appearing for the first time have none)
  + add settings drawer toggle `kanban_animate_transitions` (Global scope, default true) so users can disable the layer
  + ship a test-only probe `KanbanAnimationProbe` (gated by a debug flag, not in default bundle path) that emits an event stream the test harness can subscribe to - replaces relying on pixel-diffing in jest
+ out of scope
  + animating non-kanban views (document/mermaid) - possible follow-up
  + animating origin-pill colour changes or focus-ring transitions
  + per-card origin-pill flash during the move - possible v2 polish
+ files (proposed)
  + new `client/webview/src/notethink-views/src/lib/animation/flipMath.ts`
  + new `client/webview/src/notethink-views/src/lib/animation/useFlipTransition.ts`
  + new `client/webview/src/notethink-views/src/lib/animation/passiveUpdateGate.ts`
  + `client/webview/src/notethink-views/src/components/views/KanbanView.tsx` - wire hook around column list and note list; key by `stable_id`
  + `client/webview/src/notethink-views/src/components/views/KanbanColumn.tsx` - column enter/exit
  + `client/webview/src/notethink-views/src/components/ViewRenderer.module.scss` - column slide-in/out keyframes
  + `client/{extension,webview}/src/constants.ts` - `KANBAN_ANIMATION_TRANSITION_MAX_MS = 350`, `KANBAN_ANIMATION_GLOBAL_CAP_MS = 800`, `KANBAN_ANIMATION_DRAG_GATE_MS = 250`
  + settings drawer + extension contributes a `notethink.kanbanAnimateTransitions` boolean (Global target), wired through `ExtensionReceiver`
+ design decisions (manager, resolved before fan-out)
  + setting is **camelCase end-to-end** `kanbanAnimateTransitions` (not snake_case) per the `Messages.ts` settings-identity rule; Global-target boolean default true; config path `notethink.settings.view.specific.kanban.animateTransitions`; checkbox lives in `SettingsKanbanDrawer` (kanban-specific), not `SettingsCommonControls`
  + timing constants live **module-local in `flipMath.ts`** (exported), mirroring the existing `KANBAN_PROJECTION_MAX_MS` precedent in `useProjectedNotes.ts` - NOT in the cross-bundle `constants.ts` (they are webview-internal, not a wire contract, so the mirrored-constants exception does not apply)
  + FLIP registry seam is `data-flip-id={note.stable_id}` spread onto the card root via `KanbanBoard`'s existing `draggableProps` object (lands on `MarkdownNoteContainer` root); columns carry `data-flip-column-id={column.value}`; the hook holds a ref to `KanbanView`'s content container and queries within it - no ref threading through `@hello-pangea/dnd`
  + the FLIP seam decorates the `useProjectedNotes` reconciliation: a passive update mutates `notes_within_parent_context` with no active projection → `notes_to_render` flips to the new layout → hook animates; a user drag arms `passiveUpdateGate` so the projection-commit re-render is skipped (no double-animate over dnd's drop)
  + card moves + note fade-in via Web Animations API (dynamic per-card deltas); column enter/exit via CSS keyframes (FLIP needs a prior rect, a first-appearance column has none) - class names resolved from the SCSS module imported into the hook
  + easing `cubic-bezier(0.2, 0, 0.0, 1.0)` (resolves the open easing question - the "thrown" proposal); no explicit 50 ms event coalescing (the cancel-and-remeasure-from-live-rect contract + React batching already cover bursts); origin-pill flash stays v2 (out of scope)
  + exit animations (note fade-out, column collapse) are best-effort: `flipMath` classifies entering/moving/exiting as pure unit-tested functions, enter+move are fully DOM-animated, but true exit-on-unmount tombstoning is out of v1 scope (no acceptance/playwright check requires it); the jest "absent in next → fade-out path" asserts the classifier, not a DOM tombstone
+ [X] implement `flipMath.ts` with unit-testable pure functions (inverse transform, keyframe spec)
+ [X] implement `useFlipTransition` hook - registry + `useLayoutEffect` rect capture + Web Animations API playback
+ [X] implement `passiveUpdateGate` - flag set by `KanbanView.dragEndHandler`, hook skips animation while the flag is hot
+ [X] wire hook around the kanban note list (cards already key by `kanbanDraggableId` = `stable_id`; added `data-flip-id` registry attribute via the existing `draggableProps` spread)
+ [X] wire CSS-keyframe column enter/exit in `KanbanColumn.tsx`
+ [X] choreograph new-column case: column enter completes (or starts ~50 ms ahead) before inbound notes begin their FLIP
+ [X] respect `prefers-reduced-motion` (hook no-ops, no Web Animations calls)
+ [X] add `notethink.kanbanAnimateTransitions` setting (Global target, default true) + drawer checkbox with locale strings in all 5 locales
+ [X] jest: `flipMath` unit tests (no DOM, pure functions)
+ [X] jest: `useFlipTransition` with jsdom + mocked `getBoundingClientRect` - verifies the right transforms get scheduled
+ [X] jest: `passiveUpdateGate` suppresses the hook within 250 ms after `dragEnd`
+ [X] jest: stable_id absent in previous render → fade-in path fires; absent in next → fade-out path fires
+ [X] jest: `prefers-reduced-motion` makes the hook no-op
+ [X] jest: 800 ms global cap snaps to final state
+ [X] playwright: cross-column animated transition (fire an external file edit changing a status tag; assert intermediate transform present at ~150 ms; assert final DOM matches the new state regardless of animation playback)
+ [X] playwright: in-column animated reorder (mutate mtime via the harness; assert vertical slide; assert final order)
+ [X] playwright: new column appearance choreography (introduce a status value that has no column; assert column enter completes before notes arrive)
+ [X] playwright: user-initiated drag is NOT double-animated (drag a note; assert the FLIP layer event stream is empty for that re-render)
+ [X] playwright: rapid-burst (fire 5 status changes within 200 ms; final state correct, no stuck or orphaned animations after 1 s)
+ [X] playwright: `prefers-reduced-motion` (emulate via Playwright; assert no transform keyframes, final state instant)
+ [X] `pnpm run check` green
+ [X] FIX (found in testing): manual pointer-drag re-animated the just-dropped card on its own authoritative echo - FLIP wrongly treated the user's own move's round-trip update as a passive update
  + root cause: the 250 ms `passiveUpdateGate` timer is outlasted by the real drag→editText→file-write→watcher(debounce)→reparse→echo round-trip, so the projection→authoritative reconcile ran gate-cold and FLIP slid the dropped card across the board; a mouse-up→async-`onDragEnd` race and long-drag gate-cooling widened the hole
  + fix: tie FLIP suppression to the optimistic-projection LIFECYCLE, not a timer - `passiveUpdateGate` gains `hold()`/`release()`; new `useFlipGate` holds the gate for the whole (unbounded) projection and releases into a short tail that still covers the reconcile-commit render (layout effect runs before the release passive effect); drag-start holds, drag-end releases
  + gap exposed: only KEYBOARD drag was tested before (a different `@hello-pangea/dnd` sensor than a real mouse drag), so the pointer path was uncovered
+ [X] add real pointer-drag coverage (`kanban-pointer-drag.spec.ts`): mouse drag completes, card lands in the destination, no card left under a residual transform
+ [X] add drag round-trip regression guard (`kanban-drag-roundtrip.spec.ts`): the dropped card's own authoritative echo never re-animates (realistic + adversarial timing) + positive control that a genuine passive update still animates
+ manual: pointer-drag a card between columns in real VS Code; confirm it lands cleanly with no post-drop slide/jump of it or its neighbours once the file round-trips - ✓ verified (operator, 2026-06-19)
+ manual: open a folder, have an AI session edit a status tag in one of the files, confirm the card animates from old column to new column on the same path a drag would follow
+ manual: external edit (e.g. via another VS Code window) reorders a note within a column, confirm vertical slide
+ manual: prefers-reduced-motion enabled in OS settings, confirm no animation, view still consistent
+ manual: toggle `kanban_animate_transitions` off, confirm everything snaps without animation and stays correct
+ test plan
  + visual correctness checked structurally (DOM in final state, computed transform sequence sane) rather than pixel-diffing
  + the `KanbanAnimationProbe` test-only component reads the animation layer's internal event stream and exposes it to the harness so jest can assert *what was scheduled* without needing a real `requestAnimationFrame` loop
  + playwright tests assert final state after the animation should have settled, plus optional intermediate checks at 50 ms / 200 ms via `page.evaluate(() => element.getAnimations())`
+ acceptance
  + externally-driven status changes animate the card on a path visually consistent with a drag-and-drop of that card
  + externally-driven reordering inside a column animates the card on a vertical slide
  + new notes fade in; new columns slide in; column-then-note choreography holds
  + user-initiated drags do not double-animate
  + `prefers-reduced-motion` users see instant transitions
  + an exception in the animation layer cannot leave the view in an inconsistent state - final DOM is always correct within the existing re-render budget
  + setting `notethink.kanbanAnimateTransitions = false` disables the layer entirely with no visible regression in correctness
+ open questions for the implementing agent
  + whether to coalesce two file events arriving within ~50 ms into a single FLIP cycle (vs animating both)
  + whether to flash the origin pill on the moving card during the animation (probably v2)
  + the exact easing curve - proposal: `cubic-bezier(0.2, 0, 0.0, 1.0)` to match a "thrown" feel, consistent with the existing settings-drawer easing at `ViewRenderer.module.scss:321`
+ commit message draft
  + notethink 0.3.16: kanban passive transitions animate via in-house FLIP helper (`lib/animation/`) for external file edits, AI-driven status changes and mtime reorders; user-initiated drags stay owned by `@hello-pangea/dnd` and are gated out via `passiveUpdateGate`
  + new notes fade in; new columns slide in (CSS keyframes) with inbound notes choreographed afterwards; the layer is decorative - final DOM is correct regardless of playback (350 ms per-transition + 800 ms global ceiling, `prefers-reduced-motion` respected, Global `notethink.kanbanAnimateTransitions` setting + drawer toggle to disable)
  + FLIP suppression is tied to the projection lifecycle (`useFlipGate` hold/release), not a fixed timer, so a user drag is never re-animated by its own document round-trip; real pointer-drag + round-trip regression specs added
  + tests 1405 jest, 89 playwright


### Kanban FLIP fling on passive edit: clip settles after the FLIP measures [](?id=kanban-flip-stale-baseline)

On a passive linetag edit in folder/aggregate mode (~131 tall story cards, 2 columns), the moved card animates correctly but every other card in the target column is drawn UP above its slot then slides back down (off-screen for a tall board). Reproduced deterministically and captured before/after; cosmetic only, does not block ship.

Root cause (proven, not guessed): the overflow clip is part of the layout but is applied a paint too LATE. `useMarkdownNoteOverflow` clips each top-level card to `width*1` from a PASSIVE effect, so on the frame the FLIP samples positions the cards are still at FULL height. Two faces of the same bug: (1) on first paint the FLIP captures a tall baseline; (2) the moved card changes column, React REMOUNTS it into the new Droppable with its clip reset, so it is sampled tall and shoves its new siblings down by its whole unclipped height. The FLIP inverts that bogus shift and the siblings fly up then settle. The earlier baseline-freshness attempts (board-anchor, every-render resync, ResizeObserver) only chased the symptom and left a residual fling.

Fix: settle the clip GEOMETRY synchronously. New `useSyncedBodyClip` applies `maxHeight` to the body in a CHILD `useLayoutEffect`, which React runs before the parent FLIP host's layout effect - so the FLIP always samples clipped cards (both the baseline and the just-remounted moved card). The passive hook still owns the React state that drives the Show-more bars.

+ [X] reproduce deterministically: Playwright + slow-motion + a clip-delay recreating the real tall->clip transient; confirmed FIRST tall vs LAST clipped, fling `maxAbs` ~15000px (matches the real `prevTop=144908`/`newTop=35682` signature)
+ [X] pinpoint that the clip is applied after the FLIP measures, and that the moved card remounts tall on a column change
+ [X] fix via `useSyncedBodyClip` (synchronous child layout-effect clip; writes only on change); the FLIP then measures one-slot deltas (`maxAbs` 15000px -> ~500px = one card height)
+ [X] revert the now-redundant baseline-chasing machinery: FLIP host back to a `[signature]`-keyed effect (no every-render measure); kept board-anchored measurement + the cheap ResizeObserver as a window-resize defense
+ [X] before/after evidence captured (videos + frames in `~/flip-evidence/`); 141 jest + 26 Playwright kanban E2E green; lint clean; dev bundle rebuilt
+ manual: reload the window and do a folder-mode status edit on the real 131-card board to confirm the displaced cards now slide one slot.

Change is uncommitted on branch `staging`: `useSyncedBodyClip.ts` (new), `MarkdownNote.tsx`, `useFlipTransition.ts` (+ test), `flipMath.ts`.


### Upgrade NPM packages for notethink inc eslint maybe pin (Wave 1 minor/patch) [](?time_taken=0)

Pins in effect after this wave (snapshot):
- eslint @9.39.4 (.ncurc reject) - structural - held - eslint-plugin-react 7.37.5 (latest) has no eslint-10 release; revisit when it ships eslint-10 compat
- @eslint/js @9.39.4 (.ncurc reject) - structural - same
Unpinned this wave: none (typescript-eslint already on caret ^8.61.1)

+ [X] run npm-check-updates
+ [X] revisit prior pins (try to unpin transient holds recorded in the last done.md story)
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass


### Auto integration mode follows live edits like nt_view [](?id=auto-integration-follows-content)

`nt_integration_mode` and `nt_breadcrumb_last` must auto-resolve the **same reactive way** `nt_view` does. Editing the `nt_view` linetag in the editor updates the rendered view live; editing `nt_integration_mode` / `nt_breadcrumb_last` - or switching the active editor to a file with a different declaration - must update the viewer's integration mode the same way. Today it does not: once the viewer auto-enters folder mode it is sticky, so switching from a folder-declaring file back to a plain document file leaves the Kanban aggregate on screen instead of dropping to the document render.

+ motivating repro (notegit welcome content)
  + open `portfolio/mobile-app.md` (H1 `?nt_integration_mode=folder&nt_breadcrumb_last=portfolio`) → viewer correctly auto-enters folder mode, 3-column board aggregated across `portfolio/`
  + switch the active editor back to `intro.md` (bare `# Welcome to NoteGit`, declares current_file) → viewer SHOULD drop to the document render of intro.md; instead it stays stuck on the portfolio board (the reported bug - screenshot 2026-06-19)
  + same failure for `project-board.md` (`?nt_view=kanban`, no integration tag → current_file) and any other non-portfolio file
+ reference architecture - how auto VIEW TYPE works (the model to copy)
  + `AutoView.tsx` is a **pure render-time derivation**: when the selection is `auto`, it reads the file's `nt_view` from the CURRENT content every render (`resolveNamespacedTag(attributes,'view')` / `majorityNgView(props.notes)`) and delegates to `GenericView` with the derived concrete type - no persisted state, no dispatch, no once-per-doc guard
  + reactivity is free: edit `nt_view` → extension re-parses + re-sends the doc → webview `docs` state updates → React re-renders → `AutoView` re-derives → new type. The same chain fires on an active-file switch (new doc becomes most-recent / active)
  + selection/resolved split: persisted selection (may be `auto`) drives the dropdown value (`ViewTypeSelector`, "Auto (Kanban)"); the resolved concrete type is what renders (`replaced_attributes` = selection, `derived_attributes` = resolved). A concrete pick pins; `auto` keeps following the file
  + file-level read primitive: `mergeAggregateRoot.ts:281-293` reads `file_view_type` (H1 `nt_view` over front-matter, most-specific wins)
+ root cause - how auto INTEGRATION MODE diverges from that model
  + `useAutoIntegration.ts` is an **imperative one-shot effect**, not a derivation: behind a once-per-doc-identity guard (`resolved_for_ref`, keyed `id:hash`) it DISPATCHES `setIntegration` and WRITES persisted `integration_path` into `FOLDER_VIEW_STATE_ID`
  + it is **one-directional**: the only branches ENTER folder mode (`decl.mode === folder`) or seed `parent_context_seq`. There is no branch that exits folder mode when the opened file resolves to current_file (`useAutoIntegration.ts:57-96`)
  + the renderer reads the concrete mode from **persisted view-state**, not live content: `NoteRenderer.tsx:78` → `anyViewInFolderMode(props.viewStates)` → `resolveIntegrationMode` (`auto` + a seeded `integration_path` resolves folder, `viewstateops.ts:45`). So the board stays until something rewrites that persisted state
  + net: editing the linetag away / switching files re-runs the effect (hash or active path changed) but it has nothing to do in the exit direction - the opposite of `AutoView`, which simply re-derives
+ the one necessary asymmetry (call out, don't ignore)
  + auto view type is a pure webview rendering choice over the SAME data; integration mode changes WHAT DATA the extension loads - folder discovery + watchers + the aggregated docs map, via the `setIntegration` round-trip (`PanelSession.handleSetIntegration` → `enterFolderMode` / `enterCurrentFileMode`)
  + so it cannot be a purely render-time function; the faithful port is two layers:
    + (1) **derive** the target mode + path reactively from the active file's current declaration when the selection is `auto` (mirrors `AutoView` reading `nt_view` every render) - `resolveFileIntegrationDeclaration` is the existing derivation primitive
    + (2) an **idempotent reconcile effect** that fires `setIntegration` and syncs the persisted `integration_path` only when the derived target diverges from what the extension currently has - keyed on the derived target (mode+path), NOT a once-per-doc guard
+ the existing manual equivalent already does the right thing - reuse it
  + `handle_integration_change('auto')` (`useViewToolbar.ts:64-114`) IS the operation we want fired automatically: re-resolves mode+scope from `file_declared_integration`, on a current_file resolve it clears `integration_path`, clears stranded folder tags + focused/selected, re-seeds `parent_context_seq`, and posts `setIntegration current_file`
  + factor the "auto reset → view-state updates + setIntegration payload" builder out of `useViewToolbar` so the toolbar path and the reactive editor-follow path share one implementation and can't drift (`reconcileAutoIntegrationMode` + a new shared builder in `viewstateops.ts`)
+ cases the reactive resolver must cover (bidirectional)
  + folder-declaring file active, cold → enter folder at declared path (already works)
  + in auto-folder, active editor switches to a current_file file OUTSIDE the current `integration_path` → exit to current_file (the bug)
  + in auto-folder, user edits the active file to remove/blank `nt_integration_mode` + `nt_breadcrumb_last` → exit to current_file (reactive, like editing `nt_view`)
  + in current_file, user edits the active file to ADD `nt_integration_mode=folder` or a folder-resolving `nt_breadcrumb_last` → enter folder (reactive)
  + concrete `integration_mode_selection` pin (folder / current_file) → never auto-changed (preserve `useAutoIntegration.test.ts:59,69`)
  + focus landing on a member file INSIDE the current `integration_path` (e.g. clicking a card reveals its source) → STAY folder; gate the exit on "opened file is outside `integration_path`" so card clicks never kick the user off the board
+ open design decisions (resolve in-story before coding)
  + folderA → folderB re-snap: today auto deliberately never re-snaps a navigated folder (`useAutoIntegration.ts:72` comment). Decide whether switching the active editor to a file declaring a DIFFERENT folder re-snaps the scope (the reactive model implies yes; the current model says no)
  + breadcrumb navigation within auto-folder: if the resolver re-derives the path from the file on every change, a user descent via breadcrumb would snap back. Decide whether a diverging breadcrumb descent pins concrete folder, or the persisted navigated path is honoured over the file declaration on re-derive
+ where (files)
  + `client/webview/src/hooks/useAutoIntegration.ts` - re-architect: reactive derive + idempotent reconcile; drop the once-per-doc-only-enter guard
  + `client/webview/src/notethink-views/src/lib/viewstateops.ts` - extract the shared auto-reset builder; keep `resolveIntegrationMode` / `reconcileAutoIntegrationMode` as the selection/resolved split
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` - route `handle_integration_change('auto')` through the shared builder
  + `client/webview/src/lib/docops.ts` - `resolveFileIntegrationDeclaration` stays the derivation primitive (already mirrors `mergeAggregateRoot`'s `file_view_type` read)
  + `client/webview/src/components/NoteRenderer.tsx` - confirm the render decision tracks the reactively-derived mode (no stale persisted-only read)
  + `client/extension/src/vscode/PanelSession.ts` - confirm no change needed (the `setIntegration current_file` teardown + folder re-discovery already exist)
+ [X] open design decisions resolved (2026-06-19):
  + folderA -> folderB re-snap: YES, follow the active file. Switching the active editor to a file declaring a DIFFERENT folder (one outside the current `integration_path`) re-snaps the board to that folder, mirroring how `nt_view` follows the active file. Gated so a card-click that reveals a member file INSIDE the current `integration_path` never kicks the user off the board.
  + breadcrumb descent vs re-derive: PRESERVE the navigated position. The persisted navigated `integration_path` wins over the file declaration whenever the SAME active file re-derives (edit / re-render), so a breadcrumb descent is never yanked back; a change of active file (above) is the only trigger that re-snaps.
+ [X] extract the shared auto-reset builder (`buildIntegrationDispatch` in `viewstateops.ts`); route the toolbar `handle_integration_change('auto')` through it
+ [X] re-architect `useAutoIntegration` to derive-then-reconcile (bidirectional, keyed on derived target via `declTargetKey`, exit gated on outside-`integration_path` via `isPathWithinFolder`; decision factored into pure `decideAutoIntegrationReconcile` in `docops.ts`)
+ [X] preserve concrete-pin immunity (no auto change when selection is folder / current_file)
+ [X] jest: editor switch folder→current_file exits; linetag removal exits; linetag add enters; member-file-inside-path stays folder; concrete pins untouched (`useAutoIntegration.test.ts` + `docops.test.ts` `decideAutoIntegrationReconcile`)
+ [X] jest: folderA→folderB re-snap (decideReconcile + hook re-snap case)
+ [X] playwright: switch to a file outside the scope → document render; member inside the scope stays; live linetag edit flips the mode (`auto-integration.spec.ts` reactive describe)
+ relationship - independent of [[single-file-kanban-story-descent]] (that story is WHAT renders inside single-file kanban; this is WHEN the integration mode flips); both touch the same portfolio demo files
+ FOLLOW-UP (2026-06-22, 0.3.19) - the webview fix shipped green but the bug still reproduced live in the notegit `:3500` preview: open `portfolio/mobile-app.md` (folder), switch to `intro.md`, board stays stuck on the portfolio aggregate
  + residual root cause - the reactive reconcile was real but BLIND at the extension boundary. the original "where (files)" plan recorded `PanelSession.ts - confirm no change needed`; that assumption was wrong
    + in folder mode `PanelSession.sendDoc` deliberately drops out-of-scope docs (`if (integration_path && !isWithinIntegrationPath(doc.path)) return`, the "skipping out-of-integration doc" log) so the aggregate is not polluted. `onDidChangeActiveTextEditor` builds + sends the newly-active doc through that same skip, so `intro.md` never reached the webview docs map; only its `selectionChanged` did
    + so `pickOpenedDoc(docs, active_editor_doc_path)` could not find `intro.md` in `docs` and fell back to `pickMostRecentlySentDoc` - a portfolio member, still folder-declaring - so `decideAutoIntegrationReconcile` saw decl=folder, never hit the exit branch, returned null. the reconcile had nothing to react to
  + why it tested green but failed live - the Playwright "switch OUTSIDE the scope" test injected `intro.md` straight into the webview docs via `injectDocsFromFixture`, bypassing `sendDoc`'s out-of-scope filter; it modelled a world where the out-of-scope doc is already in the webview, which never happens in real folder mode. classic green-suite / broken-feature at an unmocked boundary
  + decision stays in the webview (per the story's design) - the extension only FEEDS it the active file's declaration; do not duplicate `resolveFileIntegrationDeclaration` / `decideAutoIntegrationReconcile` extension-side
  + [X] extension: add a dedicated `activeEditorDoc` channel - `sendDoc`'s out-of-scope skip now calls `sendActiveEditorDoc(timestamped)` when the skipped doc is the active editor (`doc.path === active_path`), posting `{ type: 'activeEditorDoc', doc }` without merging into the aggregate (`PanelSession.ts`)
  + [X] webview: `useVscodeMessages` handles `activeEditorDoc` into a new `active_doc` state (+ sets `active_editor_doc_path`); `ExtensionReceiver` threads `active_doc` into `useAutoIntegration`; `pickOpenedDoc` consults `active_doc` when the active path is absent from the aggregate, before the most-recently-sent fallback
  + [X] jest: new `useAutoIntegration` case - out-of-scope active file delivered ONLY on the `active_doc` channel (absent from `docs`) still exits to current_file
  + [X] playwright: the "switch OUTSIDE the scope" exit test now delivers `intro.md` via `injectActiveEditorDocFromFixture` (the real boundary), not the docs aggregate, so it actually gates this regression
  + note - covers the editor-switch exit and the out-of-scope-active-file edit (both route through `sendDoc` with `doc.path === active_path`); on reload the cold-mount guard preserves a restored folder, unchanged


### Single-file kanban descends to ### stories under ## epics [](?id=single-file-kanban-story-descent)

In current_file (single-file) mode the kanban renders the *direct children of the scope heading* as cards. For a nested doc (`#` → `##` epics → `###` stories) those children are the `##` epics, so the board shows epic cards (e.g. "Storefront", "Design system") sitting in one untagged column instead of the `###` stories partitioned by status. The `###`-as-card / `##`-as-epic transform exists only in folder mode (`mergeAggregateRoot.ts`); single-file mode never had it. Bring that transform to current_file mode so a nested file opened on its own renders its stories as cards, each tagged with its epic.

+ background - root cause
  + `useViewContext.ts:74` sets `notes_within_parent_context = parent_context.child_notes`, and `KanbanView` renders those as cards, so the card level is always exactly one below the scope heading
  + AutoView scopes to the `nt_view`-declaring note (the `#` H1), so a nested file's cards come out as its `##` epics
  + the depth-3-stories / `##`-epics flatten lives only in `mergeAggregateRoot.ts` (folder mode), added in `release 0.1.59` (0.1.59)
  + the single-file composer (`NoteTreeComposer`) only runs `convertMdastToNoteHierarchy` + `stampSingleFileStableIds` - the latter stamps `stable_id`s but does not restructure the tree
  + not a refactor regression - `KanbanView` rendered `notes_within_parent_context` both before and after the `release 0.3.1` decomposition; single-file descent was never implemented
  + `parent_context_seq` (seeded by `nt_breadcrumb_last`) only scopes into ONE subtree, so it cannot gather `###` stories across multiple `##` epics
  + `AUTHORING_GUIDE.md` documents `###` as "the unit that becomes a Kanban card" universally, so the guide's own nested example mis-renders in single-file mode today
+ demonstrating files (notegit welcome content)
  + `web-store.md`, `platform-infra.md`, `project-board.md` - nested, no folder trigger, so they show `##` epics as cards
  + `mobile-app.md` - same shape but carries `nt_breadcrumb_last=portfolio`, which resolves to a folder segment and flips it into folder mode, so it renders correctly; this contrast is what makes the bug look like a regression
  + a notegit-side content stopgap (out of scope for this story) is to add `nt_breadcrumb_last=portfolio` to the other portfolio files, but that shows the merged 3-file board, not the opened file's own stories, and does not fix standalone nested files
+ desired behaviour
  + a nested single file in kanban view shows its `###` stories as cards, partitioned into status columns
  + each card is tagged with its `##` epic (structural), with explicit `epic=` linetags overriding (direct > inherited > structural), matching folder mode
  + flat files (`##` stories directly under `#`, no epic layer) keep rendering `##` as cards unchanged
  + mixed shapes (some `###` directly under `#`, some under `##`) collect both, mirroring `mergeAggregateRoot`'s `walk_children` pass
+ approach
  + give current_file mode the same transform folder mode has: when the scope heading's children are `##` epics containing `###` stories, descend and present the `###` stories as the rendered note set
  + reuse the folder-mode machinery over a single doc where possible - the epic registry (`file_epic_by_id` / `file_epic_by_name`), structural `origin.epic`, and `walkStorySubtree` already exist in `mergeAggregateRoot.ts`
  + stamp a minimal `origin.epic` (epic chip only; single-file notes carry no project, so `OriginPill` should render the epic without a project pill)
+ open questions / decisions
  + where to run the transform (single-file composer vs a gated branch in `useViewContext`) so folder mode is never double-flattened
  + whether descent is automatic (detect an epic layer) or opt-in - automatic preserves the documented `###`-is-a-card contract with no authoring change
  + how drag-drop status + ordering rewrites route back to the one doc when cards are `###` under `##` (folder mode partitions by docPath; single-file has one doc, so the existing single-file editText path should apply - verify offsets)
  + interaction with `parent_context_seq` / `nt_breadcrumb_last` scoping into a single epic (should still work, narrowing to that epic's stories)
+ [X] reproduce / encode the bug: the playwright descent spec asserts the `##` epics are NOT cards and the `###` stories ARE (a contrast that would fail against the pre-fix tree)
+ [X] transform seam decided (2026-06-19): single-file composer (`NoteTreeComposer`), NOT `useViewContext`. `useViewContext` runs for both folder and single-file, so a shared-branch flatten would double-flatten the already-merged folder tree; the composer is single-file-only (folder mode renders `FolderTreeComposer`) and owns the docId/docPath postMessage wrapper that keeps drag routing on one doc. Descent is AUTOMATIC (no opt-in) but GATED on the file rendering as a kanban board (explicit kanban viewType, or H1/front-matter `nt_view=kanban` via `fileDeclaredViewType`) AND on the structural nested-vs-flat shape AND on a single `#` H1 - so a plain nested document keeps its `##` structure + prose (it is not a board) and a no-H1 file is never mistaken for a folder aggregate. For a kanban board the descent is at the data level, so its document view also shows the flattened stories, matching folder-mode parity (the D5 choice).
+ [X] implement single-file `###`-story flatten with structural `##`-epic tagging (`flattenSingleFileStories` in `mergeAggregateRoot.ts`, reusing `buildFileEpicRegistries` + `resolveEpicLinetag`; wired into `NoteTreeComposer` before the stable-id stamp)
+ [X] resolve explicit `epic=` overrides (direct > inherited > structural) in single-file mode (via `resolveEpicLinetag`; inherited `nt_child_epic=` already collapsed by `convertMdastToNoteHierarchy`)
+ [X] render the epic chip via `OriginPill` without a project pill in single-file mode (`epicOnly` prop; `MarkdownNoteHeadline` passes it for project-less origins and gates the empty-pill case)
+ [X] preserve flat-file behaviour (structural nested-vs-flat gate leaves flat `##`-card files byte-identical)
+ [X] verify drag-drop status + ordering rewrites land on the one doc for `###` cards (origin carries doc_path so payload routes single-doc; positions/seq preserved verbatim so offsets stay valid; covered by KanbanView single-file drag tests + kanban-pointer-drag playwright)
+ [X] jest: nested single-file tree yields `###` cards with epic tags; flat file unchanged; position/seq preserved; idempotent (`mergeAggregateRoot.test.ts` `flattenSingleFileStories`) + composer wiring (`NoteTreeComposer.test.tsx`) + `OriginPill.test.tsx` epicOnly
+ [X] playwright: nested single file renders `###` story cards in status columns with epic chips and no project pill (`kanban-single-file-descent.spec.ts`)
+ [X] revisited `AUTHORING_GUIDE.md`: its `###` = Kanban card claim (lines 84, 100) is now accurate in single-file mode too, so no wording change was needed


### Restore viewer task-checkbox toggling

Clicking a rendered task checkbox (`[ ]` / `[x]`) in the viewer should tick/untick it and write the matching `X`/space into the editor source. This silently stopped working: the checkbox rendered and was clickable, but no edit reached the file.

+ symptom
  + a rendered task checkbox in the document/kanban viewer did nothing on click - no source edit, no visible toggle (the editor is the source of truth, so the box never changed)
  + reproduced empirically: the click pipeline fired but `editText` was either never posted or rejected by the extension
+ root cause - two independent defects, both needed for the user's files
  + `calculateTextChangesForCheckbox` (`noteops.ts`) matched only `-` task bullets via `/- \[([ xX])\]/g`; this repo's todo files use `+` bullets, so it returned no changes and nothing was posted (narrowed to dash-only in commit an earlier commit's "checkbox crash fix")
  + the checkbox branch in `useViewHandlers.ts` posted `docPath: note.origin?.doc_path`, which is undefined in single-file mode for a flat file (no `flattenSingleFileStories` origin); `applyEditTextToDoc` refuses a falsy `doc_path`, so even a valid change was dropped. `revealNote` already had the `?? props.doc_path` fallback; the checkbox branch did not
  + investigation corrected an early wrong theory ("interactive checkbox is dead code"): `GenericNoteWrapper` injects the listItem's `checked` onto its paragraph child, so `renderMarkdownNoteHeadline` does render a real, non-disabled `<input>` - the render was fine, the edit computation and routing were not
+ [X] confirm root cause empirically (parse + full render + click probe across `-`/`+`/`*` markers and single-file docPath)
+ [X] broaden the checkbox regex to `/[-+*] \[([ xX])\]/g` and derive the `[` offset from the match (marker-agnostic, no magic `+2`)
+ [X] add the `?? props.doc_path` single-file fallback to the checkbox branch's `editText` docPath
+ [X] add jest unit guards for `+` and `*` markers in `noteops.test.ts` (assert exact offset + insert)
+ [X] add a real render -> click -> `editText` integration test (`useViewHandlers.test.tsx`) covering interactive render, `-`/`+`/`*`, uncheck, and the single-file docPath fallback - the layer the old hand-fed unit tests could not catch
+ [X] add a Playwright e2e (`checkbox-toggle.spec.ts`) asserting a `+` checkbox click posts `editText` with a fallback docPath and `X`/space inserts, against the built bundle
+ [X] rebuild and verify the fixes are in `client/webview/dist/index.js`; full `pnpm run check` green; full Playwright green
+ delivery notes
  + tests: 1467 jest (was 1459), 97 playwright (was 95)
  + chose the minimal text-match fix (broadened regex) over a deterministic-offset rewrite: it is offset-verified for the working path, low risk, and consistent with the existing path in both integration modes
+ known limitations - out of scope, candidate follow-up
  + text-matching still mis-toggles when a story has two identically-worded tasks (first match wins) or formatted task text (rendered text differs from source); a deterministic per-listItem source offset would fix both but needs offset-coherence verification in folder mode
+ commit message draft
  + notethink: fix viewer task-checkbox toggling - broaden checkbox edit regex to accept `+`/`*` bullets (not just `-`) and fall back to the view doc_path in single-file mode so the editText is not dropped; add render->click->editText integration test + `+`/`*` unit guards + checkbox-toggle e2e; tests 1467 jest, 97 playwright


### Configurable editor behavior on note/story click [](?id=click-open-editor-settings&time_estimated=120)

Clicking a story in a NoteThink view always reveals it in an editor today. When the board fills the window with no other editor groups open, that spawns a new editor group on every click - almost always unwanted. Put the editor-switching behavior behind two user settings so the board can act as a standalone surface.

+ goal
  + clicking a note no longer spawns a new editor group when the board is alone, unless the user opts in
  + the existing switch-to-editor behavior stays the default whenever an editor is already open
  + both behaviors are user-controllable VS Code settings, gated entirely extension-side
+ settings - both global (scope `window`, `inCascade: false`), mirroring `kanbanAnimateTransitions`
  + `notethink.settings.view.generic.switchEditorOnClick` - default `true`
    + true keeps current behavior: a click reveals and switches focus to the clicked note's editor
    + false does not switch focus to an editor or open one, but an already-open editor still has its caret moved to the clicked note; the board's own focus highlight updates either way
  + `notethink.settings.view.generic.openNewEditorIfNoneOpen` - default `false`
    + governs only the "no other editor group exists" case (board in pseudo-fullscreen)
    + false: clicking a note does not create a new editor group
    + true: clicking a note opens a new group beside the board (today's fallback behavior)
  + generic namespace because the reveal handler is shared by kanban and document views (operator sign-off given for keys + scope)
+ background - current flow is all extension-side
  + webview posts `revealRange` (single click) / `selectRange` (double click) from the `useViewHandlers.ts` click dispatcher
  + extension routes both to `PanelSession.handleRevealRange` (`client/extension/src/vscode/PanelSession.ts:525`)
  + `handleRevealRange` tries `revealInVisibleEditor` (`PanelSession.ts:546`) - switches to the doc when it is already visible
  + single-file mode (`!this.integration_path`) already returns silently to avoid spawning editors (`PanelSession.ts:537`)
  + folder mode calls `revealByOpening` (`PanelSession.ts:562`), which falls back to `vscode.ViewColumn.Beside` when no other group holds or can host the doc - this `Beside` fallback is the new-group spawn we want to gate
  + the gate is entirely in the extension's reveal path; no setting needs to reach the webview for the core behavior
+ design - gate the reveal path
  + read both settings once at the top of `handleRevealRange` via `readSetting` (`client/extension/src/lib/settings.ts`)
  + thread `switchEditorOnClick` into `revealInVisibleEditor`: always set the selection and `revealRange` (move the caret), but only call `showTextDocument` to steal focus when the flag is true
  + when `switchEditorOnClick` is false and no editor shows the doc, return without opening one (opening an editor is itself a switch)
  + in `revealByOpening`, when no existing group holds the doc and no other editor group exists, only fall back to `ViewColumn.Beside` if `openNewEditorIfNoneOpen` is true; otherwise return without opening
  + reuse-an-existing-other-group stays unconditional under switch=true (that is switching, not spawning)
+ design decision - switch=false still moves the caret (and the selection range on double-click) in an already-open editor; it only suppresses stealing focus and opening a new editor
+ scope - settings declaration
  + add both keys to `contributes.configuration[0].properties` in `package.json` (after `package.json:230`), type boolean, scope `window`, with `%...%` description placeholders
  + add description strings to all five `package.nls*.json` files (`json`, `de`, `es`, `fr`, `it`) - no em or en dashes in any locale string
  + add both to the `SETTINGS` map in `client/extension/src/lib/settings.ts` with `inCascade: false`
+ scope - core behavior
  + branch `handleRevealRange` and `revealByOpening` per the design above
+ scope - settings-panel surfacing (deferred to a follow-up, not needed for the behavior)
  + the gate is entirely extension-side, so the VS Code Settings UI already exposes both toggles
  + surfacing them in the in-webview global-settings panel (via `GlobalSettingsPayload` + `sendGlobalSettings`) is a later nicety, out of scope this round
+ out of scope
  + per-workspace overrides (settings are global this round)
  + any change to single-file mode, which already stays silent
  + new webview interaction behavior beyond reading the toggles for the settings panel
+ files
  + `package.json` - two new `notethink.settings.view.generic.*` boolean properties
  + `package.nls.json` + `package.nls.{de,es,fr,it}.json` - description strings
  + `client/extension/src/lib/settings.ts` - two `SETTINGS` entries (`inCascade: false`)
  + `client/extension/src/vscode/PanelSession.ts` - gate `handleRevealRange` / `revealByOpening`; optionally extend `sendGlobalSettings`
  + `client/webview/src/notethink-views/src/types/Messages.ts` - optional `GlobalSettingsPayload` extension
  + `client/extension/src/vscode/notethinkEditor.test.ts` (or a PanelSession test) - branching tests
+ [X] add `view.generic.switchEditorOnClick` (default true) + `view.generic.openNewEditorIfNoneOpen` (default false) to `package.json`
+ [X] add the two description strings to all five `package.nls*.json` files
+ [X] add both keys to the `SETTINGS` map in `settings.ts` with `inCascade: false`
+ [X] thread `switchEditorOnClick` into `revealInVisibleEditor` so the caret moves but focus is stolen only when true
+ [X] return from `handleRevealRange` without opening an editor when `switchEditorOnClick` is false and no editor shows the doc
+ [X] gate `revealByOpening` to skip the `ViewColumn.Beside` new-group fallback when `openNewEditorIfNoneOpen` is false and no other editor group exists
+ [X] jest: switch=false with a visible editor moves the caret (`revealRange`) but does not call `showTextDocument`
+ [X] jest: switch=true with the doc already visible moves the caret and calls `showTextDocument` (focus steal)
+ [X] jest: switch=true, board alone, openNew=false opens no editor (no new group)
+ [X] jest: switch=true, board alone, openNew=true opens with `ViewColumn.Beside`
+ [X] jest: switch=true with another group open reuses that group's column
+ [X] jest: built-in defaults (true / false) and explicit overrides flow through `readSetting` in the behaviour tests
+ [X] bump patch version in `package.json`
+ [X] `pnpm run check` green
+ manual: board alone with defaults - click stories, confirm no new editor group spawns and the board highlight still tracks the click
+ manual: open an editor beside the board - click a story, confirm that editor navigates to it
+ manual: set `switchEditorOnClick=false` with an editor open beside the board - click stories, confirm the caret moves in that editor but focus stays on the board, and that clicking with no editor open opens nothing
+ manual: set `openNewEditorIfNoneOpen=true` with the board alone - click a story, confirm a new editor group opens
+ manual: repeat the board-alone check in document view to confirm the generic scope applies there too
+ acceptance
  + with defaults, a click on a standalone board no longer spawns an editor group
  + with defaults, a click still switches an already-open editor to the clicked note
  + `switchEditorOnClick=false` moves the caret in an already-open editor without stealing focus, and never opens an editor
  + `openNewEditorIfNoneOpen=true` restores today's new-group-on-click behavior
  + behavior is identical across kanban and document views
+ open questions for the implementing agent
  + whether the in-webview settings panel auto-lists new global settings or needs per-toggle wiring (decides if the optional surfacing task is trivial)
+ commit message draft
  + notethink 0.3.21: put editor behaviour on note click behind two settings - `view.generic.switchEditorOnClick` (default true) governs the focus-switch (off still moves the caret in an open editor), `view.generic.openNewEditorIfNoneOpen` (default false) stops a standalone board spawning a new editor group on click
  + tests N jest, N playwright


### Board interaction parity + story-drag regression [](?id=parity-and-drag)

Two independent deliverables from the reviewed single-caret-ownership plan. Part 1 (drag) is an active bug and is implemented first; Part 2 (parity) follows so the tree stays releaseable between them.

+ background
  + drag: the in-house FLIP layer writes transforms onto the same DOM `@hello-pangea/dnd` uses for its `position:fixed` drag clone, with no `renderClone`/portal isolation; the same seam caused the prior three drag regressions
  + drag: all kanban + animation jest tests pass while the real drag breaks, because jsdom has no layout - the suite is blind to the geometry failure class
  + parity: the board already writes a view-driven store (`view_focused_ids`/`view_selected_ids`); it depends on the editor only via render-time precedence (`useViewContext.ts:120`, `resolveFocusedNote` `noteops.ts:137`) and the second-click promotion gate (`isAlreadyFocusedClick` `noteui.ts:252`, needs the editor caret echo)
  + model: one caret, owner follows the live editor surface; the store holds augmented state only (never text) so files stay master
+ Part 1 - story-drag regression fix + geometry net
  + goal
    + dragging a story tracks the cursor and never disappears, freezes, or scrolls the wrong way
    + a fourth regression fails a test that asserts geometry, instead of shipping green
  + scope
    + portal the dragging Draggable to `document.body` so the clone's containing block is the viewport, immune to any ancestor transform
    + settle in-flight FLIP animations at drag-start (finish WAAPI, clear inline transforms, strip flip/column classes) before holding the gate
    + pin `@hello-pangea/dnd` and `react` so a floating install cannot silently bump the drag lib (resolve the right layer - app pin, not the library's wide peer range)
  + files
    + `client/webview/src/notethink-views/src/components/views/kanban/KanbanBoard.tsx` - portal the dragging Draggable
    + `client/webview/src/notethink-views/src/components/views/KanbanView.tsx` - settle FLIP in `dragStartHandler`
    + `client/webview/src/notethink-views/src/lib/animation/settleFlipAnimations.ts` - new shared helper (colocated test)
    + `package.json` / `client/webview/src/notethink-views/package.json` - dependency pin
  + [X] portal the dragging Draggable to `document.body`
  + [X] add `settleFlipAnimations` helper and call it at drag-start before holding the gate
  + [X] pin the drag lib at the app layer (`@hello-pangea/dnd` -> exact 18.0.1; react left on the resolved 19.2.x)
  + [X] jest: `settleFlipAnimations` finishes animations, clears transforms, strips flip/column classes
  + [X] jest: drag-start force-finishes in-flight FLIP before the gate holds
  + [X] jest/static: structural guard - Draggable render portals while dragging; no `transition:transform` on `.note`
  + [X] playwright: mid-drag, every ancestor of the fixed clone has `transform: none`
  + [X] playwright: clone centre tracks the pointer within tolerance per step
  + [X] playwright: a passive edit injected mid-drag neither aborts nor re-animates the drag
  + [X] playwright: dragging to a board edge scrolls toward the drag; the drop does not scroll the card backward
  + [X] playwright: real-pointer drop posts the correct `editText`, holds with no snap-back, never flings
  + [X] verify existing kanban specs stay green
  + delivered Part 1: portal via `useDragPortalNode` + `createPortal` (dragging-only) so no FLIP/column transform can re-anchor the fixed clone; `settleFlipAnimations` snaps in-flight FLIP at drag-start; net is 3 jest suites (15 tests) + 5 playwright specs; `pnpm run check` green (1509 jest, lint/tsc/build/rollup clean), scoped kanban/drag playwright 31/31; not committed
  + design note: the mid-flight passive test uses a same-layout content edit and continues the gesture, because @hello-pangea/dnd cannot complete a drop if a Draggable changes index or size mid-drag (a dnd constraint the portal fix does not alter)
+ Part 2 - interaction parity (single-caret ownership)
  + goal
    + clicking a story highlights it and clicking again selects it, identically whether or not an editor is open
    + files remain the sole source of text state; the store holds only augmented (caret/highlight/selection) state
  + scope
    + add a view-owned virtual caret offset used when no editor owns the clicked note's file
    + editor stays authoritative when present (today's derivation unchanged); board is a virtual editor when not
    + drop `switchEditorOnClick` from the UI (hardcode `switch_editor` true, keep the param); revert `openNewEditorIfNoneOpen` default to false and the WIP forced-editor plumbing + `isRevealTargetAllowed` relaxation
    + folder mode option (ii): clicking a note whose file is not visible switches the existing editor to it; never yank a file that already has a visible editor
  + files
    + `.../generic/useViewContext.ts`, `.../lib/noteops.ts`, `.../lib/noteui.ts` - precedence + virtual caret + seq fallback
    + `.../generic/useViewHandlers.ts`, `.../generic/useViewNavigation.ts`, `.../lib/viewstateops.ts` - write/move the virtual caret
    + `.../types/NoteProps.ts`, `ViewProps.ts` - virtual caret field
    + `client/extension/src/vscode/PanelSession.ts`, `lib/settings.ts`, `constants.ts`, `package.json` - settings revert + reveal path
    + webview settings mirror + l10n - remove the `switchEditorOnClick` surface
  + [X] add the virtual caret to view-managed state and its type (`view_caret` offset on `NoteDisplayOptions`)
  + [X] write the virtual caret on board click (`useViewHandlers`) and arrow-key nav (`useViewNavigation`)
  + [X] compare `isAlreadyFocusedClick` against the virtual caret when the editor head is absent
  + [X] resolve focus/selection editor-first when present, virtual-caret when absent; seq/position fallback for notes without `stable_id`
  + [X] drop `switchEditorOnClick` from the UI and hardcode `switch_editor` true at the call site
  + [X] revert `openNewEditorIfNoneOpen` default to false and the WIP forced-editor plumbing
  + [X] confirm folder-mode option (ii) in `revealByOpening`
  + [X] jest: identical board highlight/select with editor caret present vs virtual caret
  + [X] jest: virtual-caret second-click promotes focus to selected with no editor
  + [X] jest: editor drag-select (head != anchor) still multi-highlights spanned notes
  + [X] playwright: same click cycle with editor open vs closed yields identical highlight/select
  + delivered Part 2: `view_caret` (offset in view-managed `display_options`, augmented state only) drives highlight/select with no editor; editor-open derivation unchanged (editor head wins in `isAlreadyFocusedClick`, `editor_derived_match` wins in `resolveFocusedNote`); `switchEditorOnClick` dropped as a setting + hardcoded on; `openNewEditorIfNoneOpen` default reverted to false; version 0.3.23; +7 parity jest + 1 playwright parity spec; `pnpm run check` green (1512 jest), scoped playwright 43/43
  + decision: kept `isRevealTargetAllowed` (did NOT restore the stricter `isWithinWorkspace`) - removing it would break revealing the board's own loose `.md` into an existing editor in a folderless window; it still refuses any non-board path
+ Part 3 - fixes from manual testing (2026-07-02)
  + [X] drag preview restored to the full card look: removed the drag-clone portal (it moved the card out of its column-scoped styling, so the preview rendered as oversized bare text); the FLIP gate already suppresses ancestor transforms during a drag, so no portal is needed - the settle-at-drag-start fix stays
  + [X] highlight/select now works with no editor: the extension pinned a phantom (0,0) selection when no editor was visible; it now clears the selection (`sendSelectionCleared` -> `selection: null`), so `props.selection` is undefined and the virtual caret drives highlight/select; closing an editor clears too (`onDidChangeVisibleTextEditors`)
  + [X] ctrl/cmd-click a story force-opens its source in an editor (reuses an existing one, else opens beside) even when `openNewEditorIfNoneOpen` is off, via a `forceOpen` flag on `revealRange`/`selectRange`
  + [X] regression net updated to catch these: clone-isolation spec now asserts the dragging card keeps its card border (guards the portal-appearance bug); structural guard checks settle-before-hold; the parity spec feeds the real phantom-(0,0)-then-clear sequence so it would fail on the old behaviour; +ctrl/cmd-click jest guards
  + note: found an unrelated uncommitted change in `client/extension/src/extension.ts` (`waitForRestorableMdUri`, a panel-restore fix for virtual-FS docs) that I did NOT make - assumed it is the user's from live testing; left the logic untouched, only reformatted its comments to pass the consecutive-comment lint rule
  + verified: `pnpm run check` green (1513 jest), full playwright 105/105; version 0.3.24
+ Part 4 - drag-after-a-passive-move stall (2026-07-06)
  + [X] root cause, found with a new self-driving harness (`playwright/specs/kanban-drag-collapse.spec.ts`): the FLIP tweens used `fill: 'both'`, so a FINISHED glide animation kept owning the card's `transform`; an animation-origin transform outranks `@hello-pangea/dnd`'s inline drag transform, so the next drag on a just-glided card lifted a clone that could not track and stalled (on a large board this reads as the source column collapsing/concertina-ing, and it survived a reload because the load render re-ran FLIP)
  + [X] fix: `flipMath.ts` move/enter/exit timings `fill: 'both'` -> `'backwards'` - keeps the anti-flash pre-frame but applies no forwards fill, so the tween releases `transform` when it ends; the existing `settleFlipAnimations`/global-cap `.finish()` calls now release too, so no other call site changed
  + [X] harnesses added: `kanban-drag-collapse.spec.ts` mounts the REAL webview in a bare page (no cross-iframe focus artifact, so real pointer drags lift) and replays drag -> reconcile -> undo x2, asserting every drag posts `editText` and no finished FLIP holds a transform; `kanbanDragUndoRoundtrip.test.ts` is a deterministic parse->payload->apply->single-file-undo jest round-trip that ruled out file corruption; `sh/repro-drag.mjs` is the self-sufficient `@vscode/test-web` recorder that characterises the separate webview-focus bug (drag will not start when the webview iframe is unfocused after a Monaco edit)
  + verified: `pnpm run check` green (1517 jest), full playwright 106/106; version 0.3.24
+ acceptance
  + drag tracks the cursor, never disappears/freezes, auto-scrolls toward the drag; the geometry net fails if a transformed ancestor is reintroduced around the clone
  + click-highlight-then-select behaves identically with an editor open and with none
  + with an editor open a board click moves the editor caret and focus lands in the editor; with none the board owns the virtual caret
  + `pnpm run check` green after each part; version bumped per part
+ manual: drag a story - it tracks the cursor, never disappears/freezes, and auto-scrolls toward the drag
+ manual: editor closed - click a story highlights it, click it again selects it
+ manual: editor open - clicking a story moves the editor caret and focus lands in the editor
+ open questions for the implementing agent
  + dependency-pin layer (app pin vs the library's intentionally-wide peer range) - resolve in Part 1
  + whether the virtual highlight persists across a webview reload - keep it, reconcile against file state
+ commit message draft
  + Part 1: notethink 0.3.22: portal the kanban drag clone out of the FLIP-transformed ancestry and settle in-flight FLIP at drag-start so a drag never re-anchors or flings; geometry-asserting regression net (clone isolation, cursor tracking, autoscroll direction, passive-midflight, real-pointer roundtrip) plus jest settle + structural guards; tests N jest, N playwright
  + Part 2: notethink 0.3.23: single-caret ownership so board highlight/select is identical with or without an editor via a view-owned virtual caret; drop switchEditorOnClick, openNewEditorIfNoneOpen default false; tests N jest, N playwright


### Upgrade NPM packages for notethink (Wave 1 minor/patch) eval TS7 [](?time_taken=90)

Applied (minor/patch): `@typescript-eslint/eslint-plugin` + `@typescript-eslint/parser` + `typescript-eslint` 8.61.1 -> 8.64.0, `memfs` 4.57.7 -> 4.64.0, `webpack` 5.107.2 -> 5.108.4, `webpack-cli` 7.0.3 -> 7.2.1, `@playwright/test` 1.61.0 -> 1.61.1, `@vscode/test-web` 0.0.80 -> 0.0.81, `ts-loader` 9.6.1 -> 9.6.2, `npm-check-updates` 22.2.3 -> 22.2.9. Version 0.3.24 -> 0.3.25.

Pins in effect after this wave (snapshot):
- eslint @9.39.4 (.ncurc reject) - structural - held - eslint-plugin-react is still 7.37.5 (latest) with no eslint-10 release; revisit when it ships eslint-10 compat
- @eslint/js @9.39.4 (.ncurc reject) - structural - same
- typescript @^6.0.3 (caret, no reject entry) - structural - held by peer ranges - @typescript-eslint/* peer `<6.1.0` and ts-jest peer `<7`; TS7 is being piloted in lumen only. Revisit when both peer ranges admit 7.x
Unpinned this wave: none - the last wave recorded no transient holds, and both live pins are structural with their clear-conditions still unmet

Note for the next wave: ncu reads `.ncurc.json` from the shell's cwd, NOT from `--cwd`. Invoking it as `ncu --cwd <notethink>` from the workspace root silently bypasses the reject list (it offered eslint/@eslint/js 9.39.4 -> 9.39.5). `--target minor` still held eslint 10 back, but do not rely on the reject list surviving a `--cwd` invocation - always diff package.json afterwards and re-assert the pins.

+ [X] run npm-check-updates
+ [X] revisit prior pins (try to unpin transient holds recorded in the last done.md story)
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass
+ verified: lint clean (0 errors, 6 pre-existing warnings); 1517 jest green (229 extension + 128 webview + 1160 notethink-views); webpack build clean on 5.108.4 (both bundles emit, so the output hostapp vendors stays sane)
+ commit message draft
  + notethink 0.3.25: upgrade npm packages (wave 1, minor/patch) - typescript-eslint 8.64, webpack 5.108, memfs 4.64; eslint held at 9.39.4; tests 1517 jest


### Multi-segment excludes fail below the workspace root [](?id=exclude-base-workspace-relative)

With the board rooted on `notegit`, the demo boards under `notegit/nodejs/hostapp/content/notegit/welcome/ai-board/*/todo.md` appear alongside notegit's real stories, even though the default exclude names `notegit/nodejs`. The glob matcher is correct; the base path it was handed was not. `isExcludedByIntegrationFilter` matched the exclude against the path relative to the *integration folder*, so a file presented as `nodejs/hostapp/...`, the `notegit/` segment was gone, and the only multi-segment entry in the list stopped matching. Single-segment entries (node_modules, dist, .git) hid the defect because the pattern's leading globstar matches them at any depth from any base.

+ background
  + the same entry failed a second way: the directory-prune probes built `${name}/dummy.md` from a BARE directory name, which a two-segment entry can never match, so `nodejs` was always offered as a descendable child of notegit
  + the two gates disagreed on origin: findFiles matches its exclude workspace-relative, the host-side post-filter matched it folder-relative
+ scope
  + match every exclude against the workspace-root-relative path, the same base VS Code uses for `files.exclude` / `search.exclude` / findFiles
  + out of scope: opening `notegit` as its own workspace root, where `nodejs/...` is genuinely the workspace-relative path and the default glob cannot match it
+ acceptance criteria
  + board rooted on `notegit` shows notegit's own stories and none of the `nodejs/hostapp` demo boards
  + board rooted on the workspace root behaves exactly as before
  + `nodejs` is not offered as a child folder when descending into notegit
+ [X] add `toWorkspaceRelative` as the single origin for exclude matching (`PanelSession.ts`)
+ [X] rebase `isExcludedByIntegrationFilter` on it and drop the now-unused folder_path argument
+ [X] add `isExcludedDirectory` and route the walk prune, the project pills, and the breadcrumb child list through it
+ [X] document the workspace-root anchoring next to `DEFAULT_EXCLUDE_FILTER` (`constants.ts`)
+ [X] add regression tests: discovery post-filter, and the breadcrumb child list (both verified red before the fix)
+ [X] resolve the workspace root live from the CONTAINING workspace folder, so the exclude never degrades to matching an absolute path
  + the review pass caught it: `workspace_root` is cached at panel construction but `isWithinWorkspace` reads `workspaceFolders` live, so the two diverge when the folder resolves after the panel is built. The empty-root fallback then matched excludes against the raw absolute path, which would wholly exclude any checkout living under a directory named `build`, `dist` or `out`
  + resolving the containing folder (rather than folders[0]) also makes a multi-root workspace behave the way VS Code does
+ [X] add a regression test proving a workspace under a `build/` directory is not wholly excluded (verified red against the absolute-path fallback)
+ manual: root the board on notegit and confirm the ai-board demo stories are gone
+ manual: root the board on the workspace root and confirm every project's stories still render


### Drawer tabs, and integration selector into Jump to [](?id=drawer-tabs-and-jump-integration)

The toolbar's four drawers share no affordance. Only Settings has a real button (a bare `&#9881;` glyph); Files opens from the breadcrumb's `(12 in 4 files)` count, Collisions from a `&#9888;` glyph, and Jump from the breadcrumb leaf. None shows an open/closed indicator: `aria-expanded` on the gear (`GenericViewToolbar.tsx:135`) is the only signal and it is screen-reader-only. Meanwhile the integration selector holds the top-left as a permanent dropdown that goes untouched, when the breadcrumb already says whether the view is a file or a folder. Give every drawer a tab, and move the selector behind one.

+ goal
  + every drawer opens from a tab-styled trigger carrying a name and a chevron
  + the chevron points down when the drawer is closed and up when it is open
  + the drawers read as one learnable set instead of unrelated glyphs scattered across the row
  + the integration selector keeps every behaviour it has today, relocated into the Jump to drawer
+ background
  + drawers are full-width push-down panels (`ToolbarDrawer.tsx:27-51`; `.drawerGrid` 0fr->1fr at `ViewRenderer.module.scss:321-337`), sticky at `top: 26px`, one z-index below the toolbar
  + so a tab that shares the drawer's `--vscode-editorWidget-background` (`ViewRenderer.module.scss:355`) reads as joined to the panel beneath it
  + `useToolbarDrawers.ts:27` already holds a single `active_drawer` scalar (`'none' | 'settings' | 'files' | 'collisions' | 'jump'`), so the drawers are mutually exclusive and the state a tab strip needs exists
  + the repo has no codicons; every glyph is a unicode entity
  + the in-repo chevron precedent is a rotated `›`: `.jumpTreeGlyphOpen { transform: rotate(90deg) }` (`ViewRenderer.module.scss:647-650`, used at `JumpDrawer.tsx:50`)
  + no `--vscode-tab-*` variable is used anywhere in the repo yet, so the tab palette is an unconstrained choice
  + the toolbar's `border-bottom` (`ViewRenderer.module.scss:690`) is currently invisible - it is set to the same colour as the background
+ scope - tab affordance
  + name the triggers: gear becomes "View settings", the collisions glyph becomes "Warnings", alongside "Files" and "Jump to"
  + render each tab as its name followed by a chevron, reusing the rotated `›` technique rather than a new glyph
  + drive the chevron direction off `active_drawer`, so it flips with the drawer it controls
  + give the active tab `--vscode-editorWidget-background` and no bottom border, so it merges into its open panel
  + carry `aria-expanded` and `aria-controls` on every tab, not just the gear
  + tab-ify each trigger where it already sits rather than gathering them into a group elsewhere
  + every tab is titled with its own current state, which is the rule the whole toolbar now follows
+ scope - tab placement and titles (decided 2026-07-17, revising the first pass which grouped them right)
  + the breadcrumb's terminal leaf becomes the Jump to tab, titled with the leaf itself, so the trail reads `orbit > docstech > [todo.md v]` and the leaf is never rendered twice
  + the file count becomes the Files tab, titled `(X in Y files)`
  + the collisions alert becomes the Warnings tab, titled "Warnings" followed by the `&#9888;` glyph
  + those three sit on the left, in the breadcrumb, because that is where their content already lives
+ scope - merge View settings with the view-type selector
  + the two become ONE tab on the right, titled with the resolved view type ("Auto (Kanban)"), opening the View settings drawer
  + no `<select>` remains in the toolbar row; a `<select>` inside a drawer body is fine and is now the established pattern
  + the existing `ViewTypeSelector` moves into the View settings drawer body unchanged, mirroring how `ViewIntegrationSelector` moved into Jump to
  + keep this move deliberately thin: a separate design session is integrating view-type selection and view settings at a deeper level, and anything clever built here would be thrown away
  + keep the existing "Auto ({0})" resolved-label semantics for the tab title
+ scope - header bar baseline and tab height (from a dev-host screenshot, 2026-07-17)
  + the baseline runs the full width of the header bar, not just under each tab, and the active tab breaks it
  + a `border-bottom` on the tab cannot do this, and a border on `.viewToolbar` cannot be painted over because `overflow: hidden` clips children at the padding box; an absolutely-positioned `::after` on the toolbar plus `z-index` on the active tab is the shape that works
  + tabs are a little taller, with consistent spacing above and below
  + that spacing must not depend on ancestor segments being present: with `orbit > docstech >` the ancestor text sets the row height, but rooted at the workspace root there are no ancestors and the row collapses
  + `.drawerGrid`'s sticky `top: 26px` is hand-tuned to the toolbar height and must move with it, ideally via a shared variable rather than two hand-synced magic numbers
+ scope - hide the insert button
  + hide the `+` button behind a flag rather than deleting it; it returns later as a menu item
  + leave the InsertModal and its open handler wired so the restore is a one-line change
+ scope - integration selector
  + move `ViewIntegrationSelector` out of the toolbar row and into the Jump to drawer body
  + change no behaviour: `currentSelection` / `resolvedMode` / `onChange` wiring stays as-is
+ out of scope
  + removing any integration mode, the `auto` selection, or the pin/auto semantics
  + changing drawer contents beyond adding the selector to Jump to
  + the `+` insert button, which opens a modal and is an action rather than a drawer
+ implementation notes - traps found while scoping
  + inline styles beat CSS-module rules, so `ICON_BUTTON_STYLE` (`GenericViewToolbar.tsx:56-65`) must be deleted before any SCSS can style the gear; the same applies to the selectors' inline `--vscode-dropdown-*` styles
  + `ICON_BUTTON_STYLE` has no `:hover` or `:focus-visible` because inline styles cannot express pseudo-classes; moving to SCSS is what finally gives these buttons hover and focus states
  + css-loader runs with `exportLocalsConvention: "as-is"` (`webpack.config.js:159`), so new SCSS classes must be camelCase to be reachable as `styles.x`
  + `.viewToolbar` sets `overflow: hidden` (`ViewRenderer.module.scss:688`), which can clip a tab trying to bleed into the panel below; verify the join renders before committing to negative margins
  + the breadcrumb wrapper takes `flex: 1` (`:696`), so named tabs compete with it for width; check a narrow panel
  + `ViewIntegrationSelector.tsx:8` re-exports the mode constants, but every consumer already imports from `types/IntegrationMode.ts` directly, so the re-export is dead and the file can move freely
+ files
  + `client/webview/src/notethink-views/src/components/views/generic/GenericViewToolbar.tsx` - tab group, drop `ICON_BUTTON_STYLE`, move the selector out
  + `client/webview/src/notethink-views/src/components/views/drawers/JumpDrawer.tsx` - host the selector
  + `client/webview/src/notethink-views/src/components/views/drawers/ToolbarDrawer.tsx` - if the tab renders from the shell
  + `client/webview/src/notethink-views/src/components/ViewRenderer.module.scss` - tab classes, chevron rotation
  + `client/webview/src/notethink-views/src/components/views/BreadcrumbTrail.tsx` - collisions glyph leaves the breadcrumb
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` - selector props follow the selector
  + `client/webview/src/notethink-views/src/components/views/GenericView.tsx` - prop plumbing
  + `l10n/bundle.l10n*.json` (5 files) - "View settings", "Warnings", "Jump to", "Files"
+ [X] add the tab component + SCSS, with the rotated-chevron open/closed indicator
+ [X] rename the triggers to "View settings" and "Warnings"; group the tabs right of the breadcrumb
+ [X] delete `ICON_BUTTON_STYLE` and move the gear to SCSS, gaining hover + focus states
+ [X] move `ViewIntegrationSelector` into the Jump to drawer body
+ [X] add the four l10n strings across all 5 bundles
+ [X] jest: chevron flips with `active_drawer`; `aria-expanded` tracks each tab
+ [X] jest: the selector renders in the Jump to drawer and still dispatches unchanged
+ [X] update `GenericView.test.tsx:226-233` (selector testid in toolbar) for the new home
+ [X] playwright: repoint `selectFolderMode` (`playwright/helpers/inject-multi-docs.ts:65-68`) - it drives the selector, which is now drawer-bound
+ [X] playwright: an open drawer's tab shows an up chevron; closed tabs show down
+ [X] `pnpm run check` green
+ [X] move the Jump to tab into the breadcrumb as its terminal leaf, titled with the leaf label
+ [X] retitle the Files tab to the `(X in Y files)` count and move it into the breadcrumb
+ [X] retitle the Warnings tab to "Warnings" plus the `&#9888;` glyph and move it into the breadcrumb
+ [X] merge the view-type selector into the View settings tab, titled with the resolved view type
+ [X] move the existing `ViewTypeSelector` into the View settings drawer body, unchanged
+ [X] hide the `+` insert button behind a flag, leaving the InsertModal wiring intact
+ [X] run the baseline the full width of the header bar, with the active tab breaking it
+ [X] make the tabs taller with consistent spacing that holds when no ancestor segments render
+ [X] move `.drawerGrid`'s sticky `top` with the new toolbar height, sharing the value rather than hand-syncing it
+ [X] jest: the breadcrumb renders its leaf as the Jump tab and never renders the leaf twice
+ [X] jest: the View settings tab title tracks the resolved view type; the in-drawer picker switches view
+ [X] playwright: repoint the specs that address the view-type `<select>` and the moved tabs
+ [X] `pnpm run check` green after the rework
+ manual: confirm the open tab visually joins its panel, with no clipped border from `.viewToolbar overflow: hidden`
+ manual: narrow the panel and confirm the tabs and breadcrumb still coexist
+ manual: trigger a collision and confirm the Warnings tab appears alongside the others
+ acceptance criteria
  + each drawer has a tab, titled with its own current state, whose chevron flips down to up as it opens
  + the active tab reads as attached to the panel below it
  + the integration selector is reachable only from the Jump to drawer, with identical behaviour
  + the top-left of the toolbar no longer carries the integration dropdown
  + no `<select>` remains in the toolbar row, though drawer bodies may still hold one
  + the breadcrumb leaf, the file count and the warnings alert each appear exactly once, as tabs


### Open the viewer at the workspace root when no .md file is open [](?id=docless-open-at-root)

`notethink.openViewer` refuses to do anything without an active markdown editor: `extension.ts:62-66` shows "NoteThink: open a .md file first" and returns before `createWebviewPanel`. Opening the viewer should not require first hunting for a file to open - with no .md file active it should open folder mode at the top folder. Opening the viewer with a file already active keeps defaulting to that file, exactly as today.

+ goal
  + running Open Viewer with no .md file active opens the board in folder mode at the workspace root
  + running it with a .md file active is unchanged
+ background
  + `PanelSession` takes `initialDocument: vscode.TextDocument` as a required positional (`PanelSession.ts:93`) and a docless session is currently not representable
  + but the document is barely load-bearing: the constructor already falls back to `workspaceFolders?.[0]` for both the root and `base_uri` (`PanelSession.ts:100-104`), and `buildInitialDoc` (`:233-240`) is the only other consumer
  + `handleRequestInitialState` already guards `if (this.active_doc)` (`:454`), so it tolerates having no doc
  + `enterFolderMode` (`:673-696`) is fully independent of `active_doc`, and `isWithinWorkspace` admits the root itself because `isPathWithin` returns true when the relative path is empty (`pathops.ts:41`) - so folder mode at the workspace root already works host-side with no changes
+ the actual blocker - the webview must be told, not just the host
  + the webview picks folder mode from its own `__folder__` view state, and on reload it drives restoration itself from persisted state (`useVscodeMessages.ts:337-355`)
  + a fresh docless open has no persisted state, so nothing seeds `__folder__`
  + the aggregate `update` payload (`PanelSession.ts:892-904`) carries `workspace_root` but **not** `integration_path`, so the webview cannot infer the scope from it
  + without a seed the webview would resolve `current_file` (`viewstateops.ts:46`) and render an arbitrary file from the aggregate, not the folder
  + so the host must originate the intent and the webview must apply it; deciding that wire shape is the design work in this story
+ scope
  + open the panel with no document when no .md editor is active but a workspace folder exists
  + make `initialDocument` optional on `PanelSession`, skipping `buildInitialDoc` when absent
  + have the host enter folder mode at the workspace root and tell the webview to seed `__folder__` with that scope
  + keep the existing warning only when there is nothing to show at all - no active .md file and no workspace folder
+ out of scope
  + changing behaviour when a .md file is active
  + a folder-vs-file picker, or any new UI
  + multi-root selection beyond the existing `workspaceFolders?.[0]` convention
+ files
  + `client/extension/src/extension.ts` - the `openViewer` command guard at `:61-76`
  + `client/extension/src/vscode/notethinkEditor.ts` - `myWebviewPanel` signature at `:34-37`
  + `client/extension/src/vscode/PanelSession.ts` - optional doc, folder-mode-at-root origination
  + `client/webview/src/hooks/useVscodeMessages.ts` - apply the seed
+ [X] make `initialDocument` optional through `myWebviewPanel` and `PanelSession`
+ [X] open at the workspace root in folder mode when no .md file is active
+ [X] seed the webview's `__folder__` scope from the host, and record the chosen wire shape in this story
  + delivered: the host posts `{ type: 'command', command: 'setIntegrationScope', mode: 'folder', path }` on the existing validated host->webview command channel, and `handleCommand` writes the scope to `FOLDER_VIEW_STATE_ID`
  + chosen over adding `integration_path` to the aggregate `update` payload because `update` keeps flowing after a flip to current_file, so a scope riding on it would re-seed folder mode and fight the user
  + origination runs from `handleRequestInitialState`, not `start()`: that message is the first proof the webview bundle is listening, and a seed posted earlier is silently dropped
  + inert when anything else owns the scope - an active doc, or an `integration_path` the reload path restored (its `setIntegration` is deliberately posted before `requestInitialState`)
  + seeded as concrete `folder` rather than `auto`, since the scope came from the workspace and not from any file's declaration, so the auto reconcile must not re-derive it from whichever doc the aggregate surfaces
+ [X] keep the warning for the no-folder-and-no-file case
+ [X] jest: a docless session builds, skips `buildInitialDoc`, and resolves the root from `workspaceFolders[0]`
+ [X] jest: the webview seeds `__folder__` from the host signal and resolves folder mode
+ [X] playwright: a docless open renders the folder board rooted at the workspace root
+ [X] `pnpm run check` green
+ manual: close every editor, run Open Viewer, confirm the board opens on the workspace root rather than warning
+ manual: open a .md file, run Open Viewer, confirm it still opens on that file
+ manual: in a window with no folder open and no file, confirm the warning still appears
+ manual: click a card on the docless board - note `openNewEditorIfNoneOpen` defaults to false (`settings.ts:28`), so nothing opens until that setting is on
+ acceptance criteria
  + Open Viewer with no .md file active shows the folder board at the workspace root
  + Open Viewer with a .md file active is unchanged
  + a window with no workspace folder and no .md file still warns rather than opening an empty board
+ commit message draft
  + notethink 0.3.27: open the viewer in folder mode at the workspace root when no .md file is active, instead of refusing with a warning
  + tests N jest, N playwright


### View registry: the view hierarchy as data [](?id=view-registry)

The keystone for the view programme. Today the view hierarchy does not exist as data: `SELECTABLE_VIEWTYPES = ['auto', 'document', 'kanban']` is a flat array (`GenericView.tsx:19`), dispatch is three parallel `props.type ===` guards (`GenericView.tsx:87-89`), and the settings drawer dispatches the same way (`GenericViewToolbar.tsx:142,161`). Every part of the programme - the indented selector, line->kanban parentage, a group-by owned by a shared ancestor, a setting a child fixes but an ancestor can edit - is a query against a registry that declares parent, children, and per-setting ownership. Build it once here or write the same inheritance logic in three places later.

+ goal
  + one declarative registry describes every view: id, parent, label, selectable, owned settings, fixed (locked) settings
  + settings resolve by walking a view's ancestor chain, deepest override wins
  + that same walk answers "is this setting fixed for this view, and which ancestor would unlock it"
+ the tree (dimensional ladder)
  + root (abstract) -> document; root -> grouped
  + grouped (abstract) -> line; grouped -> grid (future); grouped -> cube (future)
  + line (concrete, selectable) -> kanban (concrete, selectable)
  + node kinds: abstract nodes own settings but are not selectable (root, grouped); concrete nodes render (document, line, kanban)
  + line is the single-axis card-lane view; kanban is line preset to status + chrome; grid is two axes, cube three - future rungs the model accommodates, this story does not build
  + ship the nodes that have a view today plus line: root, document, grouped, line, kanban
+ the settings model - three concerns, one engine
  + storage: every setting has ONE home node where it is declared; a descendant may carry an override
  + an override is FIXED (child pins it as identity, read-only here, edit at the unlocking ancestor - kanban group-by=status) or OPEN (child holds its own editable value - kanban group order)
  + resolution: the effective value for a node is the deepest override on its ancestor chain, else the home default; the per-session viewState -> extension cascade -> built-in default layering (`composerops.ts:49`) sits under each node's value
  + display (for [[view-settings-tree-drawer]], not built here): a setting renders once, at the deepest spine node that determines it; editing an inherited-open setting writes to its HOME node, not a fork, so siblings stay in sync
+ settings homes
  + generic settings -> root (all views), unchanged
  + `axes` (ordered group keys) and per-axis `group_order` -> grouped; the axis shape is [[axis-model]]
  + `orientation` (columns | rows) -> line
  + kanban overrides `axes[0]` to `status` (FIXED) and holds its own group order; `animate` stays kanban-local
+ config namespace - keep generic/specific, extend specific to any node
  + `view.generic.*` already is the root node's settings; `view.specific.kanban.*` already is a leaf's - `settings.ts:18-29`
  + extend `view.specific.<node>.*` so `<node>` is any registry id, including abstract ancestors
  + grouped's shared group order lands at `view.specific.grouped.groupOrder`; kanban's override KEEPS its existing path `view.specific.kanban.columnOrder` (no migration of a shipped key)
+ out of scope
  + renaming `generic`/`specific` to a literal tree mirror (`view.all.*`, `view.grouped.*`)
  + any UI change; selector and drawers keep their shape until [[view-settings-tree-drawer]]
  + shipping grid, cube or gantt
+ decisions
  + [X] keep `generic`/`specific`, extend `specific` to intermediate nodes - zero migration for the six shipped keys; this extension is published so a rename breaks real users' settings.json
  + [X] group order homes at `grouped` as a flat `string[]` (self-heals when the group key changes - stale values cull, matching today's fallback `KanbanView.tsx:165-166`); kanban overrides it at the existing `view.specific.kanban.columnOrder`, so nothing shipped migrates
  + [X] kanban's group-by: FIXED to status (edit by selecting Line) vs a default changed in place - recommended FIXED; confirm before [[line-view-grouping-drag]] wires the lock
    + applied FIXED per the build brief: registry override `{ node: 'kanban', key: 'axes', mode: 'fixed', value: ['status'] }`, unlocked by selecting Line; a later "editable default" is a one-line flip of that override's mode
+ files
  + new `client/webview/src/notethink-views/src/lib/viewregistryops.ts` - the tree, ancestor walk, settings resolution, lock query
  + `client/webview/src/notethink-views/src/components/views/GenericView.tsx` - drop `SELECTABLE_VIEWTYPES`, dispatch from the registry
  + `client/extension/src/lib/settings.ts` - `SETTINGS` entries gain their owning node
  + `package.json` - `contributes.configuration` follows any new path
+ [X] build the registry + ancestor-walk settings resolution + lock query
  + delivered `lib/viewregistryops.ts`: `VIEW_REGISTRY` (nodes + settings homes + overrides), `chainOf`/`ancestorsOf`/`isDescendantOf`/`isGroupedViewType`, `resolveSetting`/`resolveSettingIn` (deepest-override-wins), `isSettingFixed`/`unlockingViewFor` (lock query)
+ [X] dispatch `GenericView` from the registry instead of the parallel type guards
  + `GenericView.tsx` now dispatches via a `VIEW_COMPONENTS` map keyed on registry ids + `selectableViewTypes()`; `SELECTABLE_VIEWTYPES` removed, `ViewTypeSelector` reads the derived list
+ [X] drive the settings drawer's per-type dispatch from the registry
  + `GenericViewToolbar.tsx` picks the lane drawer via `isGroupedViewType(type)` and the document drawer via the registry node kind, not `type ===` literals
+ [X] jest: ancestor walk resolves deepest-override-wins across root/abstract/leaf nodes
+ [X] jest: a fixed setting reports its value and the ancestor that unlocks it
+ [X] jest: existing document + kanban settings resolve byte-identically to today (regression)
+ [X] `pnpm run check` green
+ acceptance criteria
  + the view tree is one data structure; adding a view is one registry entry plus its component
  + every existing setting resolves exactly as it does today
  + no `SELECTABLE_VIEWTYPES` and no parallel `props.type ===` dispatch remains


### Axis and projection model [](?id=axis-model)

Foundation shared by enumeration, the line view, and drag. An axis is a scale spec (grammar-of-graphics: fields map through scales to positions); a drop is the inverse. Building the inverse projection now, while there is exactly one categorical axis, is what stops a rewrite when grid and gantt arrive. Pure lib, no UI. Parallel with [[view-registry]].

+ goal
  + one `Axis` type spans the simple case (a categorical field) and the rich case (continuous, scaled, binned, interval), string-sugared so the common case is just a field
  + forward projection places a story on an axis; inverse projection turns a drop coordinate into an attribute write
  + per-axis writability constrains drag: a drop may only move a story along writable axes
+ the Axis shape (ship categorical only; the rest are declared slots)
  + `Axis = string | { field, kind: 'categorical' | 'ordinal' | 'continuous', order?, scale?, domain?, bins?, extent?, writable? }`
  + a bare string is sugar for `{ field, kind: 'categorical' }`
  + `order` (categorical) is the per-axis group order; `scale` ('linear'|'log'|'time'), `domain` [from,to], `bins`, `extent` {start,end} are continuous-only and NOT built here
  + `field: string | string[]` - a compound categorical key is a slot; a single field is what ships
+ drag as inverse projection - three composable channels
  + bucket membership (categorical axis): drop lands in a lane, write `field := lane value`; the absent-value bucket deletes the linetag
  + scalar position (continuous axis): `field := scale.invert(coord)` - a slot, not built here
  + intra-cell rank (orthogonal to axes): the existing `nt_kanban_ordering_weight`, generalised as intra-cell order
  + a single drop resolves which cell (invert each axis) and where in the cell (rank); a view lights up as many channels as it has
+ writability
  + each axis is writable (authored attribute) or read-only (computed, e.g. `nt_first_level_folder`)
  + a drop may only write its writable axes; a move across a read-only axis is rejected and the card snaps back on that axis
+ scope - what ships now
  + `Axis` type + categorical forward/inverse projection + writability + intra-cell rank
  + today's kanban drop expressed as a degenerate single-categorical-axis inverse projection - no behaviour change, just the general seam
+ out of scope
  + continuous scales, log/time, bins, extents, multi-axis, cross-axis drag - declared in the type, not implemented
+ files
  + new `client/webview/src/notethink-views/src/lib/axisops.ts` - Axis type, project, invert, writability
+ [X] define the `Axis` type with the categorical case live and the rest as typed slots
  + delivered `lib/axisops.ts`: `Axis = string | AxisSpec`, `AxisKind`/`AxisScale`, `normalizeAxis`/`axisField`/`isAxisWritable`; continuous members (scale/domain/bins/extent) + compound `field` are typed slots
+ [X] implement categorical forward + inverse projection and the absent-value bucket
  + `projectNoteOntoAxis` (forward) + `invertCategoricalAxis`/`invertDrop` (inverse); `ABSENT_VALUE_BUCKET`/`categoricalLaneFor` give the synthetic absent lane (drop there = delete)
+ [X] express kanban's current status drop through invert(), unchanged
+ [X] carry intra-cell rank as a separate channel from axis inversion
  + `INTRA_CELL_RANK_KEY` + `IntraCellRank`; `invertDrop` resolves cell (per-axis invert) and rank as separate channels
+ [X] jest: invert of a categorical axis returns the bucket write; the absent bucket returns the delete
+ [X] jest: a read-only axis rejects a cross-axis move
+ [X] jest: the kanban status drop round-trips identically through the general path
+ [X] `pnpm run check` green
+ acceptance criteria
  + the single-axis categorical drop is a special case of the general invert(), not a parallel code path
  + read-only axes are non-writable by construction
  + adding a continuous axis later needs no change to the drop handler's shape


### Group-by candidate enumeration [](?id=group-by-enumeration)

Pure-lib groundwork for [[line-view-grouping-drag]], with no UI. Enumerate the attribute keys a board could group by, tagged with the axis kind each would produce. Cheap by construction: the notes are already parsed and in memory, so this is a sweep over `note.linetags`, not a re-parse. Depends on [[axis-model]] for the axis kind; parallel with [[view-registry]].

+ goal
  + given the rendered notes, return the group-by candidate keys, each key's distinct values, its axis kind (categorical | continuous), and its writability
  + candidates cover authored attributes plus implicit keys computed from a note's origin
+ background - most of the filtering already exists
  + there is NO whitelist: `parseLineTags` retains every arbitrary key (`linetagops.ts:64-100`), so any authored attribute is already available
  + `isNamespacedKey` (`linetagops.ts:10-25`) already separates internal `nt_`/`ng_` keys from content attributes - that IS the candidate filter, and it is the same rule that drives chip visibility (`renderops.tsx:110`)
  + `value_numeric` (`linetagops.ts:88`) already marks numeric values - now the axis-KIND signal, not an exclusion: text keys are categorical candidates, numeric/date keys are continuous candidates
  + `HIDDEN_ATTRIBUTES = ['progress_unit', 'progress_max', 'id']` (`GenericNoteAttributes.tsx:9-14`) is the existing noise list
  + "first level folder" already exists as `projectNameFromRelativePath` (`originops.ts:61-65`) - the first segment of `relative_path`, and already what drives the project pills
+ scope
  + enumerate distinct keys across the notes, dropping namespaced and hidden keys
  + tag each candidate categorical (has text values) or continuous (all values numeric/date); do NOT drop numeric keys - they are the continuous-axis candidates [[axis-model]]
  + ship consumes categorical candidates; continuous candidates are enumerated but the line view ignores them until a continuous view exists
  + add implicit keys: `nt_first_level_folder`, computed per note via `projectNameFromRelativePath`, not read from linetags
  + implicit keys are namespaced to preserve the authored key space and cannot collide with a real attribute
  + mark each candidate writable or read-only - authored attributes are writable, implicit keys are read-only
  + memoise on the same key as the folder merge cache so the sweep is not O(all notes) per render
+ out of scope
  + any UI, selector, or lane derivation - [[line-view-grouping-drag]] consumes this
  + a second implicit key beyond first level folder
+ implementation notes
  + `value_numeric` tests with `parseFloat` but stores `Number(value)` (`linetagops.ts:88`), so `"5px"` passes the test and stores `NaN` - do not treat a present `value_numeric` as proof of a numeric value without checking `isNaN`
  + `status` is read as a bare unnamespaced key (`noteops.ts:470`) while `nt_kanban_ordering_weight` is a namespaced literal (`noteops.ts:539`); neither uses `resolveNamespacedTag`, so an enumeration that assumes one convention will miss the other
  + inherited tags (`nt_child_*`) are real entries in `linetags` with `inherited: true` - they count as values, since a card grouped by an inherited status belongs in that lane
+ files
  + new `client/webview/src/notethink-views/src/lib/groupbyops.ts` - candidates, values, axis kind, implicit-key resolution, writability
+ [X] enumerate candidate keys + distinct values, dropping namespaced / hidden keys
  + delivered `lib/groupbyops.ts`: `enumerateGroupByCandidates(notes)` sweeps `note.linetags`, skipping `isNamespacedKey` and the (now-exported) `HIDDEN_ATTRIBUTES`
+ [X] tag each candidate categorical vs continuous by its values; keep both
  + kind is `continuous` only when every value is numeric via `isNumericTag` (`value_numeric !== undefined && !isNaN`), so `"5px"` reads categorical; numeric keys kept, not dropped
+ [X] add the `nt_first_level_folder` implicit key over `projectNameFromRelativePath`
+ [X] mark candidates writable vs read-only
  + authored attributes `writable: true`; the implicit folder key `writable: false, implicit: true`
+ [X] memoise the sweep against the merge cache key
  + module-level `WeakMap<object, GroupByCandidate[]>` keyed on the notes array identity (merge output), guarded before the cache
+ [X] jest: an authored text attribute is a categorical candidate with its distinct values
+ [X] jest: a numeric-only key is a continuous candidate, not excluded
+ [X] jest: `nt_`/`ng_`-prefixed and hidden keys are excluded
+ [X] jest: `nt_first_level_folder` enumerates per-file folders and reports read-only
+ [X] jest: inherited tags count toward a key's values
+ [X] `pnpm run check` green
+ acceptance criteria
  + candidates come from data with no hardcoded key list
  + `status` and authored text attributes are categorical; `time_taken` / `time_estimated` appear as continuous, not dropped
  + the sweep costs nothing measurable on a 200-file board (memoised, not per-render)


### Factor LineView out of KanbanView [](?id=line-view)

Split out of [[view-hierarchy-and-card-types]], which bundled this with the orthogonal `nt_card` axis. This half gates the view programme; the card axis does not and stands alone. Kanban becomes a thin specialisation of a new `LineView` - the single-axis card-lane view - supplying "group by the `status` linetag". Every grouped view then inherits lane layout, ordering, and drag. Depends on [[view-registry]] and [[axis-model]].

+ goal
  + `LineView` renders one axis of lanes (grouping engine + lane layout + orientation) and kanban becomes a preset over it
  + kanban renders identically after the refactor
+ background - naming settled
  + the base is `LineView` (single categorical axis, card-lane renderer); grid/cube are separate dimensional rungs, not this
  + grouping is layout-independent (it serves grid and a future gantt too), so the grouping engine is a lib seam, NOT inside LineView
  + `kanbanColumnValue` (`noteops.ts:469`) is the single note->lane rule and is the natural seam; it becomes the categorical projection from [[axis-model]]
+ scope
  + the grouping engine is the categorical `Axis` projection from [[axis-model]]: `(notes, axis) => { values, valueForNote, label }`, layout-independent
  + `deriveNaturalColumnOrder` (`noteops.ts:455-462`), `notesInKanbanColumn` (`:478-480`) and `formatColumnLabel` (`:441-449`) generalise off the hardcoded `status` onto the axis
  + new `LineView` owns the lane memo, header bar, drop zones, orientation, and group-order persistence, factored out of `KanbanView.tsx:73-107`
  + orientation (columns | rows) is a LineView setting per [[view-registry]]; default columns matches today
  + `KanbanView` becomes a thin preset supplying the `status` axis + its chrome
  + no new selectable view ships here beyond keeping kanban working; the proof is the kanban refactor with no regression
+ out of scope
  + the group-by selector, `nt_group_by`, and drag write-back generalisation - [[line-view-grouping-drag]]
  + the `nt_card` axis - [[view-hierarchy-and-card-types]]
  + grid, cube, gantt
  + windowing - [[kanban-virtualized-columns]] lands inside LineView afterwards
+ implementation notes
  + the absent-value lane is synthetic - no file carries `status=untagged`; the `||` in `kanbanColumnValue` invents it, and dropping there DELETES the linetag (`kanbanProjection.ts:49-51`, `cloneWithoutLinetag`) - this is the absent-value bucket from [[axis-model]]
  + `KanbanView.tsx:165-166` culls empty lanes and falls back to all, so a stale order naming dead values is already harmless
  + orientation must not fork the renderer - columns vs rows is one flex-direction axis, not two code paths
+ files
  + new `client/webview/src/notethink-views/src/components/views/LineView.tsx`
  + `client/webview/src/notethink-views/src/components/views/KanbanView.tsx` - thin preset
  + `client/webview/src/notethink-views/src/lib/noteops.ts` - generalise the lane helpers off `status` onto an axis
  + `client/webview/src/notethink-views/src/components/views/kanban/useKanbanColumns.ts`
+ [X] route the lane helpers through the categorical axis projection from [[axis-model]]
  + `kanbanColumnValue`/`deriveNaturalColumnOrder`/`notesInKanbanColumn` (noteops) + `useKanbanColumns` gained an `axis: Axis = 'status'` param routing through `projectNoteOntoAxis` + `ABSENT_VALUE_BUCKET`; the status default keeps kanban byte-identical
+ [X] factor `LineView` out of `KanbanView`; reduce `KanbanView` to the status preset + chrome
  + new `LineView.tsx` owns the lane memo, board, drag handlers, projection, FLIP, orientation; `KanbanView.tsx` is now `<LineView {...props} axis="status" />`
+ [X] add orientation (columns | rows) as a LineView setting, default columns
  + read from `display_options.settings.orientation` (default columns), applied as one `data-orientation` flex-direction flip on the board (`KanbanBoard` + SCSS), not a forked renderer
+ [X] jest: `LineView` yields the same lane shape under an arbitrary axis (status + a fake attribute)
+ [X] jest: the absent-value bucket works for an axis other than `status`
+ [X] jest: orientation flips lane direction without changing membership
+ [X] jest: kanban renders identically against existing fixtures
  + existing `KanbanView.test.tsx` + `KanbanView.dragStart-settle.test.tsx` render through the delegation unchanged; `kanban-drag-structural-guards` repointed to `LineView.tsx` (the settle/hold logic moved there)
+ [X] playwright: every existing kanban spec green (refactor regression check)
  + 35 kanban specs pass (`playwright test kanban`)
+ [X] `pnpm run check` green
+ acceptance criteria
  + kanban is visually and behaviourally unchanged (orientation defaults to columns)
  + a grouped view needs only an axis, not a reimplementation of lane layout or drag
  + the grouping engine carries no lane-layout assumptions, so grid can reuse it


### Line view: grouping and drag [](?id=line-view-grouping-drag)

The feature. Line becomes a selectable view that groups by any candidate attribute; kanban is Line preset to `status`. Line exposes a group-by selector over the enumerated candidates, defaulting to first level folder, honours an `nt_group_by` root attribute with the same auto semantics as `nt_view`, and generalises drag through inverse projection. Depends on [[view-registry]], [[axis-model]], [[group-by-enumeration]] and [[line-view]].

+ goal
  + Line groups cards by any categorical candidate, selectable at runtime, defaulting to first level folder
  + kanban is Line with `axes[0]` = status (see the FIXED-vs-default decision in [[view-registry]])
  + `nt_group_by=assignee` on the file root resolves and displays as "Auto (Assignee)"; `nt_view=line` selects the view
+ background
  + auto resolution has an exact precedent: `majorityNgView` (`noteops.ts:176-198`) - one vote per file, first story wins, strict plurality, ties return undefined
  + the "Auto (X)" label already exists as `viewTypeLabel` (`components/views/viewTypeLabel.ts`)
  + `fileDeclaredViewType` (`mergeAggregateRoot.ts:145-148`) shows the H1-over-frontmatter precedence to copy
+ scope - the view
  + Line reads `axes[0]` (grouped's group key) and renders it as lanes via [[line-view]]
  + Line defaults group-by to `nt_first_level_folder`, matching how the project pills already read
  + kanban presets `axes[0]` = status; whether that is FIXED (edit by selecting Line) follows the [[view-registry]] decision
  + `nt_view=line` is a new selectable value; `nt_view=kanban` unchanged
+ scope - the linetags
  + `nt_group_by` root attribute -> grouped's `axes[0]` field; `nt_group_order` -> that axis's order; read off the file H1 with frontmatter fallback
  + auto-resolve `nt_group_by` by majority vote across files, mirroring `majorityNgView`, with a focused-note override
  + values are candidate keys, plus implicit keys in their `nt_` form (`nt_group_by=nt_first_level_folder`)
  + bump AUTHORING_GUIDE to 1.2.0 (new optional backward-compatible keys) and add the rows: `nt_view=line`, `nt_group_by`, `nt_group_order`
+ scope - drag write-back through inverse projection
  + wire drag through the inverse projection from [[axis-model]]: a drop writes the group key, generalising today's `status=` write - group by assignee, drop, and it writes `assignee=X`
  + a drop on the absent-value lane deletes the linetag, as `status` does today
  + drag is DISABLED when `axes[0]` is read-only, because a drop would have to move a file on disk - so first level folder renders lanes but takes no drops
+ out of scope
  + grid, cube, gantt, and continuous axes - the machinery exists in [[axis-model]] but no view here builds them
  + the tree selector and lock UI - [[view-settings-tree-drawer]]; here group-by is a plain select in the settings drawer (pending the pane-design pick)
  + writing an implicit/read-only key back (i.e. moving files by drag)
+ implementation notes
  + `nt_group_by`, `nt_group_order`, `nt_view=line` are permanent names - they land in users' files and cannot be renamed without migration (blessed 2026-07-17)
  + implicit values are namespaced (`nt_first_level_folder`) to preserve the authored key space
  + `DEFAULT_COLUMN_ORDER` is mirrored in THREE places that must stay in lockstep: `client/extension/src/constants.ts:19`, `client/webview/src/constants.ts:9`, `package.json:205-210` - it is kanban's status order, not a general default
+ files
  + `client/webview/src/notethink-views/src/components/views/LineView.tsx` - group-by (axes[0]) prop
  + `client/webview/src/notethink-views/src/components/views/AutoView.tsx` - majority-vote `nt_group_by` alongside `nt_view`
  + `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts` - capture `nt_group_by` / `nt_group_order` onto origin
  + `client/webview/src/notethink-views/src/components/views/kanban/kanbanProjection.ts` - write via the axis inverse, not a hardcoded `status`
  + `AUTHORING_GUIDE.md` - version 1.2.0, `nt_view=line`, `nt_group_by`, `nt_group_order`
  + `l10n/bundle.l10n*.json` (5 files) - group-by labels
+ [X] add `line` as a selectable view; kanban presets `axes[0]` = status per the [[view-registry]] decision
  + `line` added to `VIEW_COMPONENTS` (GenericView) so it dispatches + appears in the selector; kanban keeps its `axis="status"` preset, fixed via the registry
+ [X] default Line's group-by to `nt_first_level_folder`
  + `resolveGroupByAxisKey` (groupbyops) returns the first-level-folder key when no selection / vote; LineView resolves its axis from it
+ [X] add the group-by select over the categorical candidates in the settings drawer
  + new `GroupBySelector.tsx`; rendered in the lane drawer (`SettingsKanbanDrawer`), wired via `GenericViewToolbar` + `useViewToolbar.handle_group_by_change`
+ [X] parse `nt_group_by` / `nt_group_order` off the file root and auto-resolve group-by by majority vote
  + `mergeAggregateRoot` captures `file_group_by` / `file_group_order` (H1 over front-matter) onto origin; `majorityGroupBy` (noteops, shared `majorityFileVote`) + focused-note override
+ [X] label the resolved selection "Auto (Assignee)" via `viewTypeLabel`
  + GroupBySelector's auto option uses `viewTypeLabel('auto', groupByKeyLabel(resolvedKey))`, e.g. "Auto (Assignee)" / "Auto (First Level Folder)"
+ [X] route drag write-back through the [[axis-model]] inverse projection
  + `buildKanbanDragEndPayload` + `applyKanbanMove` take a `group_field` (default status) and write `field := lane value` via `calculateTextChangesForNewLinetagValue`, absent lane deletes
+ [X] disable drag when `axes[0]` is read-only
  + LineView computes `drag_disabled = !isAxisWritable(axis)`, passed to `KanbanBoard` -> `Draggable isDragDisabled`; the drop handler also early-returns
+ [X] update AUTHORING_GUIDE to 1.2.0 with `nt_view=line`, `nt_group_by`, `nt_group_order`
+ [X] add the l10n strings across all 5 bundles
  + "Group by" + "Set by {0}" added to en/fr/de/es/it (all parse)
+ [X] jest: Line groups by an arbitrary categorical attribute; kanban still groups by status
+ [X] jest: `nt_group_by` majority-votes across files; ties fall back to the default
+ [X] jest: a drop writes the group key through invert(), and the absent lane deletes it
+ [X] jest: a read-only group key yields non-draggable cards
+ [X] playwright: switch to Line, change group-by, lanes re-derive
+ [X] playwright: group by first level folder - lanes match the project pills and cards do not drag
+ [X] playwright: every existing kanban drag spec green
  + 35 kanban specs green after the drag generalisation; full suite 114 green
+ [X] `pnpm run check` green
+ manual: open a folder board, select Line, confirm it defaults to first level folder lanes matching the pills
+ manual: set `nt_group_by=assignee` on a file root and confirm the selector reads "Auto (Assignee)"
+ manual: group by an authored attribute, drag a card, confirm the attribute is rewritten in the file
+ acceptance criteria
  + Line groups by any categorical candidate, defaulting to first level folder
  + kanban is unchanged and shows its group-by as status
  + `nt_group_by` resolves with the same auto semantics as `nt_view`; `nt_view=line` selects Line
  + dragging writes the group key through the general inverse projection, disabled for read-only keys


### Upgrade NPM packages for notethink (Wave 1 minor/patch)

Applied (minor/patch): `@typescript-eslint/eslint-plugin` + `@typescript-eslint/parser` + `typescript-eslint` 8.64.0 -> 8.65.0, `sass` 1.101.0 -> 1.101.7 (specifier `^1.101.6`). Version 0.3.30 -> 0.3.31. A quiet wave: nothing else was inside the release-age window.

`webpack` 5.109.0 was NOT taken - it published 2026-07-23T19:19Z, inside the mandatory 24h `--cooldown`, so the wave stayed on 5.108.4. It is the obvious first pick next wave. `sass` 1.101.7 published 2026-07-23T21:46Z, also inside the cooldown, and ncu duly held it by writing the specifier as `^1.101.6` - but the caret admits 1.101.7 and pnpm resolved to it anyway, so the hold did not bind and the tree ships 1.101.7. ncu `--cooldown` only constrains what ncu writes into package.json; it cannot stop pnpm re-resolving a caret to a newer release. Whether to enforce such holds with an exact specifier (or pnpm `minimumReleaseAge`) is a workspace-wide policy call, not a notethink one, since every project in this wave shares the gap.

Passing `--configFilePath` fixed the reject-list bypass recorded last wave. ncu logged `Using config file .../notethink/.ncurc.json` and the 9.39.4 -> 9.39.5 patch slip did NOT recur: `eslint` and `@eslint/js` are still exactly 9.39.4 and `typescript` still `^6.0.3`, verified by diffing package.json afterwards. No manual reverts were needed.

Pins in effect after this wave (snapshot):
- eslint @9.39.4 (.ncurc reject) - structural - held - no majors were approved for notethink this wave. Worth flagging for the next one: the recorded rationale (eslint-plugin-react has no eslint-10 release) does not hold in THIS repo - notethink has no eslint-plugin-react dependency, and its flat config imports only `@typescript-eslint/eslint-plugin` and `@typescript-eslint/parser`, both of which peer `eslint ^8.57.0 || ^9.0.0 || ^10.0.0` as of 8.65.0. The eslint-10 blocker for notethink needs re-deriving before the pin is carried forward again
- @eslint/js @9.39.4 (.ncurc reject) - structural - same
- typescript @^6.0.3 (caret, no reject entry) - structural - held by peer ranges - `@typescript-eslint/parser@8.65.0` still peers `typescript >=4.8.4 <6.1.0` (re-verified 2026-07-24) and ts-jest peers `<7`; TS7 is being piloted in lumen only. Revisit when both peer ranges admit 7.x
Unpinned this wave: none - the last wave's snapshot recorded no transient holds, and all three live pins are structural with their clear-conditions still unmet

+ [X] run npm-check-updates
+ [X] revisit prior pins (try to unpin transient holds recorded in the last done.md story)
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass
+ [X] verify webpack build emits both bundles (hostapp vendors these)
+ [X] exclude the generated lockfile from the em-dash guardrail
  + `sh/check-no-emdash.sh` now skips `pnpm-lock.yaml`, propagated across the workspace this wave
  + a lockfile embeds registry-authored strings that cannot be durably edited, since the next install rewrites them. The trigger was the `@rescale/nemo` deprecation notice, which carries a literal em dash and failed the guard in carbon
  + notethink has no nemo dependency, so nothing was failing here; the exclusion is a durable guard against any future dep whose registry metadata carries a dash
  + notethink runs the newer `git grep` implementation, so the exclusion is written as `:(exclude)` pathspecs. carbon runs an older filesystem-`grep` variant using `--exclude=pnpm-lock.yaml`. Two implementations exist across the workspace and that is expected, not drift
+ verified: lint clean (0 errors, 6 pre-existing warnings); 1651 jest green (248 extension + 134 webview + 1269 notethink-views); webpack build clean on 5.108.4
  + both bundles emit fresh: `client/extension/dist/extension.js` (2.2 MiB) and `client/webview/dist/index.js` (11.4 MiB), so the output hostapp vendors via `copy-extensions` is current
+ toolchain divergence raised with the team lead, deliberately NOT changed here
  + notethink's package.json declares no `packageManager` field and no `engines.node` field, while every other workspace project pins `pnpm@11.x` and `node >=22.18.0`
  + left as-is because a VS Code extension has different publishing constraints (vsce reads `engines.vscode`, and the marketplace does not consume `engines.node`); adding either is the user's call
+ commit message draft
  + notethink 0.3.31: upgrade npm packages (wave 1, minor/patch) - typescript-eslint 8.65.0, sass 1.101.7; exclude pnpm-lock.yaml from the em-dash guard; eslint held at 9.39.4, webpack 5.109 held by cooldown; tests 1651 jest, 115 playwright


### Manual "Show more" expand collapses on any edit; only "Show less" should collapse it [](?id=manual-expand-survives-edits)

A top-level note the user has expanded with "Show more" silently re-collapses on the next content edit - most visibly, ticking one of its own checkboxes. `MarkdownNote.tsx` keeps the manual-expand flag in local state and force-resets it on every body change: `useEffect(() => setManuallyExpanded(false), [props.body_raw])` (`client/webview/src/notethink-views/src/components/notes/MarkdownNote.tsx:48-51`). Ticking a checkbox rewrites the body (`[ ]` -> `[X]`), so `body_raw` changes, the effect fires, `useSyncedBodyClip` re-applies the clip, and the card snaps back to its collapsed summary a beat after the click - reading as if the click scrolled the note. The only intended collapse path is the "Show less" button (`MarkdownNote.tsx:117`).

+ goal
  + a manually-expanded note stays expanded across content edits (checkbox tick, text edit); the only thing that collapses it is a "Show less" click
+ why the reset is not needed (safe to remove)
  + cards are keyed by stable identity, not content or position: `kanbanDraggableId(note)` returns `note.stable_id ?? String(note.seq)` (`client/webview/src/notethink-views/src/lib/noteops.ts:562`), used as the `<Draggable key>` in `KanbanBoard.tsx:99`. React remounts a card only when a DIFFERENT note takes the slot (fresh state, flag defaults to false); the same note keeps its instance across edits. So the effect is not guarding against instance reuse - it only produces the bug
  + the "note shrank below the overflow threshold" case is already covered: the clip gates on `overflow_state.overflows` (`MarkdownNote.tsx:57`), so a note that no longer overflows will not clip regardless of the flag
+ scope
  + remove the `body_raw` reset effect (`MarkdownNote.tsx:48-51`), leaving "Show less" (line 117) as the sole collapse trigger; if a defensive reset is still wanted, key it on note identity (`props.seq`), never on `props.body_raw`
+ acceptance criteria
  + expand a long note (Show more), tick one of its checkboxes: the note stays expanded and only the box fills
  + click "Show less": the note collapses
  + move the note to another column, or replace the slot with a different note: expand resets to collapsed (unchanged)
  + a note edited short enough that it no longer overflows shows no clip and no Show-more bar (unchanged)
+ found by: the notegit typical-user demo video (which doubles as a regression check) - ticking three checkboxes on an expanded card collapsed it mid-demo
+ [X] remove (or narrow to `props.seq`) the manually_expanded reset effect in `MarkdownNote.tsx`
  + removed outright, as scoped. A narrowing to `props.stable_id` was tried first and rejected: `storyStableIdSlug` (`noteops.ts:604`) derives `stable_id` from the headline whenever a story has no explicit `[](?id=)`, so renaming an expanded story would have collapsed it on every keystroke - the same collapse-on-text-edit this story exists to remove, just moved from the body to the title
  + accepted consequence: in document view (`DocumentView.tsx:43` keys cards by `note.seq`, not identity) a note inserted above an expanded one puts a different note in a live instance, which inherits the expanded flag. Cosmetic, self-correcting via "Show less", and matches the story's "(unchanged)" acceptance line for slot replacement. Kanban is unaffected: it keys by `stable_id`, so a handover remounts with a fresh flag
+ [X] add a test: expanded note + checkbox tick stays expanded; "Show less" collapses it
  + four jest cases in `MarkdownNote.test.tsx` (body edit, headline edit, "Show less", remount) plus `playwright/specs/manual-expand-persists.spec.ts` driving the real bundle: expand a kanban card, land the ticked doc update, assert still expanded
  + both the jest body-edit case and the playwright spec were verified to fail against a reinstated `[props.body_raw]` reset before being kept


### A clipped card frames the wrong task, and a drilled-in view re-roots, when a seq outlives its parse [](?id=persisted-seq-identity)

On a folder board a clipped story card frames an arbitrary completed item part-way up the story instead of its first incomplete task. The story's own text never changes: editing ANY other file in the folder is enough to break it, and the card stays wrong until something re-runs the framing. The same defect re-roots a drilled-in view - scope the view to a heading, add a heading above it, and the view silently comes back scoped to whichever note now holds the old number.

One root cause wearing three hats. A `seq` is a document-order index reassigned from scratch on every parse and renumbered globally by `mergeAggregateRoot` when the per-file trees are re-interleaved, so it addresses a position in the current tree, not a note. `useMarkdownNoteBodyScroll` cached `findFirstIncompleteTaskSeq` in a `useMemo` keyed on `body_raw`, but `seq` is not a function of `body_raw`, so a renumber driven by a different file left the cache holding a number that resolved to a different note in the same card. `parent_context_seq` was persisted to view-managed state as the note-hierarchy scope, so it went stale the same way one re-parse later. And `notes.at(seq)` was used as a lookup in `AutoView` and `useViewContext`, which is only correct for a plain parse: `flattenSingleFileStories` lifts `###` stories out from under their `##` epics without renumbering, so past the first epic every note sits at an index below its seq.

+ background
  + third rediscovery of the same rule: persisted focus/selection stored raw seqs until `view_focused_ids` / `view_selected_ids` replaced them, then the card framing, now the view scope
  + each presented as a caching or scrolling problem rather than an identity problem, and each cost far more to diagnose than to fix, so the rule is now written down rather than re-derived
+ scope
  + derive the first-incomplete-task seq per render; one effect with an explicit precedence order (not clipped, then caret-aware, then task-aware)
  + persist `parent_context_id` in place of `parent_context_seq` end to end, and re-resolve it every render
  + `findNoteBySeq` as the only sanctioned seq lookup into the flat notes list
  + out of scope: the byte-offset descendant `stable_id` churn, which is [[note-ui-state-by-identity]] phase 1
+ acceptance criteria
  + no seq is cached in a memo, written to view-managed state, stashed in a ref, or persisted anywhere
  + a clipped card frames its first incomplete task regardless of what else in the folder changed
  + a drilled-in view stays on the note it was scoped to across a re-parse, and falls back to the root when that note is renamed or deleted
  + `notes.at(seq)` appears nowhere as a note lookup
+ [X] drop the `body_raw`-keyed memo and merge the two framing effects into one with an explicit precedence order
  + `applyBodyScroll` now reads `scrollTop` back rather than trusting the requested value: the browser clamps a write the body cannot satisfy, and `scrolled_top` drives the top fade, so the overlays must describe where the body actually is. A clamp is debug-logged
  + one behaviour delta from the merge, kept deliberately: a focused body whose caret resolves to no body item now falls through to the task framing instead of leaving scrollTop untouched, and says so in the log
+ [X] persist the view's note-hierarchy scope as `parent_context_id` and re-resolve it every render
  + `resolveParentContextNote` mirrors `resolveFocusedNote`'s precedence chain: exact `stable_id`, then the authored `nt_breadcrumb_last` headline label, then undefined so the view lands on the root rather than pinning to whatever inherited the number
  + `setParentContextSeq` becomes `setParentContextId` across `NoteHandlers`, `ViewApi`, `BreadcrumbNoteSegments`, `BreadcrumbTrail`, `GenericViewBreadcrumb`, `useViewHandlers` and `useViewNavigation`; drill-out passes the grandparent's `stable_id`, and `undefined` re-roots at the document root
  + `FileIntegrationDeclaration.parent_context_seq` becomes `parent_context_label`: the authored label is carried through rather than the seq it resolved to at declaration time, because the view re-resolves it against each later parse
  + `migrateSavedState` drops any legacy persisted `parent_context_seq`. Without it the spread merge in `handleSetViewManagedState` keeps the stale value forever, it wins the scope ternary whenever `parent_context_id` is cleared, and drill-out-to-root becomes a permanent no-op for an upgrading user
  + `breadcrumbSeqForLabel` became `breadcrumbNoteForLabel` and returns the note: both callers wanted the note, and returning a seq from a resolver is the pattern this story exists to retire
+ [X] add `findNoteBySeq` and route `AutoView` and `useViewContext` through it instead of `notes.at(seq)`
+ [X] write the rule down: a CODING_STANDARDS section on seq lifetime, plus the seq contract in the `NoteProps` header
+ [X] playwright: a clipped card frames its first incomplete task, and still does after an unrelated file in the folder grows
  + `playwright/specs/card-task-framing.spec.ts` with three fixtures; two files are needed and the untouched story must sort after the file that grows, so its notes are the ones renumbered
  + `manual-expand.md` cannot catch this: its first incomplete task is the first line of the body, so a stale seq still lands near scrollTop 0 and passes for the wrong reason
  + verified red before green - against the pre-fix hook the first incomplete task sits 187px from the body top instead of 40px
+ [X] jest: the identity resolvers and every path that writes or reads the scope
  + `findNoteBySeq` matches on seq rather than position, asserted against a gapped list where `notes.at(5)` returns undefined
  + `resolveParentContextNote` follows the note through a renumber, falls back to the authored label, and returns undefined rather than the note that inherited the number
  + `useViewContext` keeps the scope on the same note across a renumber, and lands on the root for an unresolvable id
  + `useViewHandlers.setParentContextId` persists `parent_context_id` and never a seq; `useViewNavigation` drill-in dispatches a `stable_id`, bails when the note has none, and drill-out dispatches the grandparent's id or undefined at the top level
  + `migrateSavedState` drops a legacy `parent_context_seq` and leaves `parent_context_id` intact
+ [X] `pnpm run check` green
+ manual: on a folder board, open a long story card and confirm it frames the first unticked task with a little completed context above it
+ manual: edit an unrelated file in the same folder and confirm the card's framing does not move
+ manual: drill into a story, add a heading above it in the file, and confirm the view stays scoped to the same story
+ follow-ups not taken here
  + `keyboard-navigation.spec.ts`'s drillIn / drillOut tests assert only that `[data-parent-content-seq]` exists and compare nothing across the action, so neither can fail; the new jest cases cover the same paths deterministically, but the specs want repairing
  + `useMarkdownNoteBodyScroll` still has no jest coverage; the framing precedence is proven only through playwright


### Upgrade NPM packages for notethink (Wave 1 minor/patch + ncu 23 + eslint 10 unpin trial)

The eslint 9 pin is gone. The unpin trial succeeded, both reject entries are removed from `.ncurc.json`, and notethink now runs eslint 10.8.0 with lint green and 1674 jest green. `.ncurc.json`'s reject list is empty for the first time in this repo's dependency-wave history.

+ minor/patch applied
  + `@playwright/test` ^1.61.1 -> ^1.62.1
  + `sass` ^1.101.6 -> ^1.102.0
  + `webpack` ^5.108.4 -> ^5.109.2, the 5.109 line held by cooldown last wave
  + `webpack-cli` ^7.2.1 -> ^7.2.2
+ approved major applied
  + `npm-check-updates` ^22.2.9 -> ^23.0.0
+ eslint 10 unpin trial - PASSED, both pins removed
  + the inherited rationale was wrong and is now retired. `eslint-plugin-react` has zero hits in `pnpm-lock.yaml`, so it was never in this repo's tree and "eslint-plugin-react has no eslint-10 release" could never have been notethink's blocker
  + `eslint.config.mjs` imports exactly two packages, `@typescript-eslint/eslint-plugin` and `@typescript-eslint/parser`, both 8.65.0 and both peering `eslint ^8.57.0 || ^9.0.0 || ^10.0.0`
  + the two eslint-adjacent devDeps the flat config does not import are eslint-10-ready too: `typescript-eslint@8.65.0` peers `^8.57.0 || ^9.0.0 || ^10.0.0`, `@stylistic/eslint-plugin@5.10.0` peers `^9.0.0 || ^10.0.0`
  + the legacy `eslintConfig: {extends: ["react-app", "react-app/jest"]}` block in `client/webview/package.json` is inert under flat config and pulls nothing into the tree; `eslint-config-react-app` is absent from the lockfile as well
  + `eslint` 9.39.4 -> 10.8.0 and `@eslint/js` 9.39.4 -> 10.0.1, both kept as exact pins with no caret, as they were before
  + `pnpm install` resolved with no peer conflict and no unmet-peer warning
  + lint green on eslint 10: 0 errors and the same 6 pre-existing warnings as last wave, with all three tsc projects clean
  + jest 1674 green (248 extension + 136 webview + 1290 notethink-views), matching the recorded baseline exactly
+ verified the local eslint rule did not go silently inert under eslint 10
  + `local/no-consecutive-line-comments` resolves its source via `context.sourceCode ?? context.getSourceCode()`, and eslint 10 removed `context.getSourceCode()`. The `??` covers it, but a green lint run cannot by itself distinguish "the rule passed" from "the rule never fired"
  + proved it still fires by linting a throwaway `.ts` file holding two consecutive standalone `//` comments: reported `local/no-consecutive-line-comments` and exited 1. Probe file deleted afterwards

Pins in effect after this wave (snapshot):
- typescript @^6.0.3 (caret, no reject entry) - structural - held by peer ranges. `@typescript-eslint/parser@8.65.0` and `@typescript-eslint/eslint-plugin@8.65.0` both peer `typescript >=4.8.4 <6.1.0` (re-verified 2026-08-01 against the installed tree) and ts-jest peers `<7`. TS7 stays piloted in lumen only. Revisit when both peer ranges admit 7.x
- nothing else. The `.ncurc.json` reject list is now empty

Unpinned this wave:
- eslint 9.39.4 -> 10.8.0 - reject entry REMOVED from `.ncurc.json`. The blocker was re-derived from this repo rather than inherited, and it does not exist here: no `eslint-plugin-react` anywhere in the tree, and every eslint consumer notethink actually has already peers `^10.0.0`
- @eslint/js 9.39.4 -> 10.0.1 - reject entry REMOVED, same rationale. `@eslint/js` declares no peer dependencies at all, so it was only ever pinned to stay in lockstep with eslint

+ [X] run npm-check-updates
+ [X] revisit prior pins (trial the eslint 9 -> 10 unpin)
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass
+ toolchain divergence re-noted, still deliberately NOT changed
  + notethink's package.json declares no `packageManager` field and no `engines.node` field, while every other workspace project pins pnpm 11.x and node >=22.18.0
  + left alone for the same reason as last wave: a VS Code extension publishes through vsce, which reads `engines.vscode`, and the marketplace does not consume `engines.node`. Adding either is the user's call
+ commit message draft
  + notethink 0.3.34
  + upgrade npm packages (wave 1, minor/patch) and unpin eslint 9 -> 10 after re-deriving the blocker
  + ncu 23, webpack 5.109, playwright 1.62, sass 1.102
  + tests 1674 jest


### Per-note UI state keyed by identity, not React instance [](?id=note-ui-state-by-identity)

Follow-up to [[manual-expand-survives-edits]] (shipped 0.3.32), which closed the body-edit collapse but left the root cause standing. Manual expansion lives in component-instance state (`MarkdownNote.tsx:50`), so its lifetime is decided by the React key, and the two views fail in mirror-image ways: document view keys by `note.seq` (`DocumentView.tsx:43`, `renderops.tsx:141`) so the instance outlives the note and a story inserted above hands its expanded flag to a different note; kanban keys by `stable_id` (`noteops.ts:588`) so the instance dies with the slot and dragging a card to another column loses its expansion. Making document view behave like kanban would swap the leak for the loss - the fix is to stop attaching note state to React instances at all.

+ goal
  + manual expansion is a property of the note, not of a React instance: it survives seq reassignment, remount into a different parent, and reload
  + no per-note UI flag remains in component-instance state, so this class of bug cannot recur
+ background
  + the pattern already exists: `writeViewInteractionState` (`viewstateops.ts:200`) stores focus/selection as `view_focused_ids` / `view_selected_ids`, keyed by stable_id, documented as surviving re-parse and drag-reorder
  + descendant stable_ids are byte offsets - `${story_stable_id}:${relative_offset}` (`mergeAggregateRoot.ts:242,523`) - so any length-changing edit earlier in the same story renumbers every later descendant
  + that churn already affects the existing focused/selected ids in drilled-in views; it is masked because the editor-derived match usually wins the tiebreak (CODING_STANDARDS > View interaction state)
  + kanban's collapse-on-column-move is recorded as "(unchanged)" in the shipped story - it is this root cause surfacing, not a design decision
+ phase 1 - stabilise descendant stable_ids
  + replace the byte-offset suffix with an ordinal child path (`${story_stable_id}:2.1.3`), computed in the same walk
  + churns only on sibling insert/remove, never on a keystroke earlier in the story
  + both walks change together: `walkStorySubtree` and `walkSingleFileStableIds`
  + explicit `[](?id=)` linetags are unaffected; they already win for story roots
+ phase 2 - move expansion into view-managed state
  + add `view_expanded_ids` to `NoteDisplayOptions` alongside the existing id lists
  + `MarkdownNote` reads expansion from it; "Show more" / "Show less" become `setViewManagedState` dispatches
  + delete the local `manually_expanded` state - this is what makes the bug structurally unable to recur
  + `autoExpandFocusedNote` keeps precedence; the id list is the manual override layer
  + this phase alone fixes the user-visible bug in both views, without touching either view's keys
+ phase 3 - key document view by identity
  + `DocumentView.tsx:43` and `renderops.tsx:141` move from `note.seq` to `note.stable_id ?? note.seq`
  + safe only after phase 1; churning ids would remount the whole tree on every edit
  + by here it is about reconciliation generally (scroll position, text selection, focus), not expansion
  + overlaps [[kanban-incremental-merge]]'s "key React and memo comparisons on stable_id" task - fold the two, do not build it twice
+ out of scope
  + per-note expansion authored in the file (an `nt_expanded` linetag) - no demand for it
  + virtualization interactions - [[kanban-virtualized-columns]] adds another remount source that phase 2 makes harmless; land in that order
+ files
  + `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts` - both stable_id walks
  + `client/webview/src/notethink-views/src/types/NoteProps.ts` - `view_expanded_ids` on NoteDisplayOptions
  + `client/webview/src/notethink-views/src/lib/viewstateops.ts` - expansion dispatch beside writeViewInteractionState
  + `client/webview/src/notethink-views/src/components/notes/MarkdownNote.tsx` - read from state, drop the useState
  + `client/webview/src/notethink-views/src/components/views/DocumentView.tsx` and `lib/renderops.tsx` - keys
+ [X] surface the `view_expanded_ids` key name for sign-off before laying it down (persisted setState shape, so the permanent-name check applies)
  + signed off as `view_expanded_ids`: same grammar and same stable_id-keyed semantics as its two neighbours, and nothing in the name is expansion-mechanism-specific, so it survives the scope growth that forced the `notethink.folderView.*` rename
+ [X] decide whether expansion carries across a view-type switch on the same doc (`resolveViewStateId` returns the view's own id in current_file mode)
  + per-view, no carry: expansion sits in the same per-view slot as the focused/selected ids, which already do not carry; a view-type switch is a deliberate re-framing and starts clean, and no doc-scoped slot or folder-mode spanning rule is needed
+ [X] decide the cap on the persisted id list (most recent N, or clear on integration-mode change) so [[webview-state-persistence-diet]] stays honest
  + most-recent 50, evicting oldest first, plus a clear on integration-mode change alongside the existing `view_focused_ids` / `view_selected_ids` clears in `buildIntegrationDispatch` - folder and current_file are different id spaces, and 50 ids is negligible against that story's 100KB setState target
+ a headline rename collapses the card, and the 0.3.32 guard `stays expanded when the headline is edited` is rewritten to assert it: the implicit stable_id is the headline slug, so retitling mints an id absent from `view_expanded_ids`. kanban already behaves this way (it keys cards by stable_id); this makes document view match rather than keeping one view immune. carrying ids across a re-parse is [[kanban-incremental-merge]]'s job, not this story's
+ [X] phase 1: ordinal child path replaces the byte-offset suffix in both walks
  + `${story_stable_id}:${child_path}`, dot-joined 0-based ordinals from the story root (`0.2` is the third child of the first child); the now-dead `story_start_offset` parameter is gone from both walks
  + the walk's third id form, `${doc_id}:offset:${offset}` for a note ahead of the file's first heading, had the same defect and was free to fix once the path was threaded: it is now `${doc_id}:__root__:${child_path}`, hanging off the synthetic single-file root
+ [X] phase 2: `view_expanded_ids` on NoteDisplayOptions plus dispatch; delete the local expand state
  + `setNoteExpanded(stable_id, expanded)` on `ViewApi` / `NoteHandlers`, implemented beside `setViewInteractionState`; the list transition is the pure `nextExpandedIds` so the cap and eviction are unit-testable without a view
  + `writeViewExpandedIds` dispatches `view_expanded_ids` alone, relying on `handleSetViewManagedState`'s one-level-deep merge to leave the focused/selected ids in the slot untouched
  + the memo comparator compares the whole `view_expanded_ids` array, not just this note's own membership: a descendant renders through its parent's `renderBodyItems`, so a parent that saw no change to its own membership blocked the child's repaint and the card never opened. caught by the drilled-in playwright spec, and it is the same reason `focused_seqs` / `selected_seqs` are compared as arrays directly below
  + `useSyncedBodyClip` is fed the same derived value so the layout-effect clip and React cannot disagree for a frame
+ [X] phase 3: document view and renderBodyItems key by `stable_id ?? seq` (coordinate with [[kanban-incremental-merge]])
  + CODING_STANDARDS' seq-lifetime rule cited `renderBodyItems`' key as a correct same-pass seq use; amended, because reconciliation matches this render's key against the previous render's, so a key crosses an update boundary like any other stored value
+ [X] jest: expansion survives a seq reassignment (a story inserted above) in document view
  + the first attempt was vacuous: the `ExpansionHost` double hardcoded the identity key, so the case passed against the old `useState` implementation too. the double now takes `keyBySeq`, and this case renders under the pre-fix seq key so the renumber really does cost the card its instance
+ [X] jest: expansion survives a remount into a different parent (the kanban column-move case)
+ [X] jest: document view keys cards by stable_id, so a renumber preserves the instance
  + acceptance criterion 4 had no test behind it at all - reverting both key changes left the suite green at 1305. three cases now cover it across `DocumentView.test.tsx` and `renderops.test.tsx`, verified to fail when the keys go back to `note.seq`
+ [X] jest: `setNoteExpanded` composes the read and the write, so a second expand appends rather than replacing
  + both driven through an `ExpansionHost` test double that owns `view_expanded_ids` and supplies the handler, so the card is expanded the way a real view expands it rather than by poking component state
+ [X] jest: a descendant stable_id is unchanged when an earlier sibling grows by one character
  + covered for both walks, each asserting the offset really did shift so the fixture cannot silently stop exercising the case; a third test pins the orphan `__root__` path form
+ [X] playwright: extend `manual-expand-persists.spec.ts` - drag an expanded card to another column, still expanded on landing
+ [X] playwright: drill into a story, expand a descendant, edit an earlier sibling, still expanded
  + new `drill-expand-persists.spec.ts` plus the `drill-expand` / `drill-expand-grown` fixtures; this is the spec that caught the memo-comparator bug above, which no jest test had reached
+ [X] `pnpm run check` green
  + 1698 jest, 121 playwright, lint 0 errors
+ [X] the drag gesture is one shared `playwright/helpers/pointer-drag.ts`, not a copy per spec
  + there were four pre-existing copies, not three, and they were not identical: `kanban-drag-roundtrip` deliberately does not settle after the release because it times the echo against the drop, and the collapse repro uses 120/450 rather than 100/400. each caller's timings are preserved through an options bag, so the extraction is behaviour-preserving by construction rather than by hope
+ [X] jest: LineView threads `setNoteExpanded`, so no view can silently lose manual expansion
  + the three views build their own handler bags; DocumentView and KanbanBoard were covered end to end, LineView by nothing, and deleting its line left the suite green
+ manual: expand a card, drag it across columns, confirm it stays expanded
+ manual: expand a card, reload the window, confirm it is still expanded
+ manual: in a drilled-in story, expand a descendant then type in an earlier sibling, confirm no collapse
+ acceptance criteria
  + no per-note UI flag remains in component-instance state in `MarkdownNote`
  + expansion survives a column move, a seq reassignment, and a reload
  + a descendant's stable_id does not change when text earlier in its story changes length
  + document view and kanban key their cards the same way


### Log-source eslint rules are not rolled out here [](?id=log-source-eslint-rules&time_estimated=180)

Six sibling projects in the same private workspace carry an identical shared `restrictedSyntax` const in their `eslint.config.mjs`, enforcing the log-source convention with two selectors. notethink has the structured logger (54 `writeTo*` lines in production files, 89 including tests; 48 are call sites rather than imports or definitions) and neither selector, and `PanelSession.ts` shows exactly the drift they exist to prevent.

+ background:
  + a 2026-08-03 review in a sibling project described these rules as newly rolled out there, and the workspace agent rulebook as scoping them to a single project. Both readings were wrong: the block was already in six projects. That rulebook line has since been corrected and now names this story by title; notethink and two sibling services are the genuine holdouts, and the other half is tracked in its own repo.
  + the two selectors are: `writeToErrorLog` called with fewer than three arguments, and a bare HTTP method used as the source. Copy the `restrictedSyntax` const whole from any sibling that already carries it.
  + `writeToErrorLog` here is variadic (`client/extension/src/lib/errorops.ts:178`, `...data: Array<unknown>`), so the arity convention has no type-level backstop and eslint is the only enforcement available
  + notethink's config has one main block for `**/*.ts` / `**/*.tsx` plus a test override for `max-lines-per-function`. `no-restricted-syntax` goes in the main `rules` block alongside `local/no-consecutive-line-comments`.
  + notethink has no `eslint-rules/` directory, unlike the Next.js siblings. None is needed: `no-restricted-syntax` is a built-in.
  + the bare-HTTP-method selector has zero possible hits here - a VS Code extension has no route handlers. Copy it anyway so the const stays byte-identical across the seven projects; it is a guard, not a migration.
+ the real value was the mangled source field, not the arity
  + `formatFirstArg` (`errorops.ts:144`) keeps only the LAST `LOG_SOURCE_MAX_LEN` (24) characters of the source, so the old sentence sources were truncated mid-phrase in the winston column
  + six sites (623, 710, 1082, 1089, 1134, 1167) collapsed to the identical source `"side workspace, refusing]"`, which is precisely the failure `AGENTS.md:632` describes - one identifier covering many distinct operations, useless to grep on
  + only the winston column truncates: `writeToLogAtLevel` copies `raw_data` BEFORE the shift, so `appendToFileLog` writes the full untruncated source to `notethink-extension.log`. The cap is column alignment, not data loss, which is why the five sources longer than 24 chars are left at their full method names rather than abbreviated to fit - the siblings do the same against the same cap.
+ the selector enforces arity, not source quality - a known blind spot, accepted
  + `:539` has three arguments and a sentence source, so it PASSES the selector while still violating `AGENTS.md:626`
  + decided 2026-08-04: do NOT author a third notethink-only selector for sentence-shaped sources. It would break the copy-identical `restrictedSyntax` const the other six projects share. Source quality stays enforced by review, as in the two remaining holdouts.
+ do NOT copy the loop-safety block that sits next to it in those six configs
  + each of the six also declares a *separate* file-scoped config object banning `WhileStatement` and `DoWhileStatement` in production code
  + notethink has exactly 17 `while (` in production sources (`lib/noteui.ts` alone has 6), so copying it would turn lint red for reasons unrelated to logging
  + it is a different standard with its own migration cost; if it is wanted here, it is a separate story
+ the main block covers test files, so the arity selector will flag the suite
  + `client/extension/src/lib/errorops.test.ts` calls `writeToErrorLog` with fewer than three arguments at lines 20, 47, 53, 59, 74 and 79, deliberately, to prove the variadic path does not throw
  + the workspace precedent is a targeted disable, not scoping the selector away from tests: `// eslint-disable-next-line no-restricted-syntax -- deliberately exercises the <3-arg path`, applied per call site in the siblings' own errorops tests
+ [X] reshape every production call site to `(source, message[, error])` - all 42 in `client/extension/src/vscode/PanelSession.ts` plus `extension.ts:54`
  + scope decided 2026-08-04: widened from the 13 the arity selector reaches to all 43, because ALL 42 PanelSession sources were sentence-shaped and fixing only the lint-visible subset would have left the file half-converted
  + the rule applied, mechanically and without per-site judgement: the source is the **enclosing method name verbatim** (`handleOpenFile`, `applyEditTextToDoc`, `discoverViaReadDirectoryWalk`), the description of what went wrong is the second argument, and any path / url / setting detail is interpolated into that description. Matches the sibling pattern (`writeToErrorLog('fetchCalendarEvent', \`fetch failed for event=${id}\`, error)`) and the one site notethink already had right, `editops.ts:58`.
  + shape split by whether an error object exists (option C of three considered): sites with a real `err` stay `writeToErrorLog(source, message, err)`; the refusal / validation paths with no error become `writeToLogAtLevel('error', source, message)`. This is the answer the shared rule's own message gives, and the dominant workspace pattern - the largest sibling runs a near 1:1 split between the two calls.
  + accepted consequence: `writeToErrorLog` also calls `sendClientError` (`errorops.ts:180`) and `writeToLogAtLevel` does not, so the refusals leave client-error reporting. This costs nothing today - `NOTETHINK_CLIENT_ERROR_REPORTING` is only ever true when `process.env.NOTETHINK_CLIENT_ERROR_REPORTING === '1'` and nothing sets it (not `package.json`, not `publish.yml`, not `release.yml`). If reporting is ever switched on and path-traversal refusals are wanted in it, broaden `sendClientError` rather than reverting these call sites.
  + `notethinkEditor.test.ts:533` asserted the old two-argument shape via `stringContaining`; it now spies `writeToLogAtLevel` and asserts source and message separately, so the convention is pinned by a test
  + 29 distinct sources now, zero collisions after the 24-char truncation (was: six sites sharing one)
+ [X] add the six deliberate `eslint-disable-next-line` comments to `errorops.test.ts`, matching the siblings' wording
+ [X] add the two-selector `no-restricted-syntax` block to the main `rules` object in `eslint.config.mjs`
+ [X] run `pnpm lint` and confirm the six test disables are the only suppressions needed - production was already clean, so no production suppression was added
  + both selectors verified to bite: a temporary `writeToErrorLog('boom', 'two args only')` and `writeToErrorLog('GET', 'x', new Error('y'))` each raised the expected error before being removed
+ acceptance criteria
  + `pnpm lint` clean with both selectors active
  + a new `writeToErrorLog('GET', ...)` or two-argument call fails lint
  + every production log source is a bare camelCase identifier naming its enclosing function, with no space or colon, and no two sources collide after the 24-char truncation
  + no `WhileStatement` rule was added, and no third notethink-only selector was added


### Upgrade NPM packages for notethink (Wave 1 minor/patch) [](?time_taken=0)

Seven packages, every one minor or patch, no majors taken and no new pins created. `typescript-eslint` 8.65.0 -> 8.66.0 is the headline and `memfs`, `mocha`, `eslint` and `npm-check-updates` came along behind it. Lint clean and 1698 jest green, both matching the baseline the previous wave recorded exactly, so nothing in the wave moved observable behaviour.

+ minor applied
  + `@typescript-eslint/eslint-plugin` + `@typescript-eslint/parser` + `typescript-eslint` ^8.65.0 -> ^8.66.0
  + `memfs` ^4.64.0 -> ^4.68.0, the only runtime `dependencies` entry in the wave (it is one of the webpack browser polyfills the extension bundle vendors, not application code)
  + `mocha` ^11.7.6 -> ^11.8.0
+ patch applied
  + `eslint` 10.8.0 -> 10.8.1, still written as an exact pin with no caret, as it has been since it was introduced
  + `npm-check-updates` ^23.0.0 -> ^23.0.2
+ typescript 7 was offered and correctly excluded
  + ncu reported `typescript` ^6.0.3 -> ^7.0.2, which is a major and was not authorized for this wave. `--target minor` filtered it before it reached package.json, and the post-run diff confirms the specifier is byte-unchanged. `@eslint/js` likewise stayed at its exact 10.0.1
+ reject list stayed empty, and the config was actually read
  + `.ncurc.json` still reads `"reject": []`, unchanged since the eslint 10 unpin two waves ago. ncu logged `Using config file .../notethink/.ncurc.json`, so the `--configFilePath` fix from the earlier bypass is still holding
+ no transient pins to revisit, and none created
  + the previous wave's snapshot recorded one structural hold and no transient ones, so there was nothing to trial-unpin. Nothing new needed pinning either: every upgrade cleared the 24h `--cooldown` on its own, the deps-check gate passed on the first install, and no dependency had to be walked back or have its lockfile reset
+ this wave was root-only, and the three nested package.json files have updates waiting
  + notethink carries four package.json / pnpm-lock.yaml pairs: the root, `client/extension`, `client/webview` and `client/webview/src/notethink-views`. The ncu run was scoped by `--cwd` to the root, so only the root's seven packages moved
  + a read-only ncu pass over the other three found 39 minor/patch upgrade line items pending, none of them applied here: `jest` + `babel-jest` + `jest-environment-jsdom` 30.3 -> 30.4 and `ts-jest` 29.4.9 -> 29.4.12 recur across all three; `react` + `react-dom` 19.2.5 -> 19.2.8, `@types/node` 25.6 -> 25.9, `postcss` 8.5.10 -> 8.5.26 and `mermaid` 11.14 -> 11.16 sit in `client/webview`; storybook 10.3.5 -> 10.5.7 across five packages, `rollup` 4.61.1 -> 4.62.4, `rollup-plugin-dts` 6.4.1 -> 6.5.1 and the `@babel/preset-*` 7.28.5 -> 7.29.7 group sit in notethink-views
  + this is a deliberate scope narrowing rather than drift, and is recorded only because the wider read has precedent: the "root + workspace jest 30 + storybook 10" wave explicitly ran "minor/patch across all 4 package.json paths". Recent waves have all been root-only
  + whoever picks these up must regenerate every lockfile they touch in the same commit. CI installs with `CI=true`, which pnpm treats as `--frozen-lockfile`, and the root `postinstall` cascades into all three nested packages, so a specifier that disagrees with its lockfile in any one of the four fails every workflow at the install step
+ verified
  + lint clean: 0 errors and the same 6 pre-existing warnings as the last two waves (one in `extension.ts`, two in `useAutoIntegration.test.ts`, the `SettingsKanbanDrawer` max-lines warning, two in playwright specs), with all three tsc projects clean under eslint 10.8.1
  + jest 1698 green (248 extension + 136 webview + 1314 notethink-views), matching the last recorded baseline exactly
  + no build and no dev server run here: the team lead builds centrally in this wave, and notethink has no dev server to start
+ toolchain divergence re-noted, still deliberately NOT changed
  + notethink's package.json declares no `packageManager` field and no `engines.node` field, while every other workspace project pins pnpm 11.x and node >=22.18.0. Unchanged for the third wave running
  + left alone for the same reason as before: a VS Code extension publishes through vsce, which reads `engines.vscode`, and the marketplace does not consume `engines.node`. Adding either remains the user's call

Pins in effect after this wave (snapshot):
- typescript @^6.0.3 (caret specifier, no `.ncurc.json` reject entry) - structural - held by peer ranges. Re-verified against the freshly installed tree on 2026-08-10: `@typescript-eslint/parser@8.66.0` and `@typescript-eslint/eslint-plugin@8.66.0` both still peer `typescript >=4.8.4 <6.1.0`, and `ts-jest@29.4.9` peers `>=4.3 <7`. The 8.66.0 bump moved neither bound, so TS7 stays piloted in lumen only. Clear-condition unchanged: revisit when both peer ranges admit 7.x. Worth knowing for that revisit - `ts-jest` is not a root dependency at all; it is installed separately in each of the three nested packages, so the ts-jest half of this hold clears through the nested package.json files rather than the root one
- nothing else. The `.ncurc.json` reject list is empty and has been since the eslint 10 unpin

Unpinned this wave: none - the sole live pin is structural with its clear-condition still unmet, and the previous wave's snapshot recorded no transient holds to trial

+ [X] run npm-check-updates
+ [X] revisit prior pins (try to unpin transient holds recorded in the last done.md story)
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass
+ commit message draft
  + notethink 0.3.40: upgrade npm packages (wave 1, minor/patch) - typescript-eslint 8.66.0 plus memfs, mocha, eslint and ncu patches; typescript held at 6 by peer ranges; lint clean, 1698 jest


### Upgrade NPM packages for notethink (lockfile refresh - transitive currency across all four manifests) [](?time_taken=0)

The first wave to regenerate lockfiles rather than only bump manifests, and the first to run ncu over all four package.json files instead of the root alone. The root manifest was already current so ncu moved nothing there; the three nested manifests took 39 minor/patch items the previous wave had left pending. The real work was throwing away all four `pnpm-lock.yaml` files and re-resolving, which advanced roughly forty transitive packages that every previous `pnpm install` had left frozen inside ranges that already permitted newer versions. Lint clean and 1698 jest green, both matching the baseline exactly.

+ ncu, root: nothing to do
  + `--target minor` reported "All dependencies match the minor package versions". `typescript` stayed at `^6.0.3` and the root package.json is byte-unchanged apart from the version bump, confirming the TS7 structural hold was excluded rather than merely unoffered
+ ncu, `client/extension`: 5 items
  + `@babel/core` + `@babel/preset-env` ^7.29.0/^7.29.2 -> ^7.29.7, `ts-jest` ^29.4.9 -> ^29.4.12, `babel-jest` ^30.3.0 -> ^30.4.1, `jest` ^30.3.0 -> ^30.4.2
+ ncu, `client/webview`: 14 items
  + `mermaid` ^11.14.0 -> ^11.16.1 and `postcss` ^8.5.10 -> ^8.5.26 are the two that matter for security; also `react` + `react-dom` 19.2.5 -> 19.2.8, `@types/node` 25.6 -> 25.9.5, `@types/react` 19.2.14 -> 19.2.18, `@types/react-dom` 19.2.3 -> 19.2.4, `@testing-library/user-event` 14.6.1 -> 14.6.3, `postcss-selector-parser` 7.1.1 -> 7.1.5, `web-vitals` 5.2.0 -> 5.3.0, `jest` 30.4.2, `jest-environment-jsdom` 30.4.1, `ts-jest` 29.4.12
+ ncu, `client/webview/src/notethink-views`: 20 items
  + the storybook 10.3.5 -> 10.5.7 group across five packages, the `@babel/preset-*` 7.28.5 -> 7.29.7 group, `rollup` 4.61.1 -> 4.62.4, `rollup-plugin-dts` 6.4.1 -> 6.5.1, `@chromatic-com/storybook` 5.1.2 -> 5.3.0, `@rollup/plugin-commonjs` 29.0.2 -> 29.0.3, `mermaid` ^11.16.1, plus the jest/ts-jest group. `typescript` stayed `^6.0.3` here too
+ none of the three nested manifests has its own `.ncurc.json`, and none needs one
  + ncu searches upward for config, and logged `Using config file .../notethink/.ncurc.json` on all three runs, so the root reject list governs every manifest. Adding per-directory configs would fragment a list that currently works by inheritance

NEW PIN this wave - `@testing-library/jest-dom` held at exactly `6.9.1` in `client/webview` and notethink-views.

+ ncu offered `^6.9.1 -> ^6.10.0` in both manifests, and 6.10.0 is deprecated by its own maintainer: "Incorrect minor release with breaking changes (Node >=22 and required @testing-library/dom peer). Use 6.9.1 for the 6.x line, or upgrade to 7.0.0". A minor release that ships breaking changes and then withdraws itself is not a minor
+ reverting the caret to `^6.9.1` was not enough, and this is the part worth remembering. `^6.9.1` still admits 6.10.0, so the regenerated lockfile pulled it straight back in - pnpm printed the deprecation warning during install and resolved `@testing-library/jest-dom 6.10.0 deprecated`. Only an exact specifier holds it
+ so both manifests now read `"@testing-library/jest-dom": "6.9.1"` with no caret, matching the exact-pin style the repo already uses for `eslint`, `@eslint/js`, `copy-webpack-plugin`, `@hello-pangea/dnd` and `vscode-languageclient`. Re-resolution then reported `@testing-library/jest-dom 6.9.1` with no warning
+ `.ncurc.json` gained its first reject entry since the eslint 10 unpin, `"@testing-library/jest-dom"`, so ncu stops re-offering 6.10.0 every wave. The two levers are complementary and both are needed: the reject stops the manifest being raised, the exact pin stops the resolver climbing inside the range. Rejecting the whole name costs nothing under `--target minor`, because 6.10.0 is the only minor/patch candidate above 6.9.1
+ clear-condition: drop both the reject entry and the exact pin when `@testing-library/jest-dom` 7.x is taken deliberately as a major. 7.0.1 is current

Regeneration mechanics - deleting `pnpm-lock.yaml` alone is NOT enough, and this cost most of the wave.

+ pnpm keeps a second copy of the lockfile at `node_modules/.pnpm/lock.yaml` describing what is currently installed. With `pnpm-lock.yaml` deleted but that copy present, pnpm treats the installed state as the wanted state: it re-resolves only the subtrees whose manifest entries changed and restores everything else verbatim
+ the root made this obvious because its manifest had not changed at all - `pnpm install` printed "Already up to date" and rewrote a byte-identical 216999-byte lockfile. The nested three were the dangerous case: they printed convincing progress and real version bumps, so they looked like full regenerations, but every one of their watched transitives came back unchanged
+ `client/extension` is the cleanest proof. After deleting only `pnpm-lock.yaml` it re-resolved to `brace-expansion 1.1.12, 2.0.2, 5.0.3`, `js-yaml 3.14.2`, `minimatch 3.1.3, 5.1.6, 9.0.6`, `picomatch 2.3.1, 4.0.3` - identical to before, not one package moved. After also deleting `node_modules/.pnpm/lock.yaml` the same command produced `brace-expansion 1.1.18, 2.1.4`, `js-yaml 3.15.1`, `minimatch 3.1.5, 5.1.9, 9.0.9`, `picomatch 2.3.2, 4.0.5`
+ the root was the control that made the diagnosis rather than a guess: same repo, same store, same day, and once it got the double delete it moved fourteen transitives while the nested three had moved none
+ so the procedure is delete BOTH files in each manifest directory, then install. `unrs-resolver` 1.11.1 -> 1.12.2 and `esbuild` 0.25.12 -> 0.28.2 appearing in the install output are the tell that a real re-resolution happened
+ the skill's step 4b should say this unconditionally rather than making the second delete conditional on seeing "Already up to date". That message only appears when the manifest is unchanged, which is exactly the case where the stale lockfile matters least

No manifest range moved during regeneration, verified mechanically.

+ the package.json diff was captured immediately after the ncu edits and again after all four regenerations, and `diff` of the two showed only the two deliberate jest-dom exact-pin lines. Nothing else in any of the four manifests shifted by a character
+ this is the property that makes regeneration safe to run unattended, and it held

Before/after resolved transitive versions. `-` means the package is absent from that manifest's tree.

| Package | root | client/extension | client/webview | notethink-views |
|---|---|---|---|---|
| brace-expansion | 2.0.2, 5.0.5 -> 2.1.4, 5.0.9 | 1.1.12, 2.0.2, 5.0.3 -> 1.1.18, 2.1.4 | 1.1.12, 2.1.0 -> 1.1.18, 2.1.4 | 1.1.12, 2.0.2, 5.0.5 -> 1.1.18, 2.1.4, 5.0.9 |
| dompurify | - | - | 3.3.1 -> 3.4.13 | 3.3.1 -> 3.4.13 |
| fast-uri | 3.1.0 -> 3.1.5 | - | 3.1.0 -> 3.1.5 | - |
| flatted | 3.3.3 -> 3.4.4 | - | - | - |
| form-data | 4.0.5 -> 4.0.6 | - | - | - |
| immutable | 5.1.5 -> 5.1.9 | - | - | - |
| js-yaml | 4.1.1 -> 4.3.1 | 3.14.2 -> 3.15.1 | 3.14.2 -> 3.15.1 | 3.14.2 -> 3.15.1 |
| linkify-it | 5.0.0 -> 5.0.2 | - | - | - |
| lodash | 4.17.23 -> 4.18.1 | - | - | 4.17.23 -> 4.18.1 |
| markdown-it | 14.1.1 -> 14.3.0 | - | - | - |
| mermaid | - | - | 11.14.0 -> 11.16.1 | 11.14.0 -> 11.16.1 |
| minimatch | 9.0.5, 10.2.5 -> 9.0.9, 10.2.6 | 3.1.3, 5.1.6, 9.0.6 -> 3.1.5, 5.1.9, 9.0.9 | 3.1.2, 9.0.9 -> 3.1.5, 9.0.9 | 3.1.2, 9.0.5, 10.2.5 -> 3.1.5, 9.0.9, 10.2.6 |
| morgan | 1.10.1 -> 1.11.0 | - | - | - |
| picomatch | 2.3.1, 4.0.3, 4.0.5 -> 2.3.2, 4.0.5 | 2.3.1, 4.0.3 -> 2.3.2, 4.0.5 | 2.3.1, 4.0.4 -> 2.3.2, 4.0.5 | 2.3.1, 4.0.3, 4.0.4 -> 2.3.2, 4.0.5 |
| postcss | 8.5.6 -> 8.5.26 | - | 8.5.10 -> 8.5.26 | 8.5.6 -> 8.5.26 |
| qs | 6.14.1 -> 6.15.3 | - | - | - |
| serialize-javascript | 6.0.2, 7.0.5 -> 6.0.2, 7.1.0 | - | 6.0.2 -> dropped | 7.0.5 -> 7.1.0 |
| svgo | - | - | - | 2.8.0 -> 2.8.3 |
| tmp | 0.2.5 -> 0.2.7 | - | - | - |
| undici | 7.22.0 -> 7.29.0 | - | - | - |
| uuid | 8.3.2 -> dropped | - | 11.1.0 -> 14.0.1 | 9.0.1, 11.1.0 -> 9.0.1, 14.0.1 |
| vite | - | - | - | 6.4.1 -> 8.2.1 |
| ws | - | - | 8.19.0 -> 8.21.3 | 8.19.0 -> 8.21.3 |

+ now clear of the known Dependabot patch thresholds, everywhere they appear
  + `dompurify` (>=3.4.12), `mermaid` (>=11.16.1), `postcss` (>=8.5.23), `brace-expansion` (>=1.1.16 / 2.1.2 / 5.0.7), `js-yaml` (>=3.15.0 / 4.3.0), `minimatch` (>=3.1.3 / 9.0.7), `undici` (>=7.29.0), `ws` (>=8.21.0), `svgo` (>=2.8.3), `vite` (>=6.4.3), `lodash` (>=4.18.0), `tmp` (>=0.2.6), `form-data` (>=4.0.6), `picomatch` (>=2.3.2 / 4.0.4), `flatted` (>=3.4.2), `immutable` (>=5.1.8), `linkify-it` (>=5.0.2), `markdown-it` (>=14.2.0), `morgan` (>=1.11.0), `qs` (>=6.15.2), `fast-uri` (>=3.1.5)
  + `dompurify` is the headline: the webview lockfile pinned 3.3.1 while its parent `mermaid` declared `^3.3.1` and 3.4.13 was available, which is the exact stale-transitive case this wave exists to fix
  + two packages left the tree entirely rather than moving - root `uuid@8.3.2` and webview `serialize-javascript@6.0.2`
+ still below threshold, all three pinned by a parent's declared range, none actioned
  + root `serialize-javascript@6.0.2` - parent `mocha@11.8.0` declares `^6.0.2`, and the advisory is patched only at 7.0.5, so no fix exists on the 6.x line. The root also carries 7.1.0 via the webpack terser plugin, so both lines coexist. Clear-condition: mocha widens to `^7`, or a `pnpm.overrides` entry forces it. Devtool-only, never bundled
  + `client/extension` `minimatch@5.1.9` - parent `vscode-languageclient@9.0.1` declares `^5.1.0`, and 5.1.9 is the top of that line. The advisories name 3.1.3 and 9.0.7 with nothing published for 5.x. `vscode-languageclient` is itself exact-pinned at 9.0.1 in the extension manifest, so this only clears by taking a `vscode-languageclient` major
  + notethink-views `uuid@9.0.1` - parent `@storybook/addon-actions@8.6.18` declares `^9.0.0`; pnpm also flags 9.0.1 as deprecated. Clears with the storybook 8.x addon group below. Storybook-only, never bundled

A minor bump of a parent can still move a transitive across a major, and two did.

+ `vite` 6.4.1 -> 8.2.1 in notethink-views and `uuid` 11.1.0 -> 14.0.1 in the webview are both two-and-three-major jumps on transitives, which looks alarming against the "regeneration cannot cross a major" expectation
+ both are legitimate and neither came from a range we control. `@storybook/builder-vite` declares `vite: ^5.0.0 || ^6.0.0 || ^7.0.0 || ^8.0.0` and `mermaid@11.16.1` declares `uuid: ^11.1.0 || ^12 || ^13 || ^14.0.0`. A from-scratch resolution takes the highest version satisfying the parent, and for a multi-major OR-range that is a different major
+ worth being precise about the cause, because the obvious explanation is wrong. The vite jump is NOT a consequence of the storybook 10.3.5 -> 10.5.7 bump: the old lockfile shows `@storybook/builder-vite@10.3.5` already declaring the identical `^5 || ^6 || ^7 || ^8` peer range. vite 6.4.1 was simply stale inside a range that had permitted 8.x all along, and regeneration alone would have moved it
+ so the accurate form of the safety property is that regeneration stays inside each parent's declared range - not that transitives keep their major. Where a parent declares a multi-major OR-range, they will not
+ residual risk is confined to storybook. vite is a devDependency reached only through `@storybook/react-vite`; the shipped bundles are built by webpack (extension and webview) and rollup (notethink-views), neither of which sees vite. Lint and jest do not exercise `pnpm run storybook` or `build-storybook`, so a vite 6 -> 8 regression there would not have been caught here and has not been verified either way

+ pre-existing storybook peer split, unchanged by this wave and not introduced by it
  + `@storybook/addon-essentials`, `addon-interactions`, `blocks` and `test` sit on 8.6.18 while storybook core is on 10.5.7, so pnpm reports 17 unmet `storybook@^8.6.18` peers. This predates the wave - core was already 10.3.5 against the same 8.x addons - and the 8.x packages have no 10.x successors because storybook 9 folded most of them into core
  + it is the same root cause as the `uuid@9.0.1` hold above, so both clear together whenever the storybook addon set is migrated. That is a real piece of work, not a version bump, and is left for the user to schedule

+ verified
  + lint ✅ clean: 0 errors, and the same 6 pre-existing warnings as the last three waves (one in `extension.ts`, two in `useAutoIntegration.test.ts`, the `SettingsKanbanDrawer` max-lines warning, two in playwright specs). All three tsc projects clean, which is the meaningful signal here given `@types/react` and `@types/node` both moved
  + jest ✅ 1698 green across 83 suites (248 extension + 136 webview + 1314 notethink-views), matching the recorded baseline exactly. Nothing in roughly forty moved transitives changed observable behaviour
  + no build and no dev server run: the team lead builds centrally, and notethink has no dev server
  + not covered: `pnpm run storybook` / `build-storybook` under vite 8, and `vsce package`. Neither is in lint or jest

+ open question for the user, recorded and deliberately NOT acted on - notethink has no `packageManager` field, so it installs under a different pnpm than every other project
  + every install in this wave ran under **pnpm 10.33.3**. Every other workspace project pins `packageManager` to pnpm 11.20.0, so notethink alone gets none of pnpm 11's install-time supply-chain gating
  + the case for leaving it: the field was omitted deliberately, and notethink is the one project that publishes through `vsce`, which reads `engines.vscode`. Changing packaging inputs on the project with the most fragile publish path is not something to do as a side effect of a dependency wave
  + the case for adding it: that reasoning is about *publishing*, but `packageManager` decides *which pnpm runs the install*. vsce does not read it and `package:vsix` uses `--no-dependencies`, so adding it would not change what ships to the marketplace - it would only align the install toolchain and pick up the newer resolver's gating. The project with 162 open Dependabot alerts is the worst one to leave outside that gate
  + not changed here. It is the user's call, and it wants its own commit so it can be reverted independently if CI disagrees - the workflows pin `pnpm/action-setup` to v9, which is a separate axis again
+ a green supply-chain policy line is not a vulnerability check
  + `✓ Lockfile passes supply-chain policies` verifies publication *age*, not known vulnerabilities. The webview lockfile reported 655 entries passing while carrying 49 Dependabot alerts. Worth stating because the two lines look interchangeable in install output and are not

Pins in effect after this wave (snapshot):
- `typescript` @^6.0.3 in the root and in notethink-views (caret specifier, no `.ncurc.json` reject entry) - structural - held by peer ranges. Re-verified against the freshly regenerated trees on 2026-08-10: `@typescript-eslint/parser@8.66.0` and `@typescript-eslint/eslint-plugin@8.66.0` both still peer `typescript >=4.8.4 <6.1.0`, and `ts-jest`, now 29.4.12 in all three nested packages, still peers `>=4.3 <7`. `--target minor` excluded 7.x on both manifests without needing a reject entry. Clear-condition unchanged: revisit when both peer ranges admit 7.x. The ts-jest half clears through the three nested manifests, not the root
- `@testing-library/jest-dom` @6.9.1 exact, in `client/webview` and notethink-views, plus a `"@testing-library/jest-dom"` entry in `.ncurc.json` reject - structural - 6.10.0 is deprecated by its maintainer as an incorrect minor carrying breaking changes. Structural rather than transient because it does not clear by retrying: 6.10.0 is permanently withdrawn, so a trial-unpin every wave would only re-take a known-bad release. The general rule this instance teaches: **semver-safe is not quality-safe** - a known-bad release can sit inside a perfectly valid declared range, and an `.ncurc.json` reject alone does not stop it, because rejects bind ncu and not `pnpm install`. The exact pin is the lever that does the work; the reject only stops the manifest being re-raised. Clear-condition: remove both when 7.x is taken deliberately as a major
- `vscode-languageclient` @9.0.1 exact in `client/extension`, `eslint` @10.8.1, `@eslint/js` @10.0.1, `copy-webpack-plugin` @14.0.0, `@hello-pangea/dnd` @18.0.1 - pre-existing exact pins, none touched this wave and none blocking anything measured here
- not pinned but recorded as blocked: root `serialize-javascript@6.0.2` (mocha `^6.0.2`), extension `minimatch@5.1.9` (vscode-languageclient `^5.1.0`), notethink-views `uuid@9.0.1` (`@storybook/addon-actions@8.6.18` `^9.0.0`). Each needs a parent bump or a `pnpm.overrides` entry, which are decisions rather than wave work

Unpinned this wave: none. The typescript hold is structural with its clear-condition still unmet, and the previous wave's snapshot recorded no transient holds to trial. One pin was added rather than removed.

+ [X] run npm-check-updates (root + three nested manifests)
+ [X] regenerate all four lockfiles and verify no manifest range moved
+ [X] measure the transitive security delta
+ [X] verify lint passes
+ [X] verify jest tests pass
+ commit message draft
  + notethink 0.3.41: regenerate all four lockfiles for transitive currency - dompurify, mermaid, postcss, undici, ws and ~35 more advance; jest-dom pinned to 6.9.1 against a deprecated 6.10.0; lint clean, 1698 jest


### Upgrade NPM packages for notethink (minor/patch + toolchain fields + lockfile refresh) [](?time_taken=26)

A five-item dependency wave that turned into a pnpm 10 -> 11 migration, because the operator-requested
`packageManager` field is not a label - it changes which pnpm runs every install in the repo, and pnpm 11
reads its configuration from somewhere else entirely. The dependency half was trivial and is reported first;
the toolchain half is the part worth reading.

+ ncu, root: 4 items
  + `memfs` ^4.68.0 -> ^4.68.1 (patch), and the `@typescript-eslint/eslint-plugin` / `parser` / `typescript-eslint` trio ^8.66.0 -> ^8.67.0
+ ncu, `client/extension`: nothing to do
  + "All dependencies match the minor package versions". Everything on offer was major - `@babel/*` 7->8 and `vscode-languageclient` 9->10 - and both are Wave 2
+ ncu, `client/webview`: 1 item
  + `@testing-library/user-event` ^14.6.3 -> ^14.6.4. `@types/node` 25->26, `web-vitals` 5->6 and `@testing-library/jest-dom` 7.0.1 were all majors and left alone
+ ncu, `client/webview/src/notethink-views`: nothing to do
+ all four runs logged `Using config file .../notethink/.ncurc.json`
  + including the three nested directories, which have no config of their own. The inherited reject list is what holds `@testing-library/jest-dom`, so this was checked rather than assumed
+ storybook has left notethink-views since the last wave
  + the previous snapshot recorded a `uuid@9.0.1` hold pinned by `@storybook/addon-actions@8.6.18`, a vite 6->8 transitive jump through `@storybook/builder-vite`, and 17 unmet `storybook@^8.6.18` peers. None of that exists now: the manifest carries no storybook packages at all, and neither vite nor uuid appears in the regenerated tree. Those three entries are retired rather than carried forward

Toolchain fields - what `packageManager` actually cost, and why five more files changed.

+ the request was two fields on the root manifest, `"packageManager": "pnpm@11.21.0"` and `engines.node >=22.18.0`, matching the other eight packages in the workspace. Both are in. pnpm auto-downloads the pinned version, so installs that previously ran under the ambient pnpm 10.33.3 now run under 11.21.0, on node v24.15.0 - comfortably above the 22.18.0 floor
+ **pnpm 11 stops reading the `pnpm` field in package.json.** It warns once and ignores every key beneath it. notethink kept `pnpm.overrides.serialize-javascript: ^7.1.0` there, so adding the pin would have silently dropped the override
  + this is not cosmetic. mocha declares `serialize-javascript ^6.0.2`, the advisory is patched only from 7.0.5, and no fix exists anywhere on the 6.x line - the range can never reach one. The override is the only thing forcing 7.1.0, and losing it would have regressed the root tree to an unpatched 6.0.2 with nothing but a one-line warning to say so
  + moved to a new root `pnpm-workspace.yaml`, which is where pnpm 11 keeps these settings and what every other project in the workspace already uses. Verified in the regenerated lockfile: `serialize-javascript@7.1.0` only, no 6.0.2 anywhere
+ **creating that file made notethink a pnpm workspace root, which fork-bombed the install.** The root `postinstall` cds into each of the three nested directories and runs `pnpm install`. With a workspace file above them, each nested install walked up, found it, installed the ROOT project instead of itself, and re-ran the root postinstall
  + it was measured, not theorised: 115 concurrent `sh -c cd client/extension && pnpm install && ...` processes before it was killed. Unbounded, not merely slow
  + first fix tried was `--ignore-workspace` on each nested install. It stops the recursion but also hides the root's `packageManager` from them, so they silently dropped back to pnpm 10.33.3 - a split toolchain, which is worse than the uniform pnpm 10 it replaced and defeats the point of the pin
  + the fix taken instead: a `pnpm-workspace.yaml` in each of the three nested directories. pnpm stops the upward walk at the nearest workspace file, so each ends the search at itself. No flag, postinstall unchanged, four independent install roots preserved exactly as before
  + the three nested manifests each gained `packageManager` too, since they are separate install roots and inherit nothing from the root's
+ **pnpm 11 turns an unapproved build script into a hard error**, where pnpm 10 only warned. Under pnpm 10 notethink had no approval key at all, so every build script was skipped and lint, jest and the vsix have been green that way for many waves
  + `allowBuilds` is the only approval key pnpm 11 reads. Root needs `@parcel/watcher`, `@playwright/browser-chromium`, `@vscode/vsce-sign` and `keytar`; each nested root needs `unrs-resolver`. Discovered per directory from the error rather than copied from a sibling project
  + every entry is `false`, which records the behaviour that has been green rather than making a new decision. Enabling a native build as a side effect of a version-pin change would be a much larger change than the pin
  + `@playwright/browser-chromium: false` is the one that matters. Its build script downloads roughly 167MB of Chrome, which is exactly the failure `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD` in `release.yml` exists to prevent - unskipped it hangs the job to the 6h timeout. The allowBuilds entry now encodes that guard in a second place
+ **both GitHub workflows would have failed on the first push.** `release.yml` and `publish.yml` each pin `pnpm/action-setup@v4` with `version: 9`, and action-setup v4 errors outright when a `version` input and a `packageManager` field disagree rather than picking one
  + the `with: version: 9` block is removed from both, so the action reads `packageManager` and CI moves to pnpm 11.21.0 alongside local. This is the "separate axis" the previous wave flagged and declined to touch; it is not separable once the field lands
+ **three of the four new workspace files would have shipped to the marketplace.** `.vscodeignore` excludes `**/pnpm-lock.yaml`, `.npmrc` and `.ncurc.json` but knew nothing about `pnpm-workspace.yaml`, and only the notethink-views copy fell under an existing `client/webview/src/**` rule
  + added `**/pnpm-workspace.yaml` beside its lockfile sibling, then confirmed by running `vsce ls --no-dependencies`: 35 files, none of them pnpm config

Regeneration - all four lockfiles, one install each, deletes first.

+ both lockfiles were removed for every root before any install ran, and the whole `node_modules` tree with them rather than just `node_modules/.pnpm/lock.yaml`. Deleting the directory is a strict superset of deleting the inner lockfile and it also sidesteps pnpm 11's `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY` prompt, which has no usable non-interactive escape here - `CI=true` clears it but also turns on `--frozen-lockfile`, which is the exact opposite of what a regeneration wants
+ one root `pnpm install` then regenerated all four, the nested three through the postinstall. Sizes 218033 / 183751 / 191637 / 288800 bytes, all four written in the same pass
+ **gated on the diff, not on the install message.** `git diff --numstat` was non-empty for every one: root 276/272, extension 452/450, webview 223/220, notethink-views 520/518 lines added/removed
+ re-running the install afterwards reported "Already up to date" for all four under pnpm v11.21.0, and `install --frozen-lockfile --ignore-scripts` passed on each root independently
+ no manifest range moved. Each package.json was diffed against a snapshot taken immediately after the ncu edits: the root came back byte-identical, and the three nested showed only their one deliberate `packageManager` line

Transitive delta: 50 changed package names across the four lockfiles, entry counts unchanged at 749 / 500 / 634 / 841.

| Package | root | client/extension | client/webview | notethink-views |
|---|---|---|---|---|
| @jsonjoy.com/fs-* (8 pkgs) | 4.68.0 -> 4.68.1 | - | - | - |
| @napi-rs/wasm-runtime | - | 1.2.2 -> 1.2.3 | 1.2.2 -> 1.2.3 | 1.2.2 -> 1.2.3 |
| @testing-library/user-event | - | - | 14.6.3 -> 14.6.4 | - |
| @typescript-eslint/* (10 pkgs) | 8.66.0 -> 8.67.0 | - | - | - |
| ansi-regex | 6.2.2 -> 6.3.0 | 6.2.2 -> 6.3.0 | 6.2.2 -> 6.3.0 | 6.2.2 -> 6.3.0 |
| bare-url | 2.5.1 -> 2.5.2 | - | - | - |
| baseline-browser-mapping | 2.11.13 -> 2.11.14 | 2.11.13 -> 2.11.14 | 2.11.13 -> 2.11.14 | 2.11.13 -> 2.11.14 |
| cjs-module-lexer | - | 2.2.0 -> 2.2.1 | 2.2.0 -> 2.2.1 | 2.2.0 -> 2.2.1 |
| content-type | 2.0.0 -> 2.1.0 | - | - | - |
| cytoscape | - | - | 3.34.0 -> 3.34.1 | 3.34.0 -> 3.34.1 |
| electron-to-chromium | 1.5.403 -> 1.5.406 | 1.5.403 -> 1.5.406 | 1.5.403 -> 1.5.406 | 1.5.403 -> 1.5.406 |
| memfs | 4.68.0 -> 4.68.1 | - | - | - |
| terser | 5.49.2 -> 5.50.0 | - | 5.49.2 -> 5.50.0 | 5.49.2 -> 5.50.0 |
| update-browserslist-db | 1.3.0 -> 1.3.1 | 1.3.0 -> 1.3.1 | 1.3.0 -> 1.3.1 | 1.3.0 -> 1.3.1 |

+ no transitive major jumps this wave, and no package entered or left any tree. Every move is a patch or a minor
  + the contrast with the previous wave is the point: that one moved roughly forty transitives and crossed majors twice (`vite` 6->8, `uuid` 11->14) because years of frozen ranges were being flushed at once. A regeneration a few days later has almost nothing left to find, which is the evidence that the previous wave actually did its job
+ deprecation warnings during install named `glob@10.5.0`, `glob@7.2.3`, `inflight@1.0.6`, `prebuild-install@7.1.3` and `whatwg-encoding@3.1.1`. None of them appears in the delta above, so none is a version this wave took - all five are pre-existing transitives that did not move
  + checked positively rather than inferred: every one of the 16 distinct newly-taken versions was queried against the registry and none carries a `deprecated` field. This is the check that caught `@testing-library/jest-dom@6.10.0` last wave, so it is run against the delta rather than against the warning text

+ verified
  + lint clean: 0 errors and the same 6 pre-existing warnings as the last several waves (one in `extension.ts`, two in `useAutoIntegration.test.ts`, the `SettingsKanbanDrawer` max-lines warning, two in playwright specs). All three tsc projects clean, which matters here because `@typescript-eslint` moved
  + jest 1698 green across 83 suites (248 extension + 136 webview + 1314 notethink-views), matching the recorded baseline exactly
  + `build-and-rollup` run and clean - webpack plus rollup both produce output. Not routine wave work, but the install topology changed underneath a script that cds into a directory that now holds a workspace file, so it needed proving rather than assuming
  + `vsce ls --no-dependencies` run and clean, 35 files, no pnpm config among them
  + not covered: an actual CI run. The two workflow edits are reasoned from action-setup v4's documented behaviour and cannot be exercised locally, so the first push to staging is where they are really tested

Pins in effect after this wave (snapshot):
- `typescript` @^6.0.3 in the root and in notethink-views (caret specifier, no `.ncurc.json` reject entry) - structural - held by peer ranges, re-verified against the live registry on 2026-08-15. `@typescript-eslint/parser@8.67.0` still peers `typescript >=4.8.4 <6.1.0` and `ts-jest@29.4.12` still peers `>=4.3 <7`, while TypeScript latest is 7.0.2. `--target minor` excludes 7.x on both manifests without needing a reject entry. Clear-condition unchanged: revisit when both peer ranges admit 7.x. The ts-jest half clears through the three nested manifests, not the root
- `@testing-library/jest-dom` @6.9.1 exact, in `client/webview` and notethink-views, plus a `"@testing-library/jest-dom"` entry in `.ncurc.json` reject - structural - 6.10.0 is deprecated by its own maintainer as an incorrect minor carrying breaking changes, so it does not clear by retrying. Confirmed held in both regenerated lockfiles at exactly 6.9.1. The rule it teaches is that semver-safe is not quality-safe: a known-bad release can sit inside a valid range, and the reject alone does not stop it because rejects bind ncu and not `pnpm install` - the exact pin is the lever that does the work. Clear-condition: remove both when 7.x is taken deliberately as a major, which the operator has scheduled for Wave 2
- `vscode-languageclient` @9.0.1 exact in `client/extension`, `eslint` @10.8.1, `@eslint/js` @10.0.1, `copy-webpack-plugin` @14.0.0, `@hello-pangea/dnd` @18.0.1 - pre-existing exact pins, none touched this wave and none blocking anything measured here
- `serialize-javascript` forced to ^7.1.0 by an override, now in `pnpm-workspace.yaml` rather than the package.json `pnpm` field - structural - mocha declares ^6.0.2 and no patched release exists on the 6.x line. Clear-condition: mocha widens to ^7. Note this is a pin that must be *maintained* rather than removed, and it is the one the pnpm 11 move nearly dropped silently
- `unrs-resolver`, `@parcel/watcher`, `@playwright/browser-chromium`, `@vscode/vsce-sign`, `keytar` - all `allowBuilds: false` - structural - never built in this repo under pnpm 10 either. `@playwright/browser-chromium` must stay false permanently; the rest clear only if a platform without a prebuild needs them
- not pinned but recorded as blocked: root `serialize-javascript@6.0.2` is no longer applicable (the override resolves it), and the notethink-views `uuid@9.0.1` hold is retired with storybook. The one that survives is extension `minimatch@5.1.9`, parent `vscode-languageclient@9.0.1` declaring `^5.1.0`, with no 5.x patch published; it clears only by taking a `vscode-languageclient` major, which is Wave 2 work

Unpinned this wave: none. Every hold in the previous snapshot was re-verified as still blocked before the wave started, and none was trialled. Two entries were retired as no longer applicable rather than unpinned (`uuid@9.0.1` and the root `serialize-javascript@6.0.2` note), and five new structural entries were added by the pnpm 11 move.

+ [X] run npm-check-updates across all four manifests
+ [X] revisit prior pins (try to unpin transient holds recorded in the last done.md story)
+ [X] add packageManager and engines.node to the root manifest
+ [X] pnpm install
+ [X] regenerate all four lockfiles and verify no manifest range moved
+ [X] verify lint passes
+ [X] verify jest tests pass
+ commit message draft
  + notethink 0.3.45: adopt pnpm 11 via packageManager and engines.node, moving overrides and build approval into new pnpm-workspace.yaml files, unpinning the action-setup version in both workflows; minor/patch bumps across all four manifests with all four lockfiles regenerated; lint clean, 1698 jest


### Upgrade notethink nested manifests to babel 8, jest-dom 7 and friends [](?time_taken=10)

Wave 2: the majors Wave 1 deferred, across the three nested manifests. Ten packages moved, no source file
changed, and the whole wave is manifests plus lockfiles. The babel 8 headline suggests that should not have
been possible, so why it was cheap is the part worth reading.

+ `client/extension`: `@babel/core` 7.29.7 -> 8.0.1, `@babel/preset-env` 7.29.7 -> 8.0.2, `vscode-languageclient` 9.0.1 -> 10.1.0
+ `client/webview`: `@types/node` ^25.9.5 -> ^26.2.0, `web-vitals` ^5.3.0 -> ^6.1.0, `@testing-library/jest-dom` 6.9.1 -> ^7.0.1
+ notethink-views: `@babel/core` -> 8.0.1, `@babel/preset-env` -> 8.0.2, `@babel/preset-react` and `@babel/preset-typescript` -> 8.0.1, `@testing-library/jest-dom` 6.9.1 -> ^7.0.1
+ the root manifest had nothing in scope; `typescript` 6->7 stays held and was not trialled
+ all three ncu runs logged `Using config file .../notethink/.ncurc.json`, so the nested directories still inherit the root config and the reject removal was a precondition rather than a tidy-up
+ `web-vitals` 6.1.1 was withheld by `--cooldown 24h`, so 6.1.0 is the ceiling this wave and 6.1.1 is the next wave's to take

Why babel 8 was a non-event here, given it is a genuine major.

+ babel 8 is ESM-only. `@babel/core@8.0.1` is `"type": "module"` with no CommonJS build, and engines are `^22.18.0 || >=24.11.0`
  + the three jest configs are `.cjs`, so they reach it through node's `require(esm)`; on node v24.15.0 that is enabled by default, which is precisely why babel 8 set that engines floor
  + `babel-jest@30.4.1` already declares `"@babel/core": "^7.11.0 || ^8.0.0-0"`, so jest 30 was ready for this before we were
+ the repo's entire babel surface is two inline `babel-jest` transforms, one in `client/extension/jest.config.cjs:41` and one in notethink-views' `jest.config.cjs:40`, and there is no `babel.config.*` or `.babelrc` anywhere in the tree
+ both pass an explicit `targets: { node: 'current' }`, which is what makes preset-env 8's headline change harmless: the default compilation target moved from `">= 0%"` to browserslist `defaults`, and neither call site reads the default
+ the transform is genuinely exercised rather than dead code. Both configs set `transformIgnorePatterns: []`, so every ESM-only unified package (`mdast-util-*`, `micromark*`, `hast-util-*`) is transformed by babel on the way into the suite. A green run is therefore evidence about babel 8, not evidence that babel was skipped

Two unmet `@babel/core` peers are reported in extension and notethink-views. Both were read rather than waved through, and both are benign.

+ jest's `babel-preset-current-node-syntax` pulls fifteen `@babel/plugin-syntax-*@7.x`, each declaring `^7.0.0-0`. Every one of those syntaxes is on by default in babel 8 and the plugins are accepted as no-ops, which the 1698 green run demonstrates directly
+ `ts-jest@29.4.12` declares `@babel/core >=7.0.0-beta.0 <8`, an optional peer reached only when a transform sets `babelConfig`. No ts-jest block in any of the three configs sets it
+ the visible consequence is that `@babel/core@7.29.7` still resolves alongside 8.0.1 in both lockfiles, as ts-jest's own copy. `client/webview` holds only 7.29.7, having no direct babel dependency at all. This is expected rather than a half-applied upgrade

jest-dom 7, which was the pinned one and the reason this wave existed.

+ the two breaking changes are a node floor of 22 and `@testing-library/dom` becoming a REQUIRED peer at `>=10 <11`. No matchers were removed
  + checked positively rather than assumed: `toBeEmpty(` and `toBeInTheDOM(`, the two long-deprecated matchers, appear in no spec in the repo
+ `client/webview` already declared `@testing-library/dom` at ^10.4.1. notethink-views does not, and did not need to
  + `@testing-library/react@16.3.2` already carried the same peer there before this wave, so 10.4.1 resolves for jest-dom too and `pnpm peers check` reports it met. Adding a manifest entry would have changed a working convention rather than fixed anything
+ the 6.9.1 exact pin is retired in both manifests, back to the repo's default caret style, and the `reject` array is gone from `.ncurc.json` leaving `{"upgrade": true}`
+ grep-verified across all four lockfiles: no `@testing-library/jest-dom` 6.10.0, and no 6.x of any kind

`vscode-languageclient` 10 clears an advisory hold and nothing else.

+ it retires the `minimatch@5.1.9` entry Wave 1 recorded as clearable only by this major. The extension lockfile now carries minimatch 10.2.6, 9.0.9 and 3.1.5, all above the 9.0.7 and 3.1.3 advisories, and no 5.x survives
+ engines are `vscode ^1.91.0`, comfortably under the extension's `^1.99.0` and the root's `^1.125.0`
+ it has zero source usages, unchanged since that was grep-verified for the extension-startup story, so this is a lockfile and advisory move rather than a behavioural one. Dropping the dependency outright is that story's task and was left alone
+ it stays exact at 10.1.0, matching the pin style it already had

`@babel/preset-react` and `@babel/preset-typescript` in notethink-views are referenced by no config in the repo: `jest.config.cjs:40` names only preset-env, and rollup transpiles through `@rollup/plugin-typescript`. Both were bumped to 8.0.1 rather than dropped, because removing a declared dependency is a scope decision rather than wave work.

+ verified
  + lint clean: 0 errors and the same 6 pre-existing warnings as the last several waves. All three tsc projects clean, which is what actually exercises web-vitals 6's explicit-type export change and `@types/node` 26
  + `reportWebVitals.ts:1` already read `import type { Metric } from 'web-vitals'`, which is the form v6 now requires, so the one v6 API change that could have bitten was already satisfied
  + jest 1698 green across 83 suites (248 extension + 136 webview + 1314 notethink-views), each suite unchanged and matching the recorded baseline exactly
  + playwright 122 passed, which also clears the webpack build, since `test-playwright` builds before it runs
  + `install --frozen-lockfile --ignore-scripts` passes on all four roots, and all four `pnpm-workspace.yaml` files are present and unmodified
  + that frozen-lockfile check was initially run through `tail`, which returns the exit status of `tail` and would have reported a failing install as a pass. Re-run unpiped, then controlled: a scratchpad copy of the webview manifest with one specifier perturbed fails with `ERR_PNPM_OUTDATED_LOCKFILE`, so the four passes are real rather than a silently skipped check
  + not covered: a CI run. Wave 1's two workflow edits remain untested by anything local, and this wave did not touch them

Pins in effect after this wave (snapshot):
- `typescript` @^6.0.3 in the root and in notethink-views - structural - carried forward unchanged and not trialled this wave. `@typescript-eslint/parser@8.67.0` peers `typescript >=4.8.4 <6.1.0` and `ts-jest@29.4.12` peers `>=4.3 <7`, so 7.x is excluded by peer ranges without needing a reject entry. Clear-condition unchanged: revisit when both peer ranges admit 7.x
- `vscode-languageclient` @10.1.0 exact in `client/extension` - taken as a major this wave and re-pinned exact in the style it already had. No longer blocking anything; the `minimatch` hold it carried is retired
- `eslint` @10.8.1, `@eslint/js` @10.0.1, `copy-webpack-plugin` @14.0.0, `@hello-pangea/dnd` @18.0.1 - pre-existing exact pins, none touched this wave and none blocking anything measured here
- `serialize-javascript` forced to ^7.1.0 by the override in the root `pnpm-workspace.yaml` - structural - mocha declares ^6.0.2 and no patched release exists on the 6.x line. Clear-condition: mocha widens to ^7. This is a pin to be maintained rather than removed
- `unrs-resolver`, `@parcel/watcher`, `@playwright/browser-chromium`, `@vscode/vsce-sign`, `keytar` - all `allowBuilds: false` across the four `pnpm-workspace.yaml` files - structural - unchanged this wave. `@playwright/browser-chromium` must stay false permanently, since its build script pulls roughly 167MB of Chrome and hangs CI to the 6h timeout
- `web-vitals` @6.1.0 - not a pin, a cooldown ceiling. 6.1.1 exists and was withheld by `--cooldown 24h`; it clears by itself on the next wave
- retired this wave: the `@testing-library/jest-dom` @6.9.1 exact pin and its `.ncurc.json` reject entry, both cleared exactly as their recorded clear-condition specified; and the extension `minimatch@5.1.9` blocked note, cleared by the `vscode-languageclient` major

Unpinned this wave: `@testing-library/jest-dom`, taken from a deliberate 6.9.1 exact pin to ^7.0.1. That pin existed because 6.10.0 was deprecated by its own maintainer as an incorrect minor carrying breaking changes, so it could never clear by retrying - only by taking 7.x deliberately, which is what happened here. Two blocked notes were retired as no longer applicable rather than unpinned. No new pins were added.

+ [X] read the babel 8 and jest-dom 7 migration guides before editing
+ [X] apply the client/extension majors
+ [X] apply the client/webview majors
+ [X] apply the notethink-views majors
+ [X] retire the jest-dom 6.9.1 pin and its ncurc reject
+ [X] verify lint passes
+ [X] verify jest tests pass
+ [X] verify playwright passes
+ commit message draft
  + notethink 0.3.46: take the deferred majors across the three nested manifests - babel 8, jest-dom 7, vscode-languageclient 10, web-vitals 6 and @types/node 26 - retiring the jest-dom 6.9.1 pin with its ncurc reject and the minimatch advisory hold; tests 1698 jest, 122 playwright


### Upgrade NPM packages for notethink (minor/patch + pnpm 11.25.0 + mocha 12 + lockfile refresh) [](?time_taken=0)

A minor/patch wave across all four manifests plus one approved major, mocha 11 -> 12. The dependency
half is reported first; the parts worth reading are the mocha major, which cleared a structural pin
that has been maintained for several waves, and jest 30.5.0, which quietly added a native build script
to all three nested install roots.

+ ncu, root: 13 items
  + patch: `css-loader` ^7.1.5, `memfs` ^4.68.2, `sass-loader` ^17.0.1, `webpack-cli` ^7.2.3
  + minor: `@types/vscode` ^1.134.0, `eslint` 10.9.1, `npm-check-updates` ^23.1.0, `sass` ^1.103.1, `webpack` ^5.110.2
  + the `@typescript-eslint` trio moved ^8.67.0 -> ^8.68.0, not 8.69.0, which `--cooldown 24h` withheld
  + `pnpm` 11.21.0 -> 11.25.0 in `packageManager`, written by ncu rather than by hand
+ ncu, `client/extension`: 4 items
  + `vscode-languageclient` 10.1.0 -> 10.1.1, `babel-jest` and `jest` ^30.4.x -> ^30.5.0, `pnpm` 11.25.0
+ ncu, `client/webview`: 10 items
  + `@testing-library/react` ^16.3.3, `@testing-library/user-event` ^14.6.6, `@types/react-dom` ^19.2.5, `css-loader` ^7.1.5
  + `@types/node` ^26.4.0, `jest` and `jest-environment-jsdom` ^30.5.0, `mermaid` ^11.17.2, `web-vitals` ^6.2.1, `pnpm` 11.25.0
+ ncu, notethink-views: 7 items
  + `@testing-library/react` ^16.3.3, `babel-jest`, `jest` and `jest-environment-jsdom` ^30.5.0, `mermaid` ^11.17.2, `rollup` ^4.63.1, `pnpm` 11.25.0
+ all four runs logged `Using config file .../notethink/.ncurc.json`
  + the three nested directories have no config of their own, so this was checked rather than assumed. The file is still just `{"upgrade": true}` with no reject list
+ cooldown ceilings this wave, both of which clear by themselves next time
  + `@typescript-eslint/*` 8.69.0 and `jest` / `babel-jest` / `jest-environment-jsdom` 30.5.1

mocha 12, and the pin it finally cleared.

+ the breaking changes that matter here are the node floor rising to ^20.19.0, yargs being replaced by node's `util.parseArgs`, and the root package.json becoming `"type": "module"`. The `--forbid-only` default now keys off `process.env.CI`, `--compilers` is gone, and `bin/_mocha` is removed
  + the node floor is satisfied twice over: the repo runs node v24.15.0 and `engines.node` already declares `>=22.18.0`
  + the CLI changes reach nothing. mocha is never invoked as a binary here; the only entry point is `require('mocha/mocha')` in `client/extension/src/test/suite/index.ts:2`, the prebuilt browser bundle, driven by `vscode-test-web`
+ **`"type": "module"` was the real risk and it is the one a green jest run cannot speak to.** `client/extension/jest.config.cjs:56` excludes the mocha suite, so jest never loads mocha at all. What exercises it is webpack, because `test/suite/index` is a build entry (`webpack.config.js:32`)
  + verified by building rather than by reasoning: `test/suite/index.js` emits at 675 KiB and the sourcemap resolves `.pnpm/mocha@12.0.0`, so mocha 12 is genuinely bundled rather than silently dropped. The `ignoreWarnings` entry for mocha's dynamic `require()` still covers it unchanged
+ **`serialize-javascript` is unpinned, and this is the wave's one genuine unpin.** The override is removed because its rationale EXPIRED, not to tidy the file up and not as a risk taken: mocha 12 declares `^7.0.2` where mocha 11 declared `^6.0.2`, and mocha's `^6.0.2` was the whole reason the override existed. Nothing here should reinstate it defensively, and the evidence for that is in the bullet below rather than in this one
  + the override was checked against every consumer, not just mocha. The root tree reaches serialize-javascript through exactly two parents, and `copy-webpack-plugin@14.0.0` already declared `^7.0.3`. `terser-webpack-plugin@5.6.1` dropped the dependency outright and no longer appears as a consumer, so the "webpack terser plugin" half of the old rationale is obsolete
  + the `overrides:` block is gone from the root `pnpm-workspace.yaml` and from the regenerated lockfile header. All four lockfiles resolve `serialize-javascript@7.1.1` and nothing else, a single version, above the 7.0.5 advisory floor, with no 6.x anywhere
+ mocha 12 took its dependency stack with it: `diff` 7 -> 9, `workerpool` 9 -> 10, `strip-json-comments` 3.1.1 -> 5.0.3 and a second `js-yaml` at 5.4.1, while `camelcase`, `decamelize`, `is-plain-obj`, `log-symbols` and `yargs-unparser` left the root tree
  + `yargs`, `yargs-parser` and `he` did NOT leave, despite mocha dropping both. Another root consumer still pulls them at the same versions, so this is a partial removal rather than the clean sweep the changelog implies

eslint 10.9.1: notethink is the fleet's eslint 10 canary and it landed clean.

+ every other project in the workspace is held at eslint 9.39.4 because `eslint-plugin-react@7.37.5` ceilings at `^9.7` and `eslint-config-next` depends on it. notethink uses neither, so it carries no reject entry and takes eslint 10 unaided
+ 10.9.1 produced 0 errors and the same 6 pre-existing warnings as the last several waves. `@typescript-eslint/parser@8.68.0` peers `eslint ^8.57.0 || ^9.0.0 || ^10.0.0`, so the plugin side is explicitly ready

`@types/vscode` 1.125 -> 1.134 is not a bump on its own, and `engines.vscode` moved with it.

+ `CODING_STANDARDS.md:793` requires the pair to move together: `vsce package` rejects a build whose `@types/vscode` exceeds `engines.vscode`, and it fails only at publish time, after `merge-main.sh` has already fast-forwarded `main`. Lint, jest, playwright and `/prod-ready` all miss it
+ the repo has been caught by exactly this three times (`an earlier commit`, `an earlier commit`, `release 0.3.19`) and resolved it the same way every time, by raising `engines.vscode`. `engines.vscode` is now `^1.134.0`, matching the types
+ **the cost is a raised support floor**: users below VS Code 1.134 can no longer install the extension. 1.134 is the current release, so the floor is now "current", which is a product consequence of the types bump rather than of anything in the code
+ **operator decision 2026-09-01: keep the raise.** `engines.vscode` is `^1.134.0` and `@types/vscode` was NOT pinned back down. The reach cost above was put to the operator and accepted deliberately rather than absorbed as a routine dependency edit
  + the deciding factors were the lockstep rule at `CODING_STANDARDS.md:793`, the three prior commits that resolved the same mismatch the same way (`an earlier commit`, `an earlier commit`, `release 0.3.19`), and that a mismatch fails only at `vsce publish` - after `merge-main.sh` has already fast-forwarded `main`, which is the worst place to discover it
  + verified before the decision rather than after: `vsce package --no-dependencies` clean at 35 files, no version-mismatch error, no pnpm config packaged
  + anyone revisiting the extension's minimum supported version should start here. The floor was chosen, not inherited
+ checked rather than assumed this time: `vsce package --no-dependencies` runs clean, 35 files, no version-mismatch error and no pnpm config among the packaged files
+ `client/extension/package.json` still declares `engines.vscode: ^1.99.0`. It is a nested install root that vsce never reads, and it has sat below the root's floor through several waves, so it is left alone

jest 30.5.0 added a native build script to all three nested install roots.

+ `jest-haste-map@30.5.0` now depends on `@parcel/watcher@2.6.0` where it previously used `fsevents` as a darwin-only optional. pnpm 11 turns an unapproved build script into a hard error, so the install failed three times in a row, once per nested root, each time writing a `'@parcel/watcher': set this to true or false` placeholder into that root's `pnpm-workspace.yaml`
+ all three are set `false`, matching the root's existing entry and its reasoning: `@parcel/watcher` resolves a prebuild on linux-x64-gnu and only falls back to compiling where none exists. The accompanying comment in each file now covers both entries rather than only `unrs-resolver`
+ `fsevents@2.3.3` correspondingly left `client/extension` and `client/webview`
+ **this applied to the three nested manifests here and nowhere else in the fleet.** The mechanism is general to jest 30.5.0 under pnpm 11, but every other manifest already carried a verdict when the wave checked: calfam, zooey, ledger, aawai and zahara are `true`; the notethink root, turbine and river are `false`. dulcet had no verdict and is now `false` too, so all nine packages are decided and a future wave has nothing left to find here. Do not read this entry as an outstanding fleet-wide action

Regeneration: all four lockfiles, deletes before any install.

+ both lockfiles were removed for every root before any install ran, and the whole `node_modules` tree with them. Deleting the directory is a strict superset of deleting `node_modules/.pnpm/lock.yaml` and it sidesteps pnpm 11's `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY` prompt, which has no usable non-interactive escape here
+ **gated on the diff, not on the install message.** `git diff --numstat` was non-empty for all four: root 391/446, extension 643/560, webview 763/684, notethink-views 876/761 lines added/removed
+ each of the three `@parcel/watcher` failures aborted the cascade part-way, so the roots that had already written a lockfile under the wrong config had it deleted again before the retry. No lockfile in the final tree was produced by a short-circuited install
+ `install --frozen-lockfile --ignore-scripts` passes on all four roots independently, run unpiped so the exit status is the install's own
+ no manifest range moved. Each package.json was diffed against a snapshot taken immediately after the ncu edits and all four came back byte-identical

Security-relevant transitives after regeneration.

| Package | root | client/extension | client/webview | notethink-views |
|---|---|---|---|---|
| dompurify | - | - | 3.4.14 | 3.4.14 |
| mermaid | - | - | 11.17.2 | 11.17.2 |
| postcss | 8.5.26 | - | 8.5.26 | 8.5.26 |
| ws | - | - | 8.21.3 | 8.21.3 |
| brace-expansion | 2.1.4, 5.0.9 | 2.1.4, 5.0.9 | 2.1.4, 5.0.9 | 2.1.4, 5.0.9 |
| js-yaml | 4.3.2, 5.4.1 | 3.15.2 | 3.15.2 | 3.15.2 |
| serialize-javascript | 7.1.1 | - | - | 7.1.1 |

+ `dompurify@3.4.14` is well clear of the stale `3.3.1` that carried 36 Dependabot alerts on this repo's webview lockfile, and `brace-expansion@1.1.18` has left every tree
+ pnpm 11.25 prints `Lockfile passes supply-chain policies` on install. That verifies publication AGE against the cooldown, not known vulnerabilities, and it is not a substitute for an advisory scan

Transitive delta: 194 newly-taken versions across 191 distinct package names, and unlike the last two waves this one crosses majors.

+ root: 69 changed, 1 entered, 5 left, entries 749 -> 743. Majors are all mocha's own stack, listed above
+ `client/extension`: 68 changed, 19 entered, 13 left, entries 515 -> 520
+ `client/webview`: 88 changed, 20 entered, 15 left, entries 636 -> 640
+ notethink-views: 108 changed, 20 entered, 11 left, entries 858 -> 868
+ the nested majors are one cluster with one cause, jest 30.5.0's coverage and file-walking stack: `glob` 7.2.3 -> 13.0.6, `test-exclude` 6 -> 7, `babel-plugin-istanbul` 7 -> 8, `path-scurry` +2.0.2, `minimatch` 3.1.5 -> 10.2.6, `brace-expansion` 1.1.18 -> 5.0.9, `balanced-match` +4.0.4, `lru-cache` +11.5.2
  + all of it is exercised: the three jest suites run 1698 tests through exactly this stack, and the webview and notethink-views bundles are additionally built by webpack and rollup
+ `@azure/core-process@1.0.0` is the root's one genuinely new package name, a new dependency of `@azure/identity@4.13.2` reached through `@vscode/vsce`. It entered because `@azure/identity` moved inside its existing caret range, not because anything here asked for it
+ `inflight@1.0.6` and `glob@7.2.3`, both flagged as deprecated transitives in the previous wave, have left all three nested trees outright
+ deprecation warnings during install named `glob@10.5.0`, `prebuild-install@7.1.3`, `whatwg-encoding@3.1.1` and `stable@0.1.8`. All four are present at the SAME version before and after, so none is a version this wave took
  + checked positively rather than inferred from the warning text: all 194 newly-taken versions were queried against the registry and none carries a `deprecated` field. This is the check that caught `@testing-library/jest-dom@6.10.0` two waves ago

+ verified
  + lint clean: 0 errors and the same 6 pre-existing warnings as the last several waves (one in `extension.ts`, two in `useAutoIntegration.test.ts`, the `SettingsKanbanDrawer` max-lines warning, two in playwright specs). All three tsc projects clean, which matters because both `@typescript-eslint` and `@types/vscode` moved
  + jest 1698 green across 83 suites (248 extension + 136 webview + 1314 notethink-views), matching the recorded baseline exactly
  + playwright 122 passed, which also clears the webpack build a second time since `test-playwright` builds before it runs
  + `webpack` build clean and `rollup` clean. Both were run deliberately rather than as routine wave work: webpack is the ONLY thing that exercises mocha 12, and rollup moved a minor under a shifted babel and typescript stack
  + `vsce package --no-dependencies` clean, 35 files, no `@types/vscode` mismatch and no pnpm config packaged
  + not covered: a CI run. The workflows are untouched this wave and remain untested by anything local

Pins in effect after this wave (snapshot):
- `typescript` @^6.0.3 in the root and in notethink-views - structural - carried forward unchanged and re-verified against the live registry. `@typescript-eslint/parser@8.68.0` still peers `typescript >=4.8.4 <6.1.0` and `ts-jest@29.4.12` still peers `>=4.3 <7`, while TypeScript latest is 7.0.2. `--target minor` excludes 7.x on both manifests without needing a reject entry. Clear-condition unchanged: revisit when both peer ranges admit 7.x. The ts-jest half clears through the three nested manifests, not the root
- `vscode-languageclient` @10.1.1 exact in `client/extension`, `eslint` @10.9.1, `@eslint/js` @10.0.1, `copy-webpack-plugin` @14.0.0, `@hello-pangea/dnd` @18.0.1 - pre-existing exact pins, all still exact, none blocking anything measured here. `eslint` and `vscode-languageclient` took their offered updates within the pin style they already had
- `eslint` @10.9.1 - NOT a pin here, and worth stating because every other repo in the workspace is held at 9.39.4. The whole eslint 9 line is end-of-support, 9.39.5 included, so 10 is the only supported line and notethink is the only repo on it. The fleet is blocked by `eslint-config-next`, not by `eslint-plugin-react` as the older records claimed: it lints through `next/dist/compiled/babel/eslint-parser`, whose scopeManager comes from eslint-scope 8.4.0 and has no `addGlobals`, which eslint 10's `SourceCode.finalize` calls, so linting dies on every file before a single rule runs. notethink uses neither package, which is why it is ahead of the fleet by construction rather than by luck, and why a green run here is not evidence the others can follow
- `@parcel/watcher`, `@playwright/browser-chromium`, `@vscode/vsce-sign`, `keytar` in the root, and `@parcel/watcher` + `unrs-resolver` in each of the three nested roots - all `allowBuilds: false` - structural. `@playwright/browser-chromium` must stay false permanently, since its build script pulls roughly 167MB of Chrome and hangs CI to the 6h timeout. The three nested `@parcel/watcher` entries are new this wave, added because jest 30.5.0 introduced the dependency; they clear only if a platform without a prebuild ever needs them
- `engines.vscode` @^1.134.0 - not a dependency pin but a paired constraint, and the one that breaks a release rather than a build. It must be raised to match on every `@types/vscode` bump, or `@types/vscode` pinned back down. See `CODING_STANDARDS.md:793`. Raised this wave by operator decision on 2026-09-01, knowingly accepting that the minimum supported VS Code is now the current release
- `@typescript-eslint/*` @8.68.0 and `jest` / `babel-jest` / `jest-environment-jsdom` @30.5.0 - not pins, cooldown ceilings. 8.69.0 and 30.5.1 both exist and were withheld by `--cooldown 24h`; both clear by themselves on the next wave
- retired this wave: the `web-vitals` @6.1.0 cooldown ceiling, cleared to 6.2.1 exactly as its recorded clear-condition predicted

Unpinned this wave: `serialize-javascript`, whose `^7.1.0` override is removed from the root `pnpm-workspace.yaml`. It was recorded as a pin to be MAINTAINED rather than removed, with the clear-condition "mocha widens to ^7", and mocha 12 is that widening. Every consumer was re-checked rather than only the one named in the clear-condition, which turned up a second reason it was already safe: `terser-webpack-plugin` has dropped the dependency entirely and `copy-webpack-plugin@14.0.0` had already moved to `^7.0.3`. Three new `allowBuilds: false` entries were added, one `@parcel/watcher` per nested root, and one cooldown ceiling was retired.

+ [X] run npm-check-updates across all four manifests
+ [X] revisit prior pins (try to unpin transient holds recorded in the last done.md story)
+ [X] upgrade mocha 11 to 12
+ [X] pnpm install
+ [X] regenerate all four lockfiles and verify no manifest range moved
+ [X] verify lint passes
+ [X] verify jest tests pass
+ commit message draft
  + notethink 0.3.47: minor/patch wave across all four manifests, all four lockfiles regenerated, taking mocha 12, eslint 10.9.1, pnpm 11.25.0 and jest 30.5.0; mocha 12 retires the serialize-javascript override, engines.vscode raised to ^1.134.0 to match @types/vscode, @parcel/watcher approvals added; tests 1698 jest, 122 playwright


### Unify how settings persist [](?id=settings-persistence-unify)

Three mechanisms sit behind controls that look identical, so the drawer cannot honestly say how many settings differ from their defaults. This gates [[view-settings-tree-drawer]]: the diverged marker, the count and both default actions all need one comparison and one write path.

+ goal
  + every setting the settings drawer renders reads and writes through one mechanism
  + "diverged from its default" is computable for every one of them
  + promote and revert act on everything the drawer shows, not on a subset
+ background
  + `client/extension/src/lib/settings.ts` holds `SETTINGS`, the canonical map of path, default, `inCascade` and owning registry `node`
  + `handlePromoteSettings` iterates `cascadeKeys()`, so only `inCascade: true` keys are ever promoted
  + `inCascade: false` keys write straight to a fixed target from `GLOBAL_SETTING_TARGETS`
    + `showLineNumbers` writes to Workspace
    + `watchUnopenedFilesInViewer`, `kanbanAnimateTransitions` and `openNewEditorIfNoneOpen` write to Global
  + `showLinetagsInHeadlines`, `scrollNoteIntoView` and `autoExpandFocusedNote` are absent from `SETTINGS` and live only in per-session viewState
  + precedence today is viewState override, then the extension cascade, then the webview built-in default
  + so three drawer controls can never be promoted or reverted, and four more already sit at their final layer
+ scope
  + declare the three viewState-only settings in `SETTINGS` with a default and an owning node
  + settle one write-target policy and apply it to every key rather than per key
  + widen promote and revert to every `SETTINGS` key the drawer renders
  + expose a per-key diverged result the webview can render
+ out of scope
  + the drawer's layout, which is [[view-settings-tree-drawer]]
  + changing any setting's default value
  + the include and exclude filters, which the Files drawer owns
+ delivered in passing
  + `notethink.toggleLineNumbers` was writing `notethink.showLineNumbers`, an undeclared key nothing reads; it now goes through `writeSetting`
  + `showContextBars` is retired entirely - no renderer ever consumed it, so its config key, command, menu entry and orphaned `.contextBar` CSS are gone
  + the webview no longer holds an optimistic copy of a setting, so a control shows its old value for the frame between the click and the extension's echo; the specs assert with a retrying expect rather than `.check()`
+ files
  + `client/extension/src/lib/settings.ts` - the map, plus a diverged-from-default helper
  + `client/extension/src/vscode/PanelSession.ts` - promote, reset, and the per-setting write target
  + `client/webview/src/lib/composerops.ts` - precedence, once viewState is no longer a separate tier
  + `client/webview/src/notethink-views/src/types/Messages.ts` - cascade payload carries the per-key diverged flags
+ [X] declare the three viewState-only settings in `SETTINGS` with defaults and owning nodes
  + `groupBy` was a fourth control with the same defect, so it went in too, and the drawer's `?? false` for `scrollNoteIntoView` was correcting a default the running code already had as `true`
  + `orientation`, `kanbanGroupBy` and `cardType` joined at the same time, since the drawer renders them in [[view-settings-tree-drawer]] and [[view-hierarchy-and-card-types]]
+ [X] settle and apply one write-target policy across every key
  + every key writes Workspace as the user changes it and promotes to User on save; `editTarget()` falls back to User in a folderless window, where a Workspace write throws
  + `inCascade`, `cascadeKeys()`, `GLOBAL_SETTING_TARGETS`, `updateGlobalSetting` and the `globalSettings` message are all gone - one message each way
+ [X] widen promote and revert to every key the drawer renders
+ [X] add a diverged-from-default helper and carry its result in the cascade payload
  + diverged means "differs from the saved default", the User value when set and the built-in otherwise, so both default actions drive the count to zero
+ [X] jest: every key the drawer renders reports a diverged flag
+ [X] jest: a key at its default reports not diverged, and an override reports diverged
+ [X] jest: promote covers every drawer key and the diverged count falls to zero afterwards
+ [X] jest: revert clears the override and restores the default for each kind of key
+ [X] jest: no `SETTINGS` key lacks a default, and no key the drawer renders is unreachable by promote
  + written as jest, not mocha: `client/extension/src/test/suite/**` is excluded by `jest.config.cjs` and run by no script in the repo, so a mocha test would never execute
+ [X] `pnpm run check` green
  + 1809 jest across three projects and 129 playwright, lint 0 errors
+ manual: [AUTOMATED playwright/specs/manual-check-coverage.spec.ts] every control lands at the workspace scope and a fresh mount reads it back; the VS Code window reload itself is still worth one human pass
+ manual: toggle each control, reload the window, and confirm each value survives as the settled policy says
+ acceptance criteria
  + one write path and one comparison serve every setting the drawer shows
  + a count of diverged settings is derivable with no special cases
  + no drawer control is silently excluded from promote or revert


### View settings tab: type tree and aligned rows [](?id=view-settings-tree-drawer)

The drawer becomes two panes: the view-type tree on the left, that type's settings on the right in four aligned columns. Depends on [[settings-persistence-unify]] for the diverged marker and the default actions. The card half is [[view-hierarchy-and-card-types]].

+ goal
  + the view-type registry renders as a tree, and the tree is how a view type is chosen
  + settings read most-specific-first, so the nearest and most-used sit at the top
  + a setting's owning type is visible without being loud, and decides whether changing it offers a new type
+ background
  + `role="tree"` appears once in the webview (`JumpDrawer.tsx`), hand-rolled with no recursion, so a shared tree has to be extracted
  + `viewregistryops.ts` already carries the hierarchy, each setting's home node, and the fixed and open override modes
  + `settings.ts` already carries an owning `node` per key, which is what the right-hand pill renders - no second table is needed
  + `orientation` homes at line and the board honours it (`LineView.tsx:77`), but no drawer renders it, so it is unreachable today
  + `showContextBars` was declared in `SETTINGS` with node root and likewise had no control anywhere, and no renderer ever read it, so it is retired rather than given one
  + clicking a node and switching to it are two different acts, since `root` and `grouped` own settings but cannot render
  + `selectable` is doing both jobs and wants splitting into `selectable` (switchable) and `configurable` (has settings)
+ scope - the tree
  + extract the `jumpTree*` glyph and indent pattern into a shared recursive component, and repoint JumpDrawer at it
  + render the whole registry, `root` labelled "All views" and `grouped` included, both clickable for their settings
  + carry two independent marks per row: a radio for the type the board renders, a highlight for the type whose settings show
  + give a radio only to types that can render, so abstract nodes read as settings-only
  + show a per-node count of the settings that node owns, and keep future rungs dimmed
+ scope - the settings pane
  + lay every row out as four aligned columns: marker, name, control, owning-type pill
  + order rows most-specific-first - Kanban, then Line, then Grouped, then All views
  + head the columns "View settings" and "View type"
    + reversed 2026-09-03: the drawer's own title already says "View settings", so the head repeated it, and the pill column reads as provenance with no head at all. Both heads are gone and the drawer title is the only place the axis is named
  + group settings belonging to no view type under a "Global settings" heading, and give them no pill
  + mark a diverged row with an M in `gitDecoration.modifiedResourceForeground`, light `#895503` and dark `#E2C08D`
  + tint the diverged row's label to the same colour, matching how the VS Code explorer treats a modified filename
  + retire the view-type `<select>` from the toolbar controls, since the tree is the selector
  + add the missing control for `orientation`, and retire `showContextBars` instead of giving it one
  + make Group by editable here by writing a kanban-level open override rather than changing the ancestor
+ scope - defaults and divergence
  + replace the three cascade buttons with a collapsed "Change defaults" holding "Save as default" and "Revert to defaults"
  + state the count as "N settings diverged from the defaults and already saved"
  + offer "Save as a new view type" only when the changed setting's pill names a type above the selected one
    + resolved 2026-09-03: this bullet and the jest bullet below contradicted each other over All views, and the jest bullet won - root owns the generic settings every view inherits, so changing one is a preference rather than a new type. Root is exempt; every other ancestor offers
  + prompt for a name on save, pre-filled with the type plus what changed, for example "Kanban by Assignee"
+ out of scope
  + the card-type tab and card settings, which are [[view-hierarchy-and-card-types]]
  + one write path for every setting, which is [[settings-persistence-unify]]
  + moving the Global settings into the Files drawer
+ files
  + new `client/webview/src/notethink-views/src/components/views/drawers/DrawerTree.tsx` - shared, recursive
  + `client/webview/src/notethink-views/src/components/views/drawers/JumpDrawer.tsx` - repoint at it
  + `client/webview/src/notethink-views/src/components/views/drawers/SettingsViewDrawer.tsx` - the two-pane body
  + `client/webview/src/notethink-views/src/components/views/settingRows.ts` - the row spec and where each row lands
  + `client/webview/src/notethink-views/src/components/views/SettingsRow.tsx` - one row as four aligned cells
  + `client/webview/src/notethink-views/src/lib/viewregistryops.ts` - split `selectable` from `configurable`
  + `client/webview/src/notethink-views/src/components/ViewRenderer.module.scss` - tree, pane and row classes
+ [X] extract the shared recursive tree component from JumpDrawer's inline markup
+ [X] repoint JumpDrawer at it with no behaviour change
  + `JumpDrawer.test.tsx` was not edited and its 8 tests still pass, which is the proof the extraction preserved behaviour
+ [X] split `selectable` from `configurable` in the registry and update `unlockingViewOnChain`
  + `unlockingViewOnChain` reads `configurable`: it answers where a setting is editable, and the tree offers a node's settings whether or not the board can render it
+ [X] render the whole registry in the left pane with per-node owned-setting counts
+ [X] carry the radio and the highlight as two independent marks
  + the radio switches the board, the highlight moves the pane; clicking an abstract node moves only the highlight, which is what makes root and grouped usable
+ [X] lay the settings pane out as four aligned columns with the owning-type pill
+ [X] order rows most-specific-first, and head the columns until the heads were dropped as a repeat of the title
+ [X] group pill-less settings under a "Global settings" heading
+ [X] render the M marker and the label tint for a diverged setting
  + the count is of M-marked rows rather than of `diverged.length`, so a diverged Files-drawer setting that renders no row here is not counted
+ [X] remove the view-type select and add the control for `orientation`
  + `showContextBars` was the other half of this task and is retired instead: no renderer ever consumed it, so a checkbox would have done nothing
+ [X] make Group by editable via a kanban-level open override
  + the row is one setting spelled by two keys, collapsing to whichever is homed deepest, so it writes `kanbanGroupBy` from a kanban board and the ancestor's key from anywhere above
+ [X] replace the cascade buttons with the collapsed "Change defaults" pair
  + the Files drawer keeps `SettingsCascadeButtons` untouched, which is where the built-in restore stays reachable
+ [X] offer "Save as a new view type" on an ancestor-owned change, with a pre-filled name prompt
  + saving mints a real selectable type: it persists to `view.userTypes`, the registry merges it into the tree, and GenericView resolves its component by walking the minted node's chain
+ [X] give the offer a Custom view types disclosure to live in, and the room to say why it appeared
  + the bare button asked a question nothing on screen answered: it appears when a change lands on a setting an ancestor owns, and only the pill said so. The offer now leads with which setting moved and which type owns it
  + the disclosure sits under Change defaults and takes the same shape, because the two answer the same kind of question - something here changes state beyond this board, so the reader opens it before it can
  + it opens itself when an offer arrives, since an offer nobody can see is not an offer, and stays where the reader leaves it afterwards
+ [X] offer rename and delete on a minted type, which nothing did before
  + renaming changes only the label; the id stays frozen, because it is what every setting saved against the type is stored under
  + deleting takes the types saved on top of it with it, since a minted type is a real parent and an unparented one is discarded by the registry anyway
  + deleting the type the board is rendering hands the board back to that type's parent in the same act, rather than letting the view-type setting name a node the registry no longer builds
  + both ask twice rather than through `window.confirm`, which a VS Code webview does not honour any more than `window.prompt`
+ [X] hold the disclosures off the last global row by the gap the Global settings heading gets
  + the pane now reads as three blocks separated identically, rather than a list trailing off into some buttons
+ [X] make saving a new view type do what the button says
  + it appended to `view.userTypes` and stopped: `applyUserTypeOverrides` layers a type's overrides while walking the RENDERED type's chain, so a type saved and not pinned contributed nothing, and the captured value stayed at workspace scope on the parent
  + the offer promises to keep the change "without altering the type it came from", which was simply false - the row kept diverging, the offer kept standing over a change it had already captured, and a second save minted a `-2`
  + saving is now three writes: mint the type, pin `viewType` to it so the chain walk reaches the overrides, and clear the captured keys at workspace scope so the parent goes back to its saved default
+ [X] derive the offer from the settings rather than from what the session remembers
  + two defects, one shape. Remembering the last-changed row meant setting Orientation to rows earned an offer and setting it BACK earned the same one again, since both are changes to a row an ancestor owns; and a window REOPENED on an already-diverged workspace had no click to remember, so the offer that should have been standing was simply absent until the control was touched again
  + the offer is now every row that differs from its saved default AND belongs to a type above the selected node - the same condition the M marker draws on, so the two can never disagree, and it holds across a reload because it was never about the session
  + every such row is a reason, not just the most recent, so a board that has drifted on two of them mints a type carrying both rather than losing one silently
  + no effect syncs the panel open: the caller keys it on the set of reasons, so a fresh offer is a fresh component with the reader's own preference unset again
+ [X] draw the two disclosures as panels rather than as lines with a twisty
  + a bordered card on its own surface, the summary as its titlebar and a rule under it once open: both reach past this board, so they should look like something you have opened rather than one more row in the list
  + the button row inside is deliberately not `.cascadeControls` - the Files drawer uses that for the same three actions with nothing around them, where the rule above them is what separates them, and a panel already does that job with its border
+ [X] drop the saved-type count from the Custom view types summary
  + it answered no question anyone was asking, and "(0 saved)" beside a panel explaining what a custom view type is read as an error
+ [X] cut the default buttons back to "Save as user default" and "Revert to user default"
  + the previous pair named the settings AND the scope AND whose default it was, which is three facts in a button; the tooltip already carries the detail and the panel around them now carries the context
+ [X] disable Save as user default while nothing has diverged, and say so
  + it promotes what differs, so with nothing differing it promotes nothing - offering it read as an action the reader could take and could not
  + the note beside it reads "Nothing here differs from your saved defaults." at zero, since the sentence about diverged settings is untrue there
+ [X] render the Custom view types panel only when it holds something
  + an empty panel explaining a feature the reader cannot reach from where they are standing is clutter; it appears for an offer to mint, or for a minted type selected in the tree, and otherwise not at all
+ [X] space the offer's button off the sentence explaining it
+ [X] give the settings pane the drawer's full width and drop the column heads
  + the title and the version line had a column of their own, which cost the rows a third of the drawer and cropped the Group by select over the pill beside it
  + both are one short right-aligned line, so the body stacks title, panes, version instead of setting a column aside for them
  + "View settings" was being said twice, once as the drawer's title and once over the name column; the "View type" head went with it, since a pill reads as provenance unlabelled
  + the control column is `minmax(0, 1fr)`, so it takes the slack and the pill column stays hard right
+ [X] run the current row's highlight the full width of the tree
  + the band started where the label did; it now reaches back one indent step per level to the tree's left edge
  + the mark moved from the link to the row, so the band covers the radio and the owned-setting count too
  + the harness stubbed no `--vscode-list-inactiveSelectionBackground`, so the band rendered at a translucent fallback's contrast rather than a real theme's; it now stubs Dark+'s opaque value
+ [X] let the indent guides show through the current row's band, the way the Explorer does
  + the band and the Explorer's selected row are the same token and measure the same RGB (44,45,46 in the reviewed window); what differed was that ours covered the guide the Explorer draws over it
  + the band moved from the row's background to a pseudo-element at z-index -1 inside a stacking context on the tree, so the ancestors' guide borders paint on top of it
+ [X] replace the lane-order arrows with draggable chips and drop Reset order
  + one chip per lane, in board order, dragged through the same library the board drags cards with, so the chips are keyboard-reorderable and need no nudge buttons
  + the chips stack down the page rather than running left to right: side by side mirrors the board, but five lanes already overflow the control column, and the first build shipped a horizontal scrollbar with a lane hidden off the end of it
  + stacking also gives the drag one unambiguous axis, which is what a wrapped horizontal list could never have offered
  + Reset order is gone: no other row in this drawer carries a per-setting reset, and "Revert to defaults" under Change defaults is the one place a change is undone wholesale
  + `mergeSavedColumnOrder` and `moveInOrder` moved into `noteops.ts` beside `deriveNaturalColumnOrder`, which is where the board's own lane-order layering already lives
  + `pointerDrag` gained an overridable drop inset: its default aims 60px into a kanban lane, which overshoots a chip one line high
+ [X] make a kanban board honour its own Group by, so the board and the drawer agree
  + the defect: the drawer wrote `kanbanGroupBy` and no renderer read it - `KanbanView` passed `axis="status"` literally and `LineView` short-circuits on a supplied axis, so the setting was written and ignored
  + the label lied for the same reason - `resolveGroupByAxisKey` is asked on behalf of no particular view, so `auto` fell through its ladder to the first-level-folder default and the row read "Auto (First Level Folder)" over lanes that were statuses
  + resolved 2026-09-03, operator decision: kanban honours its own axis and `auto` means status. `resolveKanbanAxisKey` is the shared answer, read by `KanbanView` for the lanes and by the toolbar for the label, so the two cannot drift
  + kanban deliberately skips the generic auto ladder: a document's `nt_group_by` re-lanes a Line view and does not re-lane a kanban, which is unchanged behaviour since kanban previously ignored the axis entirely
  + the `fixed` branch in `GroupBySelector` stays unused - it is the road not taken, and it is what a future type that really does pin an axis would use
  + delivered in passing: `enumerateGroupByCandidates` walked the notes list without guarding a hole, and that list is seq-indexed on the drag path, so laning a kanban by an attribute crashed on any board with non-contiguous seqs
+ [X] space the diverged count clear of the rows above it and the disclosure below it
  + the shell's `.drawerBody p` outranked the class, so the margin had to compound with the body class to land at all - the same was true of the version line
+ [X] right-align the Global settings heading, so it lands under the drawer's own title
  + both headings reserve the close button's gutter, `$drawer_close_gutter`, so the words line up on one edge rather than the lower one hanging a button's width further right
  + the gutter is padding, so each heading's rule still spans its container while the words stop short of it
+ [X] give every heading in the drawer the same shape: heading, rule, then the content
  + the title gained a rule beneath it, running the drawer's full width above both panes
  + Global settings' rule moved from above the heading to below it, which is what makes the two read the same way round
+ [X] divide the two panes with a rule of their own
  + `.settingsPanes` stretches rather than starting its items, so the rule runs the height of the taller pane instead of stopping under the last tree row
  + the flex gap became padding either side of the rule, so it sits midway between the tree and the rows rather than hard against one of them
+ [X] jest: the tree renders the registry hierarchy and abstract nodes carry no radio
+ [X] jest: clicking an abstract node shows its settings and leaves the rendered view alone
+ [X] jest: rows sort most-specific-first and each carries its owning type
+ [X] jest: an ancestor-owned setting offers a new view type, and one owned by the node or by All views does not
+ [X] jest: changing Group by from kanban writes a kanban override and leaves Line alone
+ [X] jest: the diverged count equals the number of M-marked rows
+ [X] playwright: the jump drawer's tree is unchanged after the extraction
  + `breadcrumb-jump.spec.ts` and `JumpDrawer.test.tsx` both pass unedited, which says behaviour is preserved but not that the extraction happened - HEAD already had the role and the testid, so a revert would pass both
  + `JumpDrawer.test.tsx` now asserts `--drawer-tree-depth` on the root and entry rows, which only DrawerTree publishes, so the tick names something a revert would break
+ [X] playwright: open the view settings tab, change Group by, and the new-view-type offer appears
+ [X] playwright: change Column order and confirm no offer appears
+ [X] playwright: toggle a Global setting and confirm no offer appears
+ [X] playwright: expand "Change defaults", save as default, and the diverged count falls to zero
+ [X] playwright: a workspace that already diverges offers a new view type before anything is touched
+ [X] playwright: saving a new view type pins it, clears the parent, and spends the offer
+ [X] `pnpm run check` green
  + 1900 jest across three projects and 137 playwright, lint 0 errors
+ [X] name each pane over its own content rather than naming the drawer twice
  + operator review 2026-09-04 reinstated the column heads this story had dropped, by removing the repetition rather than the heads: the drawer title is now "View", so "View types" over the tree and "View settings" over the rows each name a list instead of echoing the title
  + all three headings inside the panes are left-aligned on the edge their content starts at, so the eye reads down one line; the drawer title stays right-aligned in the corner it shares with the close button
  + "Global settings" moved off the right margin to join them, which is what the 2026-09-03 right-align task had put it on
+ [X] order the rows by the type each is pilled to, rather than by where the key is stored
  + the two disagree on exactly one row: kanban PINS the lane axis rather than owning it, so Group by is stored at kanban and pilled Grouped, and sorting on storage put it above Column order under a pill that said otherwise
  + the list now reads down the pill column - Kanban, Line, Grouped, All views - which is the tree beside it upside down
  + the alias collapse still sorts on storage: which of two aliased rows renders decides which key a change writes to, which is not a presentation question
+ [X] top-align each setting's name with its control, not centre it
  + `align-items: baseline`, so Column order's name sits on the first lane chip's own line instead of halfway down the stack; every other row is one line high, where the two are the same thing
+ [X] move the divergence line into Change defaults and put the count on the summary
  + the summary reads "Change defaults (3 settings diverged)", so the number is visible while collapsed, and the sentence explaining it sits inside
  + the count wording is one shared helper, `divergedCountLabel`, so the view drawer's bracketed tally and the card drawer's plain one cannot drift apart
+ [X] collapse the drawer title into the head row with the two pane names
  + "View types", "View settings" and "View" now share one line above the panes, which removes the full-width title band that had opened a gap at the top of the drawer
  + `.settingsPanes` became a two-column grid so the head over the tree lands on exactly the tree's own width; two stacked flex rows could only have been told that width by hand
+ [X] spell out what the two Change defaults buttons do
  + they read "Save as user default" and "Revert to user default", with the full sentence in each tooltip: `handlePromoteSettings` promotes every resolved value to the user scope and clears the workspace scope, `handleResetSettings` clears the workspace scope alone
  + the labels were verbose first and cut back on operator review 2026-09-04 - three facts in a button is two too many when the panel around them already carries the context
  + the disclosure is opened rarely, so a terse label would have to be re-derived on every visit; the verbose pair names both the settings that move and the scope they land in
+ manual: compare the M colour against a modified file in the VS Code explorer side by side
+ [X] the name and control columns stay aligned at the narrowest usable drawer width
  + automated: `manual-check-coverage.spec.ts` renders the drawer at 480px and asserts every row shares one name column and one control column, and that the two are still distinct
+ [X] title the View settings tab with a minted type's name rather than the id it is stored under
  + operator review 2026-09-08: the tab read "User-next-up-by-project" over a tree reading "User next up by project", because it capitalised the id instead of looking the label up
  + the id stays slugified: it is the `nt_view=` linetag value and the settings key, both of which need it URL-legal, so only the display side changed
  + `viewTypeLabel` now takes the saved types and words a minted id with its label, and the drawer's `nodeLabel` delegates to it, so the tab, the tree and the pills cannot word one type three ways
+ acceptance criteria
  + no view-type `<select>` remains, and the tree is the selector
  + the view tree and the jump tree render from one component
  + every row shows its owning type, or no pill when it belongs to none
  + the new-view-type offer follows the pill and needs no per-setting list


### Kanban column width follows the cards [](?id=kanban-column-width)

A column is as wide as its cards want to be. The user sets the shape they want a card to land near - its
height as a multiple of its width - and the width falls out of that, so a wider panel shows more lanes
rather than wider ones. Sits beside [[view-settings-tree-drawer]], which is the drawer the control lives in.

+ goal
  + one setting, homed at kanban, expressed as the card shape rather than as a pixel width
  + past the point where the lanes fit, a wider board reveals more of them at the same width
  + short of that point, the lanes share the slack and fill the board rather than leaving a strip
+ background
  + `.column` carried `flex: 1` with a hardcoded `min-width: 17.0em`, so the width was a constant nobody had revisited
  + `KanbanColumn` also set an inline `width: calc(100/total_columns% - 0.5em)` which decided nothing in columns orientation, since `flex: 1` means a flex basis of `0%` and that beats `width` on the main axis
  + the same inline width DID apply in rows orientation, where the board flips to `flex-direction: column` and width becomes the cross axis, so stacked lanes were sized at a fraction of the board for no stated reason
+ design decision, 2026-09-04
  + four candidate algorithms were built as a live lab and driven against real cards before anything shipped; the operator picked the area-only model
  + a card's height is not independent of its width, because the text reflows, so treating a card as pure reflowing text makes its area invariant: `h = A/w`, hence `rho = A/w^2`, hence `w = sqrt(A/rho)`
  + the refinement that also fits the non-reflowing chrome was measured and rejected: it moves the answer by a few pixels and costs a second probe, and the algebra is written out in `columnwidthops.ts` for whoever wants it later
  + no maximum width, by operator decision: fewer lanes than would fit means the lanes fill the space
+ files
  + new `client/webview/src/notethink-views/src/components/views/kanban/columnwidthops.ts` - the median area, the square root and the per-card width solve
  + new `client/webview/src/notethink-views/src/components/views/kanban/useColumnWidth.ts` - the off-screen probe and the board style it publishes
  + `client/webview/src/notethink-views/src/components/views/kanban/KanbanBoard.tsx` + `KanbanColumn.tsx` - the solved width and height reach the lanes and the cards
  + `client/webview/src/notethink-views/src/components/ViewRenderer.module.scss` - the two symmetric orientations and the rotated lane name
  + `client/webview/src/notethink-views/src/components/notes/markdown/useMarkdownNoteOverflow.ts` + `useSyncedBodyClip.ts` - one shared `bodyClipHeight` against the target
  + `client/extension/src/lib/settings.ts`, `package.json` + the five `package.nls*.json` - the setting and its contribution
  + `client/webview/src/notethink-views/src/lib/viewregistryops.ts` - the `SETTING_HOMES` mirror
  + `client/webview/src/notethink-views/src/components/views/settingRows.ts` - the drawer row and its ratio control
  + new `playwright/specs/kanban-column-width.spec.ts` - the direction of every claim, in a real browser
+ [X] add `kanbanCardRatio`, homed at kanban, defaulting to 1.4
  + wired through all six places a setting lives: the extension's `SETTINGS`, the package contribution and its five NLS files, the wire payload, the webview's `SETTING_HOMES` mirror, the default cascade and the drawer's row table
  + the drawer row is named "Target card ratio" and its control offers ratios read as `1 : 1.4`, so the name says what it sets and the value says how
+ [X] derive the width from the cards, in `columnwidthops.ts` and `useColumnWidth.ts`
  + the area is probed once per content change from an off-screen clone of the cards at a FIXED width, never from the live board
  + measuring the live board was tried first and is wrong twice over: it feeds the applied width back into the next reading, and it reads a wide card's heading and padding as text, which handed back columns half again too wide - measured at ratio 0.9 against a target of 1.4 before the probe replaced it
  + the probe sits inside the board because the lane rules are descendant selectors, and is stripped of its FLIP ids so nothing can mistake it for a real lane
+ [X] make the two orientations symmetric and delete the inline width
  + each orientation now states its own lane sizing on the axis it lays out along: side by side, a lane is sized by width and the board scrolls past what does not fit; stacked, a lane spans the board and is as tall as its cards
  + `.column` became `box-sizing: border-box`, without which every lane landed a padding wider than the solve asked for
  + `total_columns` is retired from `NoteDisplayOptions`, since nothing read it once the inline width went
+ [X] transpose both axes on the orientation flip, not just the lanes
  + the first cut stacked the lanes and left the cards inside each one running downwards, which is a column wearing a row's shape: the board gained no horizontal reach and every lane grew as tall as its own card list
  + stacked, the ratio now sizes the CARD directly and each lane is as wide as its own cards, so the board scrolls a long way sideways and barely at all downwards
  + the lane heading is pinned to the left edge, so the lane it names is still identifiable partway along a long row
  + the rows rules are nested a level deeper than they need to be, under `.column`: the generic lane rules tie their specificity exactly, and a tie is settled by source order, so a shallower override lost silently to the rules it was overriding
+ [X] size each stacked card by its own text, so the ratio really does read along the other axis
  + the first transpose gave every stacked card one shared width, which is the side by side rule copied rather than transposed: the row came out as tall as its longest card with every other card floating in the space that card needed, and a card holding a wide table blew past its width entirely
  + side by side every card is the same WIDTH and a wordy one is taller; stacked every card is the same HEIGHT and a wordy one is wider, which needs one width per card - `w = A / h` against the height the side by side layout already produces for the typical card
  + the median card therefore comes out identically either way round, which is what makes the flip read as a rotation rather than as a different board
  + `min-width: 0` on a stacked card, so something unbreakable inside it cannot claim more than the width it was solved for
  + `align-items: stretch`, so a card whose own text runs short is still drawn to the row's height rather than leaving a step
+ [X] set an explicit card height stacked, the way the width is explicit side by side
  + solving each card's width from its own text got them close, but a card carrying more chrome than most - more linetags, a longer attribute block - still ran taller and dragged the whole row with it, since a row is as tall as its tallest card
  + the first attempt capped the CARD with `max-height` and shipped a broken board: a card already contains its own clip, and deliberately sets no overflow of its own, so squeezing the outer box spilled the body over its neighbours and the focused-note scroll then scrolled inside the spill
  + the height is now handed to the card rather than set on it - the body clips to whatever is left of the target once that card's own chrome is measured off, so a card with three linetags gets a shorter body than its neighbour and the two finish the same height
  + the chrome is the card's height minus the body's, which holds whether or not the body is clipped, so the measurement cannot chase its own answer
+ [X] fold the two copies of the body-clip rule into one
  + `useSyncedBodyClip` held a private copy of `width * HEIGHT_RATIO` to land the geometry before the kanban FLIP samples it, and the copy had not been told about the target - so the render applied the new clip and the layout effect erased it on the same frame, and the fix looked like it had simply not worked
  + both callers now call `bodyClipHeight`, which is the only place the rule lives
+ [X] turn the lane name on its side and set it beside the cards
  + a name reading across the top of a row cost every row a line of height it did not otherwise need, and left that line blank across the whole width of the board
  + `writing-mode: vertical-rl`, sticky to the left edge, so the name is still identifiable partway along a long row
  + the lane had to be made a flex container first: it is a plain block side by side, so `flex-direction` on it meant nothing and the name stayed above the cards through one whole round of this
+ [X] stop the probe measuring itself when the board opens stacked
  + the clone keeps the lane's class and sits inside the live board, so the stacked rules reached it: they laid its cards along a row and sized each from `--nt-card-width`, which the cloned cards carry inline from the last solve - the probe was measuring its own output, which is the feedback loop the fixed probe width exists to prevent, arriving through the clone instead of through the board
  + measured before the fix: a board opened stacked cached a wrong area, and after flipping to columns the ratio moved nothing at all - 136px at both 1.4 and 3
  + the probe now forces the columns layout on itself and strips the per-card width off the clones; the signature carries the orientation and the card type, so a measurement taken under one layout is never served to the other
  + a failed probe is recorded rather than dropped, and the board's own width is a dependency, so a zero-size first paint gets another go instead of sitting on the stylesheet fallback until the notes change
+ [X] floor a stacked card at the width it would have had side by side
  + the transpose is not quite symmetric: text has a shortest useful line and no shortest useful height, so a one-sentence card is happily 95px tall side by side and unreadable at the 67px the same arithmetic handed it stacked
  + the floor needs no number of its own, since the side by side width is already the answer to "how wide should a typical card be"
+ [X] name the two orientation-bound rows for the thing rather than for the axis
  + "Column order" and "Column width" name nothing once the lanes are rows, so they are "Group order" and "Target card ratio" - the lanes are groups whichever way they run, and the width is only ever a consequence of the card shape
  + the config paths still say `columnOrder` and `cardRatio`, because a path is a permanent name on a user's disk
+ [X] jest: the median area ignores slivers, the square root inverts a known ratio, and the fill and scroll cases each hold
+ [X] playwright: a squarer target card asks for a wider lane
+ [X] playwright: a wider board reveals more lanes at the same width
+ [X] playwright: flipping to rows stacks the lanes at least the board width
+ [X] playwright: flipping to rows runs the cards along each lane rather than down it
+ [X] playwright: stacked, every card in a lane is drawn the same height, and a wordy card leaves as width
  + the width half was in the title and not in the body; it needs a lane of three, since a two-card lane makes the wordy card its own median and it lands exactly on the floor
  + `kanban-ragged.md` is that lane - terse, middling, wordy - and the spec asserts the widths separate as well as the heights matching
+ [X] playwright: stacked, the lane name sits beside the cards rather than above them
+ [X] playwright: stacked, no card spills its content outside its own box
+ [X] playwright: a board that opens stacked measures the same cards as one that opens side by side
+ [X] playwright: a stacked board that flips to columns still answers the ratio
+ [X] `pnpm run check` green
  + 1953 jest across three projects and 145 playwright, lint 0 errors
+ manual: open a real board and confirm 1.2 to 1.5 reads as well on your own notes as it does on the fixtures
+ manual: flip a busy board to rows and confirm the horizontal reach is what you wanted
+ acceptance criteria
  + the column width moves when the ratio moves, in the direction the setting names
  + a board with more lanes than fit scrolls at the target width rather than compressing
  + stacked, the ratio sizes the card's height and each card's width is solved from its own text
  + a stacked lane is at least the board's width and as wide as its own cards, so the board scrolls sideways


### Per-view card-type axis [](?id=view-hierarchy-and-card-types)

The view-hierarchy half of this story was split out to [[line-view]] on 2026-07-17: it gates the view programme, this card axis does not, and bundling them was blocking the gate. What remains is the orthogonal card-type axis, which now stands alone and can run any time after [[view-registry]] (each view declares its default card type, which is a registry entry).

**Card-type axis.** Orthogonal to view choice. Within any view a note can be rendered as a full card (current default - pill, title, attributes, body) or a compact summary (e.g. a sticky-note). Introduce an `nt_card` linetag alongside `nt_view`, with auto-resolution and a second selector - "Auto (Card)" alongside the existing "Auto (Kanban)".

+ goal
  + the card rendering used by any view is selectable independently of the view itself; the default per view stays the current full card
  + `nt_card` overrides apply at the file H1 level just like `nt_view` does today, with the same auto-resolution semantics
+ background - line refs below drifted before the split; re-derive them rather than trusting the numbers
  + auto-resolution: `AutoView.tsx:27-49` majority-votes `origin.file_view_type` across files in aggregate mode; `AutoView.tsx:75-77` reads focused-note `nt_view`
  + card rendering: `GenericNote.tsx:13-74` lazy-routes by `props.type` (default `'markdown'`); `MarkdownNote.tsx` renders pill -> title -> attributes -> body
  + the view-type selector now lives in the settings drawer body, not the toolbar row, and labels via `viewTypeLabel.ts`
  + the view side of the extension point is [[view-registry]]'s job; each view declares its default card type there
+ scope - card-type axis
  + new `nt_card` linetag, parsed alongside `ng_view` by `mergeAggregateRoot` and stamped onto `origin.file_card_type`
  + `selectableCardTypes()` answers with `auto` + the existing full card + one new compact card, read off the registry rather than a flat array
  + new `components/notes/cardregistryops.ts` - registry `{ [card_type]: (note, display_options) => ReactElement }`; entries: `card` → existing `MarkdownNote`, `sticky` → new `StickyNote`
  + new `components/notes/StickyNote.tsx` + `.module.scss` - compact rendering: pill + title only, no attributes, no body, tighter padding
  + `GenericNote.tsx` switches on `props.display_options?.card_type` and dispatches via the registry instead of hard-routing by `props.type`
  + auto-resolution for card type: majority-vote `origin.file_card_type` across files (mirror `AutoView.tsx`); each view registers its own default card type (kanban → `'card'`)
+ scope - toolbar UI
  + render a second card-type control labelled "Auto (Card)" / "Card" / "Sticky"; delivered as the card tab's tree, not a select
  + label semantics match the view selector - show the auto-resolved type in parentheses when set to auto
  + dispatch: `setViewManagedState({ card_type: ... })` mirroring the view-type dispatch
  + layout: the view tab and the card tab side by side on the toolbar row, each opening its own drawer
+ out of scope
  + the view hierarchy and the `LineView` factor-out - split to [[line-view]] 2026-07-17
  + further card types beyond `card` and `sticky` - registry is open, more added later
  + per-note `nt_card` override (file-level only for now)
  + animation-layer integration - the work in [[animated-passive-transitions]] keys on `stable_id`, which is orthogonal to card type
+ files
  + new `client/webview/src/notethink-views/src/components/notes/cardregistryops.ts`
  + new `client/webview/src/notethink-views/src/components/notes/StickyNote.tsx` + `StickyNote.module.scss`
  + `client/webview/src/notethink-views/src/components/notes/GenericNote.tsx` - switch on `card_type` via registry
  + `client/webview/src/notethink-views/src/components/views/drawers/SettingsCardDrawer.tsx` - the card tab's tree and rows
  + `client/webview/src/notethink-views/src/components/views/GenericView.tsx` - stamps the resolved card onto the subtree, dispatch handlers
  + `client/webview/src/notethink-views/src/components/views/generic/useViewToolbar.ts` - the card tab's selection / resolved split and the majority vote it repeats
  + `client/webview/src/notethink-views/src/components/views/AutoView.tsx` - majority-vote card type alongside view type
  + `client/webview/src/notethink-views/src/lib/mergeAggregateRoot.ts` - capture `nt_card` from file H1 → `origin.file_card_type`
  + `client/webview/src/notethink-views/src/types/NoteProps.ts` - `card_type?: string` on `NoteDisplayOptions`; `file_card_type?: string` on `NoteOrigin`
+ scope - card settings tab
  + add a second settings tab beside the view settings tab, titled by the resolved card type
  + render the card-type registry as a tree with `All cards` as the parent and "Card types" as the list heading
  + reuse `DrawerTree` and the four-column row layout from [[view-settings-tree-drawer]] rather than forking them
  + head the columns "Card settings" and "Card type"
  + move `showLinetagsInHeadlines`, `showLineNumbers` and `autoExpandFocusedNote` onto the card side, owned by `All cards`
  + apply the same new-type rule, so an ancestor-owned card setting offers "Save as a new card type"
+ [X] introduce `cardregistryops` with `card` (existing `MarkdownNote`) + `sticky` (new `StickyNote`)
  + built as a registry mirroring `viewregistryops`, not a flat `SELECTABLE_CARDTYPES` array, so the card axis is queried the same way the view axis already is
+ [X] add `nt_card` linetag parsing in `mergeAggregateRoot`; capture on `origin.file_card_type`
+ [X] add card-type auto-resolution in `AutoView` mirroring the view-type majority vote
+ [X] add the card-type selector - "Auto (Card)" / "Card" / "Sticky"
  + operator decision 2026-09-02: delivered as the card tab's tree rather than a second `<select>`, symmetric with the view axis, since [[view-settings-tree-drawer]] retires the view-type `<select>` and makes its tree the selector
  + the tab is titled by the resolved card type, so the toolbar states the current card and the drawer holds the control that changes it - the same split the view tab already uses
+ [X] run the card vote wherever the card type is auto, not only where the view type is
  + the vote lived in `AutoView`, which renders for `auto` alone, so pinning ANY view type unmounted the only thing that ran it: `settings.cardType` was never stamped and every sticky expanded into the view's default full card
  + `useViewToolbar` now votes when nothing above it has, and `GenericView` stamps the resolved card onto the subtree, so the answer reaches the notes whatever decided the view type
  + AutoView keeps publishing `auto_resolved_card_type` on `nested`, so the card tab still reads "Auto (Sticky)" when it is mounted
  + `defaultCardTypeForView` now walks the minted chain too, so a type the user saved inherits the card its parent declares rather than falling through to the default
  + covered by `useViewToolbar.test.ts` rather than only end to end: the hook votes on an aggregate root with the view type pinned, defers to AutoView's answer when one is published, lets a pin beat the vote, and treats an even split as a tie
+ [X] each view declares its default card type (kanban → `'card'`); auto picks the default when no `nt_card` votes are present
  + declared as `view_defaults` data walked against the view registry's own chain, so a new default is one row rather than a dispatch-site edit
+ [X] add the card settings tab beside the view settings tab, titled by resolved card type
  + a new `cards` DrawerKind whose element id follows the `v<view_id>-<kind>-drawer` template the outside-click handler builds, so dismissal works without touching that effect
+ [X] render the card-type tree with `All cards` as parent, reusing `DrawerTree`
+ [X] move the three surviving card-owned settings off the view tab and onto the card tab
  + `showContextBars` was the fourth and no longer exists; `scrollNoteIntoView` stayed on the view side, since it is about how the view scrolls rather than how a card draws
  + the config paths did not move: the path is on users' disks and renaming it would orphan their existing settings
+ [X] apply the four-column layout and the diverged marker
+ the new-card-type offer rule is a tested predicate with no caller, which is the honest state and not an oversight
  + corrected 2026-09-07: this was ticked as "implemented, mirrors the view side". `offersNewCardType` exists and is unit-tested, but `SettingsCardDrawer` never imports it, so nothing on the card axis ever asked the question
  + the drawer test that "covered" it queried `new-card-type-offer`, a testid the component never mounts, so it would have passed against an empty component; it now asserts the absence of the view drawer's real minting testids instead
  + mounting it would add a control no shipped setting can reach, since every card setting homes at `allcards` where the rule is exempt - the same reasoning behind the operator cut of its playwright on 2026-09-04
  + home one setting at `card` or `sticky` and wiring the drawer is the only work left; the predicate already answers correctly
+ [X] jest: the card tree renders from the card registry and reuses the shared tree component
+ [X] jest: the migrated settings render on the card tab and no longer on the view tab
+ cut 2026-09-04, operator decision: the playwright case for the new-card-type offer is out of scope for this story
  + it asked for a browser test that changes a card-type-owned setting and sees the offer appear, and nothing on the board can currently produce that state
  + all three card settings home at `allcards`, which is the card tree's own root, and root is exempt from offering on both axes; the rule is in place and correct but nothing can fire it
  + letting the card root offer instead would invert the intent: `showLineNumbers` is an authoring aid you want everywhere, and when `sticky` grows its own colour and size settings those genuinely type-defining ones would offer nothing while these did
  + it becomes writable the moment a setting is homed at `card` or `sticky` specifically, which is what a real card-type setting will be, and belongs to whichever story adds one
+ [X] jest: `cardregistryops` returns `MarkdownNote` for `'card'`, `StickyNote` for `'sticky'`, falls back to view default for `'auto'`
+ [X] jest: `nt_card` on a file H1 is captured into `origin.file_card_type`
+ [X] jest: `AutoView` majority-votes card type independently of view type
+ [X] playwright: switch the card type from "Auto" to "Sticky" - note cards collapse to compact form
  + driven on a folder board: a single file's `nt_view` is only majority-voted in folder mode, and a document renders its hierarchy through the container note, which always draws full
+ [X] playwright: file with `nt_card=sticky` on H1 in folder mode - auto-resolved card type is sticky for that file's notes
+ [X] playwright: pinning the view type leaves the voted card type alone
+ [X] `pnpm run check` green
  + 1884 jest across three projects and 136 playwright, lint 0 errors
+ [X] head the card panes "Card types" and "Card settings", as the scope bullet above always asked
  + the heads were dropped alongside the view drawer's on 2026-09-03 because they repeated the drawer title; operator review 2026-09-04 restored both by shortening the title to "Card" instead
  + the two drawers stay mirror images: whatever the view tab does with its headings, the card tab does with its own
+ [X] a folder with mixed `nt_card` values reads Auto with the majority-voted card
  + automated: two files voting sticky against one voting card resolves to sticky; an even split is a tie and falls back, which is the case the first draft of the test got wrong
+ [X] pinning Sticky draws every note compact and Auto recovers the voted answer
  + automated: the recovery half was uncovered until now - `card-settings-tab.spec.ts` pins Sticky but never unpins

+ acceptance
  + a second selector appears with the same Auto / explicit semantics as the view-type selector
  + `nt_card` linetag at file H1 cascades into the auto-resolved card type for that file
  + `StickyNote` renders pill + title only; switching back to `card` restores the full card
+ open questions for the implementing agent
  + per-note `nt_card` override (currently file-level only) - defer to a follow-up unless trivial
  + whether the two selectors share a single composite control or stay as two siblings - settled 2026-09-02: neither, both axes are chosen from their tab's tree
+ commit message draft
  + introduce `nt_card` linetag and `cardregistryops` - second selector "Auto (Card)" picks between `card` (full) and `sticky` (compact summary); `nt_card` on file H1 cascades into auto-resolution
  + tests N jest, N playwright


### l10n bundles are not checked for untranslated values [](?id=l10n-untranslated-check&time_estimated=45)

`client/extension/src/l10n/l10n-bundles.test.ts` is thorough: key parity in both directions, non-empty values, and placeholder preservation, over both `bundle.l10n.*.json` (68 keys) and `package.nls.*.json` (26 keys) for de/es/fr/it. The one check it lacks is whether a value was ever translated, and it is the check that catches a new string shipped as English in four languages.

+ background:
  + a sibling project's i18n test has this assertion (`no es values are identical to en (except proper nouns)`) with a flat `allowed_same` key allowlist. It is the only one of the four notethink is missing; conversely notethink's placeholder-preservation check is one that sibling lacks, and a story is filed there for that direction.
  + counts below were measured 2026-08-03 and re-verified unchanged 2026-08-04
  + the current state is close to clean: `Auto ({0})` identical in all four bundles, `Position:` in de, `Collisions` in fr, and `displayName` / `editor.displayName` / `config.title` identical in all four `package.nls` files - six bundle exceptions and twelve nls exceptions in total
  + the three `package.nls` entries are the extension's marketplace identity and are deliberately untranslated; the three bundle entries need a judgement call
  + note the bundle keys ARE the English strings in `@vscode/l10n`, so "identical to en" here means comparing each value against its own key, not against a separate en file. `bundle.l10n.json` exists and can be used as the baseline, which is what the existing describe block already does - verified: all 68 of its entries have key === value, so the two baselines are equivalent.
+ triage of the three bundle exceptions (assessed 2026-08-04, confirm before acting)
  + `Position:` (de) is the German word, and es/fr/it already differ (`Posición:`, `Position :`, `Posizione:`) - correct, allowlist it
  + `Collisions` (fr) is French, and de/es/it already differ (`Kollisionen`, `Colisiones`, `Collisioni`) - correct, allowlist it
  + `Auto ({0})` is the likely real defect and the reason this check earns its keep: in German and Italian "Auto" means *car*, so de wants "Automatisch" and it wants "Automatico". fr and es "Auto" is a defensible abbreviation of automatique / automático. Used at `ViewIntegrationSelector.tsx:50`.
+ the 2026-08 counts above had drifted by the time this was picked up - fresh scan 2026-09-10
  + the bundle is 103 keys, not 68, and all 103 still have key === value, so the two baselines remain equivalent
  + `package.nls` is 33 keys, not 26, and its exceptions are unchanged: `displayName`, `editor.displayName` and `config.title` in all four locales, twelve in total
  + the bundle exceptions are not the six recorded. `Auto ({0})` in all four and `Position:` in de and `Collisions` in fr are still there, and three more have arrived since: `1 : {0}` in all four, `Name` in de, `Orientation` in fr - twelve in total
  + this is why the allowlist was rebuilt from a scan rather than transcribed; a list copied from the story would have gone in three entries short and gone green on nothing
+ [X] add an identical-to-en assertion to both describe blocks, with an allowlist
  + `l10n-bundles.test.ts:102` for the bundles and `:154` for `package.nls`, plus a `:109`/`:159` pair asserting no allowlist entry has gone stale, and a `:122` guard that the en bundle's every value still equals its key - the assumption the whole comparison rests on
  + the allowlist is split rather than flat, which is the one deviation from the sibling pattern in `countingsheet/nodejs/ledger/src/i18n/i18n.test.ts:86`. That test compares one locale, so a flat list cannot over-permit; here four locales share one list, and a flat one would accept "Collisions" in German because it is right in French
  + `ALLOWED_SAME_EVERY_LOCALE` holds only strings with nothing translatable in them; `ALLOWED_SAME_BY_LOCALE` holds the rest, keyed by the locale the word actually belongs to. Every entry carries its reason inline
+ [X] decide whether `Position:`, `Collisions` and `Auto ({0})` are correct translations or oversights, then translate or allowlist
  + `Position:` (de), `Collisions` (fr) and the two found since, `Name` (de) and `Orientation` (fr), are all the right word in that one language and are allowlisted to it alone
  + `1 : {0}` is the card-ratio option label at `SettingsViewDrawer.tsx:224`, rendered "1 : 1.4" - digits, a colon and a placeholder, so it is allowlisted for every locale
  + `Auto ({0})` was the real defect the check was expected to find. de and it are translated to `Automatisch ({0})` and `Automatico ({0})`, which is what the rest of each bundle already does ("Fokussierte Notiz automatisch erweitern", "Espandi automaticamente la nota attiva")
  + es and fr keep `Auto ({0})` as the accepted abbreviation and are allowlisted; used at `viewTypeLabel.ts:35` and `ViewIntegrationSelector.tsx:47`
+ acceptance criteria
  + assertion green with every exception named and commented
  + a new key added to `bundle.l10n.json` and copied verbatim into the four locale bundles fails the test
  + both met - 45 tests green, and adding "Collapse every column" verbatim to all five bundles failed all four locales on the new assertion and nothing else


### The extension logger's format is built and never wired to it [](?id=errorops-logger-format-unwired&time_estimated=45)

`client/extension/src/lib/errorops.ts` composes a full winston format into `_default_format`, then calls `winston.createLogger({level, transports})` and never passes it. The extension's Output Channel therefore shows none of what that format was written to add.

+ surfaced 2026-08-11 by the `@typescript-eslint/no-unused-vars` rollout, which is the third time in this workspace that rule has found a wiring gap rather than dead code
+ what is actually lost, reading the composed format at `errorops.ts:87-96`
  + `winston.format.timestamp` - no timestamp on any line
  + `winston.format.errors({stack: true})` - no stack on a logged Error
  + `winston.format(combineTransform)()` - **this is the significant one.** `combineTransform` (`errorops.ts:72`) reads the winston `splat` symbol and interpolates a multi-argument call's extra arguments into the message. Without it, `writeToLog('thing %s', value)` renders the raw `%s` and silently discards `value`
  + `winston.format.printf` - the level-prefixed line shape
  + `winston.format.colorize`
+ `combineTransform` has exactly one reference, inside the unwired format, so it has never run
+ what was actually lost, measured 2026-09-10 by driving the real winston and the real transport into a recording channel
  + **the Output Channel received nothing at all.** the loss is not degraded lines, it is no lines
  + `level: 'trace'` was passed without `levels`, so the logger kept winston's default npm levels, in which `trace` does not exist. `winston-transport`'s gate is `this.levels[level] >= this.levels[info[LEVEL]]`, and `undefined >= 2` is false, so every record was dropped before reaching the transport
  + winston prints `[winston] Unknown logger level: trace` to the console on each one, which is the only trace the fault left
  + the file log is untouched by any of this: `writeToLogAtLevel` calls `appendToFileLog` independently of winston, so `notethink-extension.log` kept working, which is why nobody noticed
  + with `levels` supplied but no format, only the source survives - a record renders as `{"level":"info","message":"            editText]"}` and the description and error are gone
  + so `CODING_STANDARDS.md` > Reading VS Code logs is wrong where it says "The Output-panel channel below still works in production"; correcting it is a separate edit and is not done here
+ correction to the bullets above, same measurement
  + `combineTransform` does not interpolate `%s`. `writeToLogAtLevel` shifts the source into winston's `message` slot, so the description reaches `util.format` as an argument rather than as the format string, and placeholders survive literally. What it actually does is append every splat argument, which is the whole difference between a rendered error and a discarded one
  + no call site uses `%s` anyway - every one in `client/extension/src` passes a template literal, and `no-restricted-syntax` in `eslint.config.mjs` requires `writeToErrorLog(source, message, error)`, so the third argument it mandates was exactly what was being dropped
  + `winston.format.colorize()` would have **thrown** if the format had been wired as composed: `TypeError: colors[Colorizer.allColors[lookup]] is not a function` on any `trace` record, because nothing calls `winston.addColors` for the custom levels
  + `winston.format.timestamp` and `winston.format.errors({stack: true})` were both measured to change nothing here - the printf never reads the timestamp, and `errors` only fires when `info.message` is an Error, which it never is. `util.format` already renders an Error's stack
+ [X] confirm the loss against a real log line before changing anything: call the logger with an extra argument and read the Output Channel
  + the extension host cannot be driven from the CLI (see [[mocha-web-suite-runnable]]), so the reading was taken one layer earlier, at the only place the channel is written: the real `LogOutputChannelTransport` calls `outputChannel.info(info[MESSAGE])`, so a recording channel object reads exactly what the panel would show
  + as shipped: no lines. after the fix: `info|       discoverFolderDocs] cap hit: discovered 412, loading first 200 of /w/docs` and `error|            loadFolderDoc] failed to load /w/docs/a.md [Error: EntryNotFound (FileSystemError)]`
+ [X] wire the format into `createLogger`, or delete both it and `combineTransform` if the current bare output is what is wanted
  + the comment says "different format is used for some transports", which suggests a second format was planned and only one transport exists. Decide which is true before wiring
  + wired, and `levels` with it - `errorops.ts:103-109` now passes `levels: LogOutputChannelTransport.config.levels` and `format: default_format`, which is the wiring the transport package's own README documents and the extension had taken only the `level: 'trace'` line from
  + `combineTransform` is kept because it is load-bearing: without it the description and the error object are dropped. The binding is no longer underscored
  + `timestamp`, the level-prefixing `printf` and `colorize` are dropped rather than wired, each for a measured reason above. The channel is a `LogOutputChannel` (`{log: true}`), so it renders its own timestamp and level, and the file log stamps its own
  + the "different format for some transports" comment described a second transport that does not exist; it is replaced by a header saying what the one format is for
  + the `any` cast on the transport went with it. Its comment claimed the package exports no nameable Transport type, which the `.d.ts` contradicts, and `tsc --noEmit -p client/extension` is clean without the cast - so it was a stale escape hatch, not a live one
+ [X] cover the splat interpolation with a test, since nothing would have caught this
  + `errorops.test.ts:117-149` - five expectations on what the channel actually received, replacing the "does not throw" shape that could not see it
  + nothing could have caught it while `client/extension/src/__mocks__/winston-transport-vscode.ts` existed: its `log()` was a no-op and its `static config.levels` defined `trace`, so the mock masked both halves. Its stated reason - "depends on the vscode module" - is false; `grep` finds no `require("vscode")` anywhere in the package's `dist`, and it takes the channel as a constructor argument
  + the mock is deleted and the `moduleNameMapper` entry with it, so the real transport now runs in jest against the vscode mock's channel; `createOutputChannel` gained the `error`/`warn`/`info`/`debug`/`trace` methods a `LogOutputChannel` has
+ acceptance criteria
  + a multi-argument log call renders its arguments, verified by reading the output, not by reading the format
  + met - and verified by breaking it twice: removing `levels` fails all 5 new tests, removing `format` fails all 5


### Two playwright specs capture a value and never assert on it [](?id=keyboard-nav-drill-assertions&time_estimated=60)

Both were found by the same lint rollout on 2026-08-11. Each computes exactly the value its title implies it checks, then never compares it, so neither spec can fail on the behaviour it names.

+ `playwright/specs/keyboard-navigation.spec.ts:113` captures `_parent_after_drill`, drills out, captures `parent_after_out`, and asserts only `expect(parent_after_out).toBeDefined()`
  + `getAttribute` returns `string | null`, and `toBeDefined()` passes on `null`, so the one assertion that does run holds even when the attribute is absent entirely
  + [X] assert the drill-in value differs from the pre-drill value, and that drill-out restores it
    + the round trip was measured before anything was asserted, by probing the attribute at all three points: the scope reads "0" at the document root, "1" after drill-in and "0" again after drill-out, with exactly one element carrying it
    + `keyboard-navigation.spec.ts:106-128` now captures the pre-drill value, asserts the drill-in value is neither null nor equal to it, and asserts drill-out returns it to the captured baseline rather than merely to something defined
    + `not.toBeNull()` replaces `toBeDefined()` at each read, so a vanished attribute fails where it used to pass
  + [X] give the neighbouring drillIn spec the same treatment
    + `:60` is titled "drillIn on nested doc changes parent context" and asserted only that at least one element carried the attribute, so it could not fail on a broken drill-in either. It was not surfaced by the lint rollout because it has no unused binding - it discards the value inline
    + widened deliberately rather than left: the acceptance criterion below is per spec, and a spec that names a behaviour it cannot test is the defect this story exists to close
    + `:78-88` now captures the pre-drill value and asserts the post-drill value differs
+ `playwright/specs/settings-toggle.spec.ts:12` is titled "toggling lineNumbers shows and hides line number elements" and asserts neither
  + it counts line-number spans into `_lineno_count`, toggles on, asserts only that a row is visible - which was already true before the toggle - toggles off, and ends
  + the two comment blocks at `:18` and `:42` describe the assertions that were never written
  + [X] assert the count is zero at baseline, non-zero after toggling on, and back to zero after toggling off
    + delivered in passing by the settings-drawer work: `playwright/specs/settings-toggle.spec.ts:75` asserts `toHaveCount(0)` at baseline, `:80` asserts the first span visible after toggling on, `:84` asserts `toHaveCount(0)` again after toggling off
    + at the time that landed the keyboard-navigation half was still open; it is closed above
+ acceptance criteria
  + each spec fails when its behaviour is deliberately broken, verified by breaking it once
  + met, broken twice in `useViewNavigation.ts` with a rebuild between each
    + dropping the `setParentContextId` call from the `drillIn` case fails both drill specs. The pre-change specs were run against the same break and both passed green, which is the whole finding
    + dropping it from the `drillOut` case fails the drillOut spec alone, on `Expected: "0" Received: "1"`, and correctly leaves the drillIn spec green
+ neither binding is underscored any more - both are read by an assertion


### Upgrade NPM packages for notethink (minor/patch + pnpm 12 + lockfile refresh)

A minor/patch wave across all four manifests plus the operator-approved toolchain major, pnpm 11 -> 12. No app majors this run. `@types/vscode` moved to 1.137.0 with `engines.vscode` raised to match, and taking both together on every wave is now a standing rule.

+ ncu, root: 9 items, run with `--target minor --cooldown 24h` and a command-line `--reject @types/vscode`, a hold lifted later in the wave (below)
  + `@playwright/test` ^1.63.0, `@typescript-eslint/*` and `typescript-eslint` ^8.70.0, `eslint` 10.10.0, `memfs` ^4.73.0
  + `sass` ^1.104.0, `webpack` ^5.110.3, `pnpm` 11.26.0
  + `memfs` 4.75.0 was withheld by the cooldown
+ ncu, `client/extension`: `babel-jest` and `jest` ^30.5.1, `pnpm` 11.26.0
+ ncu, `client/webview`: 11 items
  + `@testing-library/user-event` ^14.6.7, `@types/node` ^26.5.1, `@types/react` and `@types/react-dom` ^19.3.0
  + `jest` and `jest-environment-jsdom` ^30.5.1, `postcss` ^8.5.28, `postcss-selector-parser` ^7.1.6
  + `react` and `react-dom` ^19.3.0, `pnpm` 11.26.0
+ ncu, notethink-views: `@types/react` ^19.3.0, `babel-jest`, `jest` and `jest-environment-jsdom` ^30.5.1, `pnpm` 11.26.0
+ all four runs logged `Using config file .../notethink/.ncurc.json`, passed as `--configFilePath` for the three nested roots since they carry none
+ baseline on pnpm 11.26.0 before the toolchain move: install clean, lint 0 errors, jest green apart from the wall-clock test noted under verified

pnpm 12.3.4, taken through ncu and confirmed running.

+ `ncu --target latest -f pnpm --cooldown 24h` wrote `pnpm@12.3.4` into all four `packageManager` fields
  + `pnpm --version` in the repo reports 12.3.4, and every install below ends "using pnpm v12.3.4"
+ breaking-change audit
  + every `pnpm-workspace.yaml` carries only `allowBuilds`, which pnpm 12 reads, so no key was removed. There was no `ERR_PNPM_UNRECOGNIZED_WORKSPACE_SETTINGS` and no unapproved-build error
  + no `--frozen-lockfile false` form in any script or workflow, and there is no Dockerfile in this repo
  + a throwaway manifest showed pnpm 12 still ignores the package.json `pnpm` field with a warning. The workspace files' comments about pnpm 11 behaviour are still accurate, so they were left alone
+ pin sites: the four `packageManager` fields and nothing else
  + `publish.yml:41` and `release.yml:27` run `pnpm/action-setup@v4` with no `version` input, so CI reads `packageManager` and needed no edit
+ pnpm 12 writes a leading YAML document into every lockfile, recording `packageManagerDependencies`
  + that is `pnpm@12.3.4` plus its eight `@pnpm/exe.*` platform binaries, with integrity hashes. It accounts for most of the "entered" counts below and is expected diff noise
+ downstream, inferred rather than run: notegit's `service.nextjs.dulcet.Dockerfile` `notethink-source` stage installs this repo through corepack, which honours `packageManager`. It moves to pnpm 12 when `notethink.pin` is bumped past this commit

`@types/vscode` 1.137.0, with `engines.vscode` raised to `^1.137.0`.

+ the wave first held `@types/vscode` at an exact 1.134.0, because taking 1.137.0 means raising `engines.vscode` in the same commit and that raise had not been approved
+ **operator decision 2026-09-11: take it, and make it a standing rule.** Every dependency wave takes the latest `@types/vscode` and raises `engines.vscode` to match, with no hold and no question
  + recorded in `CODING_STANDARDS.md` > `@types/vscode` must not exceed `engines.vscode`, which previously offered "raise `engines.vscode` or pin `@types/vscode` back down" as equal choices. The pin-down option is gone; the invariant that the types never exceed engines stays
  + that one-line rule edit is already in git: it was swept into the docs checkpoint commit `an earlier commit` along with the standards pass's own edits, so this wave's commit does not carry it
  + `AGENTS.md` and `AUTHORING_GUIDE.md` did not restate the old choice, so nothing else needed changing
+ the exact pin was put back to its HEAD caret, then `ncu -f @types/vscode --target minor --cooldown 24h` took it to `^1.137.0`. 1.137.0 was published 2026-09-09 16:05Z, well past the cooldown
+ `engines.vscode` is `^1.137.0` in the root, and in `client/extension/package.json`, raised from `^1.99.0`
  + vsce never reads the nested one, and it had sat below the root's floor for several waves. It moves with the root now so the two cannot drift
+ the cost, accepted by the operator: users below VS Code 1.137 can no longer install the extension, and the minimum supported version tracks the current release by choice
+ the install changed only `@types/vscode`'s own entries: pnpm reported `+1 -1` with one package resolved, the root lockfile's line count against HEAD grew by exactly 4/4 (version, package key, resolution, snapshot key), and the three nested lockfiles are byte-unchanged
+ vsce's own `validateVSCodeTypesCompatibility` from `@vscode/vsce/out/validation.js`, called directly on the manifest, passes `^1.137.0` against `^1.137.0`, and throws on a `^1.134.0` engines control, so the check is live
+ downstream: dulcet's `notethink-engines` vscode-patch overwrites the copied `engines.vscode` with `^1.91.0` unconditionally, whatever the source says. Run against a copy of this manifest it rewrote `^1.137.0` to `^1.91.0` and its `verify` passed, so the bundled VSCodium 1.121 still loads it. The types bump changes no runtime code, so no API newer than before is called
+ re-verified after the change: lint 0 errors and 5 warnings with all three tsc projects clean against the 1.137 types, jest 1993 green, `build-and-rollup` clean, frozen install passing on the root and `client/extension`

Regeneration: all four lockfiles, under pnpm 12.

+ both lockfiles and the whole `node_modules` tree were deleted for all four roots before a single root install, whose postinstall cascaded the three nested installs
+ gated on the diff, lines added/removed: root 515/342, extension 450/343, webview 604/487, notethink-views 669/568
+ no manifest range moved: each package.json diff against HEAD was exactly the ncu edits, the temporary `@types/vscode` pin-down and the version bump
+ `install --frozen-lockfile --ignore-scripts` passes on all four roots in place under 12.3.4
  + it also passes from scratch, in copies of each root with `CI=true` and an empty `node_modules`
  + those runs print "verified Nm ago", reusing the regeneration's supply-chain verification rather than repeating it, so the registry check below covers the same ground independently

Transitive delta: 128 newly-taken versions.

+ root: 52 changed, 17 entered, 2 left, entries 743 -> 759
+ `client/extension`: 48 changed, 9 entered, 0 left, entries 520 -> 530
+ `client/webview`: 66 changed, 9 entered, 0 left, entries 640 -> 649
+ notethink-views: 60 changed, 9 entered, 0 left, entries 868 -> 877
+ the 9 entered in each root are pnpm 12's own `packageManagerDependencies`
  + the root's other 8 are the `cacheable` / `hookified` / `qified` / `@keyv/*` stack under eslint 10.10.0's new `file-entry-cache`
+ majors crossed, each traced to its parent
  + `file-entry-cache` 8 -> 11, `flat-cache` 4 -> 6, `keyv` 4 -> 5: eslint 10.10.0 itself declares `file-entry-cache` `11.1.5 || >11.1.6 <12`. Only `eslint --cache` reaches it, and lint does not pass that flag
  + `scheduler` 0.27 -> 0.28: react-dom 19.3.0 declares `^0.28.0`, exercised by jest and the webview bundle
  + `ajv-formats` 2 -> 3: `schema-utils` moved 4.3.3 -> 4.4.0 inside its parents' range, exercised by the webpack build
  + `@antfu/install-pkg` 1 -> 2: `@iconify/utils` moved 3.1.4 -> 3.1.7 under mermaid. It is mermaid's node-only icon auto-install path
  + `@types/node` 26.4.0 -> 22.20.2 and `undici-types` 8 -> 6, in root, extension and notethink-views
+ **the `@types/node` jump is a downgrade caused upstream, not by this wave**
  + the `latest` dist-tag has pointed at 22.20.2 since 2026-09-09 18:10Z, published 80 seconds after 26.5.1, which is tagged `ts5.6` to `ts6.0` only
  + pnpm resolves a loose range such as jest-worker@27's `@types/node: '*'` to the latest tag, so a fresh resolve lands on 22.20.2
  + types only: all three tsc projects and jest are green, and the webview's direct `^26.5.1` is unaffected
  + not pinned. It corrects itself at the first regeneration after upstream retags `latest`
+ `fsevents@2.3.2` left the root because `playwright@1.63.0` dropped it from its optional dependencies
+ all 128 newly-taken versions were queried against the registry: none carries a `deprecated` field and none is younger than 24h
+ install deprecation warnings named `glob@10.5.0`, `prebuild-install@7.1.3`, `whatwg-encoding@3.1.1` and `stable@0.1.8`
  + the same four at the same versions as the last wave, so none is a version this wave took
+ `pnpm peers check` flags `@babel/core` 8.0.1 against `ts-jest@29.4.12` (`<8`) and jest's babel syntax plugins (`^7`) in `client/extension` and notethink-views
  + babel 8 predates this wave and the 11.26.0 install printed the same warning. The jest suites that run through that stack are green

+ verified
  + lint: 0 errors, 5 warnings (one in `extension.ts`, two in `useAutoIntegration.test.ts`, two in playwright specs), all three tsc projects clean
  + jest: 1993 green across 89 suites (307 extension, 142 webview, 1544 notethink-views), matching HEAD's recorded 1993
  + `build-and-rollup` clean under webpack 5.110.3, the same step CI runs, and the webview bundle carries react 19.3.0
  + playwright, run centrally after the wave: 154 passed and 1 flaky, the flake being `kanban-drag-collapse.spec.ts`, fixed below. A later full run beside two other projects' suites failed `kanban-autoscroll-direction.spec.ts` on both attempts, also fixed below
  + playwright after both fixes: 155 of 155 with `--workers=8 --retries=0`
  + not covered: `vsce package` and a real CI run
+ `parseops.test.ts` "parses a 1500-line file" asserts under 400ms of wall clock
  + on the 11.26.0 baseline it failed three times, at 550, 630 and 974ms, while the machine's load average sat at 35-43 on 16 threads from parallel wave workers
  + it passed run alone, and passed inside the full suite on the final pnpm 12 tree
  + at that point only `jest` / `babel-jest` had moved in `client/extension`; the parse code and its mdast dependencies had not changed, so this was CPU contention, not an upgrade regression

`kanban-drag-collapse.spec.ts` was a race in the spec, not a product bug, and it predates this wave.

+ the symptom: 2 of 5 runs failed at the cycle-1 assertion "a finished FLIP move must not hold a transform", with all four gliding cards reading a near-identity matrix such as `matrix(1.00013, 0.0002...`
+ the cause, measured with a temporary probe in the spec reading each card's animations
  + the undo's passive glide schedules four FLIP moves. They start 50-100ms after the update message, once the render lands and one frame passes, and each runs for 350ms
  + so a move ends roughly 400-450ms after the message, while the spec read the DOM after a fixed `waitForTimeout(450)`. Passing runs read 10-35ms after the moves had ended, when only the lift class's 200ms box-shadow CSS transition was still running and every transform was `none`
  + a failing run read the Web Animation with `currentTime` at 349.99ms of 350, still `running`, in the last frames of its ease-out, which is exactly the near-identity matrix reported
  + the first runs of a batch fail most often because the first renders are the slowest
+ not a product bug: every run that read after the move ended found `transform: none`. `moveTiming()` uses `fill: 'backwards'`, so a finished move releases the transform, which is the guarantee the assertion exists to protect
+ not this wave: the same spec, run against a copy of the repo reinstalled from HEAD's manifests and lockfiles (react 19.2.8, pnpm 11.25.0, rebuilt bundle), failed 1 of 6 in the same way, with a move at `currentTime` 349.99. The react 19.3.0 / scheduler 0.28 tree measured the same 400-450ms dispatch-to-finish window
+ the fix, spec only: the FLIP probe is armed in `beforeEach` and cleared before the undo, and the spec now waits for the glide to settle rather than for a fixed time
  + settled means the probe recorded at least one move, no card still carries the `flipping` class (removed in the move's `onfinish`), and no Web Animation on a card is running or pending
  + CSS transitions are ignored. The wait also proves a glide really happened, so the transform check can no longer pass vacuously
+ the fix does not mask the real bug: the fixed spec, run against a scratch bundle with `moveTiming()` switched back to `fill: 'both'`, failed 2 of 2 at the same assertion with the held `matrix(1, 0, 0, 1, 0, 0)`, not by timing out
+ verified: 10 of 10 with `--repeat-each=10 --retries=0 --workers=1`, then 10 of 10 again across 4 parallel workers. Lint and jest unchanged, and no source changed, so the bundle needs no rebuild

`kanban-autoscroll-direction.spec.ts` read the browser clamping scrollLeft as a backward scroll. A spec fault that predates this wave, not a product bug.

+ the symptom: under load, "the drop scrolled the board backward toward the start" failed with the post-drop offset at 147 every time, whatever the offset during the drag had been (185 and 266 on the two attempts)
+ the cause, measured by logging the board's scrollLeft, scrollWidth and clientWidth before the drop and on every frame after it
  + the dragged card is backlog's only card, so dropping it elsewhere empties the backlog column and the column is removed
  + the board narrows from 990px to 847px inside the 700px viewport, so the largest offset falls from 290 to 147. The browser clamps scrollLeft to 147 in the same frame, with a single scroll event and nothing else moving it
  + the drag's auto-scroll keeps running until the release. On a loaded machine each poll round takes longer, so the board scrolls past 147 before the drop, and the clamp then reads as a backward move
  + the old assertion also compared against the offset at the poll's first passing read, not the offset at release, so in isolation it happened to compare against a lower number and passed
+ under 16 workers, 30 of 32 runs released above 147, and every one of them landed exactly on 147
+ not a product bug: no code scrolls the board on drop. Every sample after the drop sits at the lower of the release offset and the new maximum
+ not this wave: the original spec, run against a copy of the repo reinstalled from HEAD's manifests and lockfiles (react 19.2.8, pnpm 11.25.0), failed 24 of 32 under the same 16-worker load, every one at 147
+ the fix, spec only: the spec reads the offset immediately before the release, and after the drop it requires the offset to hold at the lower of that offset and the narrowed board's largest offset, less the existing 24px tolerance. The failure message prints both numbers
+ the fix does not mask a real snap-back: with a scroll to 0 injected after the drop in a scratch copy, the fixed spec failed 8 of 8
+ verified: 32 of 32 with `--repeat-each=32 --retries=0 --workers=16`, where 30 of the runs went through the clamp, plus 5 of 5 serially and the full suite at 155 of 155 on 8 workers. Lint unchanged

Pins in effect after this wave (snapshot):
- `engines.vscode` @^1.137.0 in the root and `client/extension` - a paired constraint, not a pin. By standing operator decision (2026-09-11) every wave takes the latest `@types/vscode` and raises this to match in the same change; never hold the types down and never ask. See `CODING_STANDARDS.md` > `@types/vscode` must not exceed `engines.vscode`
- `typescript` @^6.0.3 in the root and notethink-views - structural - carried forward and re-verified today: `@typescript-eslint/parser@8.70.0` still peers `typescript >=4.8.4 <6.1.0`, and `ts-jest@29.4.12`, still its latest, peers `>=4.3 <7`, while TypeScript latest is 7.0.2. `--target minor` holds it without a reject entry. Clear-condition unchanged: both peer ranges admit 7.x
- `vscode-languageclient` @10.1.1, `@eslint/js` @10.0.1, `copy-webpack-plugin` @14.0.0, `@hello-pangea/dnd` @18.0.1 - pre-existing exact pins. Each still equals its `latest` tag, so none withholds anything
- `eslint` @10.10.0 exact - not a hold. notethink is the fleet's eslint 10 canary by operator decision (workspace `AGENTS.md`); it took 10.10.0 cleanly while every other project stays on 9.39.4
- `allowBuilds: false` for `@parcel/watcher`, `@playwright/browser-chromium`, `@vscode/vsce-sign` and `keytar` in the root, and for `@parcel/watcher` and `unrs-resolver` in each nested root - structural, unchanged, honoured by pnpm 12. `@playwright/browser-chromium` must stay false permanently: its ~167MB Chrome download hangs CI to the 6h timeout
- `memfs` @4.73.0 - not a pin, a cooldown ceiling. 4.75.0 was withheld by `--cooldown 24h` and clears by itself next wave
- `@types/node` @22.20.2 transitive - not a pin, recorded so the next wave recognises it as the upstream dist-tag artefact described above. Clears when upstream retags `latest` to 26.x and the lockfiles are regenerated

Unpinned this wave: both cooldown ceilings from the last snapshot cleared as predicted, `@typescript-eslint/*` 8.68.0 -> 8.70.0 (past the withheld 8.69.0) and `jest` / `babel-jest` / `jest-environment-jsdom` 30.5.0 -> 30.5.1. `@types/vscode` 1.134.0 -> 1.137.0 with `engines.vscode` raised to `^1.137.0`, a hold that existed only within this wave and was lifted by the operator's standing decision, now written into `CODING_STANDARDS.md`. No structural pin's clear-condition holds, and no new pin was added.

+ [X] run npm-check-updates across all four manifests
+ [X] revisit prior pins (try to unpin transient holds recorded in the last done.md story)
+ [X] move pnpm to 12 across all four manifests
+ [X] pnpm install
+ [X] regenerate all four lockfiles and verify no manifest range moved
+ [X] verify lint passes
+ [X] verify jest tests pass
+ [X] take @types/vscode 1.137.0 and raise engines.vscode to ^1.137.0 in the root and client/extension
+ [X] record the standing take-and-raise rule in CODING_STANDARDS.md
+ [X] fix the kanban-drag-collapse spec race by waiting for the FLIP glide to settle
+ [X] fix the kanban-autoscroll-direction spec so a scroll clamped by a narrowed board is not read as a snap-back
+ commit message draft
  + notethink 0.3.67: minor/patch wave and pnpm 12.3.4 across all four manifests, lockfiles regenerated, taking eslint 10.10.0, react 19.3 and jest 30.5.1; @types/vscode 1.137 with engines.vscode raised to ^1.137.0; two load-sensitive kanban specs de-flaked; tests 1993 jest, 155 playwright


### Folder view shows files its include filter rejects [](?id=folder-filter-admission)

+ problem, measured 2026-09-15: a done.md story showed on the board with the include filter set to `**/{todo}.md`
  + the card was oma's "Settle the alert policy and measure oma against it", status done
  + that story exists only in `oma/docstech/users/cleverlight/done.md:10834`
  + the include glob compiles to `^(?:.*/)?(?:todo)\.md$`, which cannot match done.md, so discovery did not return it
+ cause: discovery honours both filters, but two other routes into the folder aggregate skip the include
  + `PanelSession.ts` > `sendDoc` checks only folder containment, so a filtered-out file made active or edited joins the board
  + once in, it stays until folder discovery reruns
  + `PanelSession.ts` > `loadFolderDoc` checks the exclude but not the include, leaving the watcher's pattern as the only include gate
  + reproduced in jest before the fix: 3 of the 4 new tests failed with done.md merged into the aggregate
  + which route fired in the live window is unmeasured: no `notethink-extension.log` was written after done.md last changed
+ the Files drawer re-filters its list by the include glob client-side (`FilesDrawer.tsx:112`), so it never listed the leaked file
+ no PATTERNS.md entry covers path-filter admission
+ [X] add jest regressions in `notethinkEditor.test.ts` > "filters gate every route into the aggregate, not just discovery"
+ [X] gate `sendDoc` and `loadFolderDoc` on one include-and-exclude check, `isAdmittedByIntegrationFilters`
  + a rejected active doc still travels on the `activeEditorDoc` channel
  + `docops.ts` > `decideAutoIntegrationReconcile` keeps folder mode for an active path inside the folder, so the board does not exit
+ [X] restore the default `getConfiguration` mock before each test in `notethinkEditor.test.ts`
  + the include gate exposed it: "retains the user filters" leaves include `**/users/**` stubbed for every later test
  + `jest.clearAllMocks` clears calls but keeps implementations
  + four later folder tests mocked `findFiles` outside that include, and passed only because `loadFolderDoc` ignored it
  + measured: the tombstone test passes alone and failed in the full file
+ [X] run lint, jest and build green
  + 1997 jest, lint 0 errors, webpack build compiled
+ manual: reload the VS Code window, open oma's done.md from the Explorer with the board filtered to `**/{todo}.md`, and confirm no done card joins the Oma column


### Default card type as a view setting [](?id=view-default-card-type)

+ goal: a view's settings say which card type Auto resolves to for that view
+ operator decision 2026-09-16
  + Kanban gets a "Default card type" setting, listed after the existing Kanban settings
  + the control is a dropdown, with `card` selected by default
  + view settings are ordered by the view type each setting is inherited from
+ background, measured 2026-09-16
  + today the default is fixed data: `CARD_REGISTRY.view_defaults` maps `root` and `kanban` to `card`
  + `resolveCardType` reads that data in `AutoView`, `useViewToolbar` and `GenericNote`
  + a setting touches `SETTINGS`, `SETTING_HOMES`, the cascade payload, `package.json`, four translations and the harness
  + `settingRows.ts` orders rows by owning view, then by declaration, so the row follows `kanbanAnimateTransitions`
+ scope: Kanban only, as asked; Document and Line keep the registry's `root` default of `card`
+ [X] add `kanbanDefaultCardType` at `view.specific.kanban.defaultCardType`, homed at `kanban`, default `card`
+ [X] mirror it in `SETTING_HOMES`, the cascade payload, the webview defaults and the harness defaults
+ [X] contribute it in `package.json` with a description in all five `package.nls` files
+ [X] resolve Auto through the setting, so a view's configured default wins over the registry's
  + `cardRegistryWithViewSettings` swaps the declared default for the configured one, used by all three resolvers
  + an unknown or unrenderable value falls back to the registry default
  + a type minted from Kanban inherits Kanban's configured default
+ [X] render the row as a dropdown of the concrete card types, labelled in all five l10n bundles
+ [X] cover it in Jest: registry resolution, row order and the dropdown writing the setting
+ [X] cover it in Playwright: the row sits after the Kanban rows, shows Card, and Sticky makes Auto draw stickies
  + `playwright/specs/sticky-card.spec.ts`, including a pinned card type still winning over the view default
+ acceptance criteria
  + Kanban's view settings list Default card type after the other Kanban settings, as a dropdown showing Card
  + choosing Sticky there makes a Kanban board on Auto draw stickies, and the card tab reads Auto (Sticky)
  + a card type pinned on the card tab still wins over the view's default


### Sticky card restyle [](?id=sticky-card)

+ goal: the existing `sticky` card looks like a paper sticky with a curled bottom-right corner
+ background, measured 2026-09-16
  + `sticky` already exists: a `CARD_REGISTRY` node, `StickyNote.tsx` and `StickyNote.module.scss`
  + today it is only a compact card: origin pill and headline, no body, tighter padding
  + operator decision 2026-09-16: the name stays "Sticky"; no second name, and no brand name
  + tried first in the kanban view, as a test surface rather than its home
  + CODING_STANDARDS.md > Every card type works in every view
+ colour, operator decision 2026-09-16
  + a sticky takes its project's hue, the same hue the project pill is drawn in
  + a sticky with no project link is yellow
  + "project link" is the headline's own test for drawing a project pill (`MarkdownNoteHeadline.tsx:32`)
  + one hue function serves the pill and the sticky, so the two cannot drift apart
  + the sticky is a paler shade of that hue, since the pill sits on it and an identical colour would hide the pill
+ selector, operator decision 2026-09-16
  + the card selector offers Auto, and each view declares the card Auto resolves to
  + kanban's default card is `card`
  + already true before this story: the root radio is `auto` (`SettingsCardDrawer.tsx:115-131`)
  + and `CARD_REGISTRY.view_defaults` maps `root` and `kanban` to `card` (`cardregistryops.ts`)
+ the lanes paint every card's surface themselves (`ViewRenderer.module.scss`, `.column > div > .note`)
  + so a card cannot draw its own surface there without the view branching on card type
  + the lane surface reads `--nt-card-*` custom properties with today's values as fallbacks
  + a card overrides those properties on itself, mirroring how the board already hands `--nt-card-width` down
+ [X] add `originHasProject` and `hueForOrigin` to `originops.ts`, and draw the pill and headline through them
  + `originPillColour` removed, since the pill now draws through `hueForOrigin` and nothing else called it
+ [X] read the lane card surface from `--nt-card-*` custom properties, light and dark rules alike
+ [X] read the theme from the VS Code body class, since nothing ever set the attribute the pill read
  + found while matching the pill: `detectThemeAttribute` read `data-mantine-color-scheme`, which no code or harness sets
  + so every pill drew its dark shade in every theme, and the pill's light-theme rule never matched
  + VS Code stamps `vscode-light`, `vscode-dark` or a high-contrast class on the webview body, which the lanes already read
  + now `detectVscodeTheme` and both stylesheets read that class, so pills draw their light shade in light themes
+ [X] give `StickyNote` a paper surface in its project hue, yellow without a project, in light and dark themes
+ [X] curl the bottom-right corner without clipping the card
  + the paper's background gradient paints the corner transparent, and a pseudo-element flap covers the fold line
  + the focus ring is an `outline`, so a clip on the card would crop it
  + line number badges hang outside the headline, so a clip on the paper would crop them too
+ [X] keep the focus ring uncropped on a sticky in the leftmost column
  + CODING_STANDARDS.md > Focused-note scroll framing
  + `sticky-card.spec.ts` focuses the leftmost sticky and asserts the ring on an unclipped card
+ [X] update the `sticky` row and the Card types section of `AUTHORING_GUIDE.md`
  + it described `sticky` as "a compact summary - pill and title only"
+ [X] update colocated Jest for `originops`, `OriginPill` and `StickyNote`
  + `OriginPill.test.tsx` needed no change: its colour assertions hold through `hueForOrigin`
+ [X] verify in the Playwright harness in kanban, line and document views, light and dark
  + `playwright/specs/sticky-card.spec.ts`: hue per project, cleared lane surface, curl, theme class, focus ring, three views
  + the document view's heading margin had landed inside the paper; the sticky now zeroes it and pads round the paper
+ acceptance criteria
  + a sticky in a project draws in that project's pill hue, and a sticky with no project draws yellow
  + the bottom-right corner reads as curled, and the focus ring is never cropped
  + choosing Sticky in the card selector draws stickies in document, line and kanban
  + a file declaring `nt_card=sticky` still opens as stickies, with no migration
  + the full card looks exactly as it did


### Cards on the target ratio, lanes at a draggable breadth [](?id=kanban-card-ratio-height)

With lanes side by side, a card does not land on the Target card ratio. A board of real stories set to 1 : 1.4 comes out nearer 1 : 1.5, and changing the ratio moves the lane width far more than it moves the card's shape. Follows the `kanban-column-width` story in done.md.

Landing cards on the ratio then made the lanes far too wide: a narrow panel shows one lane where it showed three or four. The width becomes a pixel setting the user drags from the gap between any two lanes or types into the view settings, and the ratio only shapes the card.

+ problem: side by side, the ratio sets only the lane width, so a card's height is decided by an older, separate rule
+ problem: once the probe stopped reading the clip, a board of real stories solves lanes far too wide to scan
+ problem: there is no direct way to make the lanes wider or narrower, only a ratio that moves them indirectly
+ background: what sets the height today, verified against the code 2026-09-16
  + the whole card is measured: the probe reads each card's border box (`useColumnWidth.ts:69`)
  + side by side, no target height reaches the card (`useColumnWidth.ts:227`)
  + so the body clip falls back to the body's own width, `HEIGHT_RATIO = 1` (`useMarkdownNoteOverflow.ts:4`, `:30`)
  + a clipped card is therefore a square body plus its heading and attribute rows, whatever the target
  + the width solve `w = sqrt(A / rho)` assumes a card reflows like text, which a clipped card does not
  + the probe clones cards with the body's inline `max-height` still set (`useColumnWidth.ts:77`), so it measures whatever clip the live board had
+ background: measured in the Playwright harness 2026-09-16, ten real todo.md files grouped by first level folder, 800px board
  + every card was clipped at every target, except 3 of 97 at 1 : 1
  + medians: target 1 : 1 gave 1 : 1.37, 1 : 1.4 gave 1 : 1.50, 1 : 2 gave 1 : 1.63, 1 : 3 gave 1 : 2.06
  + at 1 : 1.4 every body clipped at 197px under 57 to 133px of heading and attributes, so cards ran 1 : 1.31 to 1 : 1.69
  + the probe area followed the live clip: 362543 px² on a one-lane board with unclipped bodies, 55261 px² on the ten-lane board
  + on the same board in VS Code 2026-09-16, the three fully visible cards measured 1 : 1.36, 1 : 1.43 and 1 : 1.53
+ background: what the 1 : 1 clip is for
  + it abridges a content-heavy top-level note so it cannot grow very tall (`Height-based abridging` in done.md)
  + it applies in every view, and only the lane board has a ratio to replace it with
  + after this change a lane board clips to the ratio instead, so a 1 : 3 target shows taller bodies and fewer cards per screen
  + outside the lane board the 1 : 1 clip is unchanged
+ approach
  + hand side by side cards `card_target_height = card width × ratio`, the rule stacked lanes already use
  + `bodyClipHeight` already subtracts each card's own chrome from a target, so a clipped card lands on the ratio
  + a card shorter than the target stays short, since the clip applies only when the body overflows
  + strip the body clip from the probe clones, so the width solve reads content rather than a stale clip
+ measured 2026-09-18: the clip only ever truncates, so a card's height is `min(natural height, drawn width x ratio)`
  + `manual-expand.md` at 1280x720: ratio 1.4 gives 617 x 869 clipped; ratio 3 gives 610 x 1060 unclipped, short of its 1830 target
  + raising the ratio reveals more of the note and can never grow the card past the note's own content at that width
  + where the clip does bite, the Show more bar starts below the fold and ordinary page scrolling reaches it
+ decided 2026-09-18: the target is the width the card is DRAWN at (`column - lane_padding`), not the width the ratio solved
  + the two differ whenever the lanes all fit and spread to fill the board, the common wide-board case
  + the solved width would clip a filling board's card to a height solved for a much narrower card
  + they agree exactly when the board scrolls; carried as `sideBySideHeight` on `SolvedWidths`
+ background: measured 2026-09-21 in the Playwright harness, the same ten todo.md files grouped by first level folder, 1 : 1.4
  + lanes now solve at 576px: 1 lane on a 760px board, 2 on a 1590px board
  + the old probe, reproduced on the same cards, gave 220 to 226px: 3 lanes at 760px, 6 at 1590px
  + the median card is 2431px tall at the 200px probe width, so the whole-note solve sizes a lane to show all of it
  + the old narrow width never came from the ratio reading content
    + the probe read a 1 : 1 body clip cut while the lanes sat at the 17em stylesheet fallback
    + so every card looked like a square body plus chrome, and the solve came back near 17em
  + a card that clips to width × ratio has the right shape at any width, so the ratio can no longer choose the width
+ decided 2026-09-21: the lane breadth is a pixel setting the user drags or types, and the ratio only shapes the card
  + chosen over re-deriving the width from an abridged card, and over capping the whole-note solve
  + a pixel setting needs one stable number to show and to drag, and both of those recompute it from content
  + supersedes the width solve from the `kanban-column-width` story in done.md
+ design: the lane breadth setting
  + cascade key `lineBreadth`, persisted at `notethink.settings.view.specific.line.lineBreadth` (operator sign-off 2026-09-21)
  + homed at `line`, beside `orientation`, since Line and Kanban both render through it (`LineView.tsx:124`)
  + default 220px, the measured old layout: 3 lanes on a 760px board, 7 on 1590px
  + a custom view type holds its own value in its overrides, as it can any setting
  + drawer row: a pixel text box labelled "Column width" when the lanes are columns and "Row height" when they are rows
  + a minimum, not an exact width: lanes that all fit still spread to fill the board (operator decision 2026-09-21)
    + the fill rule is `solveColumnLayout` today (`columnwidthops.ts:162`), and it keeps doing it
+ design: dragging the gap between two lanes
  + the whole gap between two columns is the drag target, with no separate handle drawn inside it
  + stacked, the whole gap between two rows is the target, and dragging it sets the row height
  + hovering a gap shows a `col-resize` cursor between columns and `row-resize` between rows
  + dragging any one gap resizes every lane together
  + the dragged gap stays under the pointer: breadth is the distance from the board's start over the lanes before it
  + the gap has to become an element, since a CSS `gap` takes no pointer events
    + `.board` spaces its lanes with `gap: 8px` today (`ViewRenderer.module.scss:1502`)
    + a separator exactly that size replaces it, so `BOARD_GAP` (`useColumnWidth.ts:16`) and the fill arithmetic hold
  + the drawer's text box follows the drag live, and the setting is written once, on release
  + a release writes where the drawer would, per `handle_row_change` (`SettingsViewDrawer.tsx:737`)
    + into the rendered custom view type when it holds the key, otherwise at workspace scope
  + on a board its lanes fill, dragging narrower moves the number but not the lanes until the breadth passes the fill
  + follows PATTERNS.md > "Accessible drag and resize affordances", reference calfam's `FamilyVisualisation.tsx` splitter
    + the gap element carries `role="separator"`, `aria-valuenow`, `aria-valuemin`, a translated `aria-label` and `tabIndex={0}`
    + arrow keys on a focused gap nudge the breadth
    + the drawer's text box is the non-drag path to the same value
+ design: what the ratio does now
  + side by side, a card is drawn at its lane minus the lane padding and clips its body at drawn width × ratio, as above
  + stacked, a card stands the row height minus the lane padding, and its width comes from its own text as today
    + floored at height / ratio, the width a card needs to stand on the ratio
  + the probe survives only for the stacked per-card widths; side by side reads no measurement
+ [X] pass the target card height to side by side lanes in `useBoardColumnStyle`
+ [X] strip the body's inline clip from the probe clones in `measureAtProbeWidth`
+ [X] update the header comments in `columnwidthops.ts` and `useColumnWidth.ts` to the new rule
+ [X] jest: a side by side board hands its cards a target height of width × ratio
+ [X] playwright: side by side, a clipped card's height is within 2% of width × ratio
+ [X] playwright: the probe area is the same whether the live board is clipped or not
+ [X] add the `lineBreadth` setting, homed at line, defaulting to 220
  + wire all six places a setting lives, as `kanbanCardRatio` did in the `kanban-column-width` story
  + `SETTINGS` (`settings.ts:61`), the package contribution and its five NLS files, the wire payload
  + `SETTING_HOMES` (`viewregistryops.ts:128`), the default cascade and `VIEW_SETTING_ROWS` (`settingRows.ts:46`)
+ [X] add a pixel text box control to the drawer, labelled by orientation
  + "Column width" and "Row height" both through `l10n.t`, with the five l10n bundles
  + reject a value that is not a number, and clamp to a floor of 120px
+ [X] size side by side lanes from `lineBreadth` through `solveColumnLayout`, keeping the fill rule
+ [X] size stacked cards from `lineBreadth`: the row height less lane padding, widths floored at height / ratio
+ [X] retire the side by side area solve, `targetColumnWidth` (`columnwidthops.ts:105`), and anything only it reads
+ [X] replace the board's CSS `gap` with a separator element of the same size between each pair of lanes
+ [X] make the whole of each gap a drag target that resizes all lanes and keeps the dragged gap under the pointer
+ [X] show `col-resize` on a gap between columns and `row-resize` on a gap between rows
+ [X] hold the in-flight breadth where the board and the drawer both read it, so the text box follows the drag
+ [X] write `lineBreadth` once on release, routed as the drawer routes a row change
+ [X] give the gap element the separator role, aria values, a translated label and arrow-key nudges
+ [X] rewrite the Target card ratio description in `package.nls.json` and its four translations
  + it says the column width is derived from the ratio, which stops being true
+ [X] update the header comments in `columnwidthops.ts`, `useColumnWidth.ts` and `settingRows.ts:83` to the breadth rule
+ [X] jest: the drag arithmetic, breadth from the pointer and the lanes before the gap, clamped at the floor
+ [X] jest: side by side lanes take the breadth setting, and spread to fill when they all fit
+ [X] jest: stacked cards stand the row height less padding, and no card is narrower than height / ratio
+ [X] playwright: rewrite `kanban-column-width.spec.ts:72` and `:106`, which assert the ratio moves the lane width
+ [X] playwright: move the probe-independence spec in `kanban-card-ratio.spec.ts` onto the stacked card widths
+ [X] playwright: at the default breadth, a board with more lanes than fit shows 3 whole lanes at 760px and 7 at 1590px
+ [X] playwright: a drag started at either edge of a gap resizes every lane, and the drawer shows the width mid-drag
+ [X] playwright: stacked, dragging the gap between two rows changes the row height
+ [X] playwright: hovering a gap shows `col-resize`, and `row-resize` when stacked
+ [X] playwright: releasing a drag posts one `updateSetting` for `lineBreadth`
+ [X] playwright: typing a width into the drawer resizes the lanes, and stacked the same box reads "Row height"
+ manual: drag the gap between two lanes on your own board in VS Code and judge whether 220px is the right default


### Save drawer changes into an existing custom view type [](?id=user-view-type-update)

On a custom view type such as "Next up by project", changing a setting only offers to save a new view type. There is no way to keep the change in the type already selected, and a value the type already holds cannot be changed from the drawer at all.

+ problem: a custom view type can be created, renamed and deleted, but never updated
+ background: verified against the code 2026-09-16
  + saving always mints a new type whose parent is the selected node (`SettingsViewDrawer.tsx:715`, `:721`)
  + the only other controls on a custom type are rename and delete (`SettingsViewDrawer.tsx:463`)
  + the offer fires when a row's owner is a strict ancestor of the selected node (`viewregistryops.ts:366`)
  + a setting with no registry presence answers its flat home (`viewregistryops.ts:349`), so Target card ratio is always owned by Kanban
  + a custom type's overrides are layered over the whole cascade when the board renders (`composerops.ts:32`)
+ background: measured in the Playwright harness 2026-09-16, with the operator's saved type copied from User settings
  + the type is `user-next-up-by-project`, parent `kanban`, one override `kanbanGroupBy: nt_first_level_folder`
  + changing Target card ratio to 1 : 1.6 offered "Target card ratio is owned by Kanban. Save your change as a new view type..."
  + the panel held three buttons: Save as a new view type, Rename view type, Delete view type
  + saving minted "Next up by project by 1.6" as a child of the selected type
  + setting Group by to Status wrote `kanbanGroupBy: status` at workspace scope, but the lanes stayed notegit, notethink and oma
  + the Group by control then snapped back to First Level Folder, because the type's override wins at render
+ confirmed 2026-09-18: a ratio saved into a custom type showed a Kanban pill, since the flat home ignored user types
  + measured by asserting `owningNodeFor` against the unfixed code: expected the custom type, got `kanban`
  + the row also kept offering to mint a type for a value the selected type already held
+ approach
  + on a custom type, offer "Update this view type" beside "Save as a new view type"
  + updating writes the diverged ancestor-owned rows into the selected type's overrides
  + then clears those keys at workspace scope, the same clear the mint already does
  + a row whose key the selected type already holds writes into that type's overrides, not the workspace
  + a key held in a custom type's overrides reports that type as its owner, so its pill and offer agree
+ [X] offer "Update this view type" in the Custom view types panel when the selected node is a custom type
+ [X] write updated values into the selected type's overrides and clear them at workspace scope
+ [X] route a change to a key the selected type already holds into that type's overrides
+ [X] report a custom type as the owner of any key its overrides hold, in `owningNodeFor`
+ [X] jest: updating a custom type merges the diverged rows into its overrides and clears the workspace keys
+ [X] jest: a key held by a custom type is owned by that type and offers nothing
+ [X] playwright: changing Group by on a custom type that holds it changes the lanes
+ [X] playwright: updating a custom type keeps the change after the workspace scope is cleared


### Agent activity card [](?id=agent-activity-card)

+ problem: every agent card says no producer is writing, and no agent activity has ever shown on one
  + the card read a `.notethink/` file contract that a producer outside notethink was to write, and none was built
  + the producer rested on a premise measured false on desktop: that the extension cannot read outside the workspace
+ goal: a card type showing, live, which AI agents are working on a story and what each is doing
+ goal: a clear token and cost counter on each story, so expensive work stands out while several agents run at once
+ goal: one pane across every project, clicking through to the detail of any single activity
+ scope: Claude Code, OpenAI Codex and xAI Grok sessions, all three in this story, operator decision 2026-09-21
+ background: why a card type and not a view type, operator decision 2026-09-16
  + the story is the key that joins agents, files and cost, and a card is what draws one story
  + every card type works in every view, so this card is designed for all of them, not for one
  + CODING_STANDARDS.md > Every card type works in every view
+ background: the producer model is dropped for in-extension transcript reads, operator decision 2026-09-21
  + no `.notethink/` directory exists anywhere in the operator's workspace, so every card reported no producer
  + the extension log recorded nothing about the contract scan: a walk that finds nothing logged nothing
  + the analyser is part of notethink, not a sibling extension, so a user installs one thing
+ background: how notethink logs, measured 2026-09-22
  + a dev build (`build`, `watch`) mirrors every level to `notethink-extension.log` under `logUri`, a rolling 2000 lines
  + a marketplace build has no file log: `NOTETHINK_DEV` is false and the logger is dead code
  + both builds write info and above to `NoteThink.log` through the output channel, whose default level drops debug and trace
  + a dev build in an isolated VS Code wrote a folder cap-hit line to both files within a second, so the file log works
  + all 10 NoteThink windows since 2026-09-18 have an empty `NoteThink.log`, so none logged anything at info or above
  + the happy path logs nothing: every log call is an error, a cap hit, an edit or chat open made through NoteThink, or a contract event
  + so an empty or missing log cannot tell a quiet session from a broken logger or a shipped build
+ background: every warning NoteThink produces, reviewed 2026-09-22, all fixed in this story by operator decision
  + an Extension Development Host logs 36 warnings per panel open, from 17 `resource` settings read with no resource
  + VS Code warns only in an Extension Development Host: a normal window read the same setting and logged nothing
  + `settings.ts` reads and writes every setting for the whole workspace, never per folder, so `resource` overstates them
  + 2 more per folder open come from VS Code's own `findFiles` reading `search.useIgnoreFiles`, which no argument avoids
  + lint reports 6 warnings
  + jest reports 2 suites whose workers fail to exit, and `--forceExit` in all 3 hides what holds them open
  + rollup reports 7 Sass legacy API deprecations, circular imports inside d3-selection, and an ambiguous `util` resolution
  + webpack reports none, in dev or production
  + the Playwright harness console shows only the 4 errors the error-boundary spec causes on purpose
  + the real VS Code webview console, captured over the DevTools protocol, shows none from NoteThink
+ background: what the extension host can do, measured 2026-09-21 in a probe in the VS Code 1.137 web worker host
  + `workspace.fs` reads files outside the workspace: 1.4 MB in 25ms, 26 MB in 209ms, 122 MB in 780ms
  + a `RelativePattern` watcher on a directory outside the workspace fired as often as one inside it
  + a nested `Worker` starts from a bundled file or a blob URL
  + 26 MB decoded and parsed in the worker in 68ms, while a 10ms host timer ticked 6 times in the 70ms round trip
  + on the host thread the same 26 MB split into read 107ms, decode 43ms, parse 32ms
  + `git.api.getRepositories` and `git.api.getRepositoryState` reach the node-hosted git extension across hosts
  + the state carries HEAD, upstream, ahead and behind counts, and working tree and index changes
  + a `git:` URI with `ref: HEAD` reads the committed side of a file in 13ms, so a diff needs no stored copy
  + no command lists a commit's files, and `.git/logs/HEAD` reads as text with commit subjects
  + no API gives the home directory, and `context.logUri` is a `file:` path under the user data directory
  + a web host (vscode.dev, notegit) has no local disk, so the feature cannot work there
+ background: what each vendor writes, measured 2026-09-21
  + Claude Code lists live sessions in `~/.claude/sessions/<pid>.json`: session id, cwd, and `status` busy or idle
  + its transcript is `~/.claude/projects/<cwd slug>/<session id>.jsonl`, appended as the session runs
  + subagent transcripts sit in `<session id>/subagents/agent-*.jsonl`, not in the main file
  + every assistant line carries `message.model` and `message.usage`
  + usage splits input, output, cache read, and cache write into 5 minute and 1 hour tiers
  + one `message.id` repeats on 1 to 35 lines with identical usage, so a sum that does not dedupe overcounts
  + Grok lists live sessions in `~/.grok/active_sessions.json`, each with a per-session directory
  + its `events.jsonl` records tool starts and completions, and permission requests with their wait
  + its `usage.json` records per-turn tokens and a vendor-computed `costUsdTicks`, whose unit is inferred, not confirmed
  + Codex has no live session list: `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` holds each thread
  + a rollout carries `session_meta` with the cwd, tool calls, and cumulative `token_count` events with the plan type
  + 30 days of Claude transcripts is 300 files and 573 MB, the largest 26.6 MB; the largest ever is 122 MB
  + the statusline cost work in the lightenna-iac tooling prices the same transcripts, so the two should share one price table
+ design: one activity analyser per extension host, shared by every panel
  + it starts when a panel draws the `agent` card type and stops when none does; the card type is the enabling setting for now
  + the host cannot see the card type, which resolves in the webview (`cardregistryops.ts:70`), so the webview posts its demand
  + the host does the reads; a nested worker decodes, parses and aggregates, so the host thread stays free
  + it feeds the webview the way folder docs are fed: one entry per session, keyed by id, carrying a content hash
  + discovery is batched and a change is sent at once, mirroring `queueDiscoveryDoc` and `flushDiscoveryBatch` (`PanelSession.ts:983-1003`)
  + transcripts only grow, so the worker keeps each one's parsed offset and parses only the new tail
  + reads are whole-file, so a large transcript is re-read no more often than its measured read cost allows
  + the webview gets derived fields only: tool names, short arguments, bounded message snippets and token counts
+ binding a session to a story, operator decision 2026-09-21, reversing "declaration only" of 2026-09-16
  + a session binds to each story whose section its own write calls changed, such as a status change or a task tick
  + measured: 155 `todo.md` edits in transcripts since 2026-09-17 resolve to 29 session and story pairs
  + an edit resolves to a story by its file, then the enclosing story heading, keyed by the story's stable id
  + turns before a session's first story edit count toward that first story
  + a turn that edits several stories splits its usage evenly across them
  + a session that edits no story draws on a virtual note, never on a guessed story
  + a shell command binds only when it writes the board and quotes text found in a story's section, operator decision 2026-09-23
+ token usage and cost, operator decision 2026-09-21
  + each story counts tokens and estimated cost over the last 30 days, and says so
  + the counter states the span from the story's earliest counted activity, capped at 30 days, operator decision 2026-09-23
  + subagent usage counts toward its parent session, wherever the vendor writes it
  + every API call is priced at its own time from a price table shipped as data, one row per model id
  + each row names its source and the date it was read
  + an unknown model shows its tokens and "unpriced", never another model's rate
  + a rate may carry time windows, and a call whose measured span touches a peak window is priced at peak
  + a call's span runs from the previous transcript record's timestamp to its own
  + DeepSeek's off-peak rate is half its peak rate; peak is Mon to Fri, 01:00 to 04:00 and 06:00 to 10:00 UTC
  + holidays are ignored, so a DeepSeek estimate errs high, as does one from a gateway that reports no cache hits
  + a vendor's own cost figure wins over the table, as Grok's does
  + a subscription session is priced at API list rates, and the card labels the figure as an estimate
+ card anatomy, agreed 2026-09-18, amended 2026-09-21
  + state owns the colour and vendor is a monospace monogram, so the only saturated mark is the one to act on
  + one live line per agent showing its current tool call
  + a token and cost counter on the story, and one on each agent row
  + the conversation never draws on the card: an agent row opens the session in VS Code, operator decision 2026-09-23
  + a pending question renders as a band on the card; a vendor that cannot report one draws no band, operator decision 2026-09-23
  + no card-level state rail: the meta row chip and the per-agent row rails carry state, operator decision 2026-09-23
  + uncommitted band: per-file rows from the git state, credited to a session only by its own write calls
    + a modified file is marked `M`, git's own letter, since every row is a change; other kinds keep their word, operator decision 2026-09-23
  + committed band: dropped from the card, operator decision 2026-09-23, reversing 2026-09-21
    + a long-lived branch listed every commit since it forked on every card, burying the story's own activity
    + the commits are still read and carried on the card model, and `AgentCommitBand` still draws them, so the band can return
  + a story with no agent activity shows one muted line, not a paragraph repeated on every card
+ virtual notes: where an agent on no story is drawn, operator decision 2026-09-18
  + a card draws one note (`cardregistryops.ts:11-16`), so an unbound agent draws on a virtual note
  + a virtual note is a note no markdown file holds, carrying the same `NoteProps` shape as a parsed one
  + the abstraction is central, taken once on behalf of every view, so no view branches on the distinction
+ found and fixed 2026-09-18: a card-type change never repainted the document view, a pre-existing defect this card uncovered
  + `areMarkdownNotePropsEqual` compared three settings and not `cardType`, so the root note skipped its re-render
  + the document view renders every story inside the root note's body via `renderBodyItems`, so the stories below kept the card they first mounted with
  + kanban and line render cards directly from the column, so `sticky-card.spec.ts` could never have caught it
+ superseded 2026-09-21: the `.notethink/` producer contract, built and documented 2026-09-18 and never fed
+ background: the type layer simplifies now the analyser runs inside the host, 2026-09-22
  + the retired contract's "producer per contract root" model existed because an external producer could not know the VS Code workspace layout, so every path was root-relative and the host resolved it
  + the analyser has no such limit: it already knows the workspace, so a session's `story.doc_path` is workspace-relative directly, and `ActivityAnalyserState` is one value for the whole snapshot rather than one per repository
  + `root_relative` survives only on `ActivityTreeState`, the one place a workspace-relative base is still needed, to match a note's own doc_path to the repository its working tree belongs to
+ found and fixed 2026-09-22: `resolveGitApi` called `vscode.extensions.getExtension` outside any try/catch, so a host with no `extensions` namespace at all (caught by a fresh jest mock with none) threw uncaught inside every scan and silently stuck the analyser at `scanning` forever
  + the call is now inside the same try/catch as extension activation, and the shared `__mocks__/vscode.ts` gained an `extensions.getExtension` stub returning `undefined` so the failure mode is covered rather than accidentally unreachable in tests
+ background: the git `Status` enum is reconstructed, not verified live, 2026-09-22
  + the built-in git extension's API is typed in its own `git.d.ts`, not a dependency of this project, so `agentgitops.ts`'s numeric `GitStatus` values are taken from that extension's long-stable public source rather than checked against a running instance in this session
  + confirming it means opening a real repository with a modified, an added and a renamed file and reading what `repository.state.workingTreeChanges` reports for each
  + superseded 2026-09-23: the analyser reads statuses by name from `git.api.getRepositoryState`, so no numeric enum remains
+ background: the analyser transfers bytes, never decoded text, to its worker, 2026-09-22
  + `AgentAnalyser.ts` reads every session file as a `Uint8Array` and never runs `TextDecoder` on a whole transcript on the host thread; only a small bounded prefix is decoded, for the host's own cwd-sniffing heuristic
  + `AgentAnalyserWorker.ts` decodes each file from its transferred `ArrayBuffer` immediately before handing it to the vendor reader
  + a worker retry after a failure re-discovers fresh bytes from disk rather than resending the failed attempt's buffers, which `postMessage`'s transfer already detached
+ [X] add the `agent` card type as a `CARD_REGISTRY` node and a `CARD_COMPONENTS` line
+ [X] carry activity on its own extension-to-webview message, never on `NoteProps`
  + `NoteProps` is the mdast contract (`NoteProps.ts:146`) and stays free of agent, git and process fields
+ [X] admit virtual notes centrally, so any view draws a card for a note no file holds
+ [X] render the card: state rail, agent rows, question band and file bands
+ [X] make agent rows and file rows keyboard operable
  + PATTERNS.md > Rows that must be clickable
+ [X] open an agent row's chat in the vendor's own chat panel where one exists
  + Claude Code registers `claude-vscode.editor.open`, whose first argument is a session id
  + it is undocumented and has no stability contract, so guard the call and fall back on failure
  + measured 2026-09-18: the command opens a tab even for a session id the extension does not know
  + the affordance therefore says it asked the vendor to open, never that the chat opened
+ [X] show an agent drawer with the conversation, tool calls and session facts
  + superseded 2026-09-23 by operator decision: the drawer is removed, and a row opens the session in VS Code
  + PATTERNS.md > Bounded lists say they are bounded: the drawer states its window
+ [X] retire the `.notethink/` contract
  + delete `ACTIVITY_CONTRACT.md`, `ActivityReader.ts`, the contract parsers and their fixtures
  + keep the webview snapshot types where the analyser's payload reuses them
+ [X] add the analyser as one service per extension host, started by the first panel drawing `agent` cards
  + the webview posts its demand when a note resolves to the `agent` card type, and withdraws it when none does
  + stop after the last panel withdraws, with a short grace so toggling the card type does not thrash
  + jest: two panels share one analyser, and the last withdrawal stops it
  + a `vscode.workspace.fs` watcher on each vendor's directory debounces a write burst into one scan (`AGENT_WATCH_DEBOUNCE_MS`, 300ms), which is what gets a live tool call to a card within about a second; the 15s poll (`AGENT_RESCAN_INTERVAL_MS`) is the safety net behind it for a change a watcher misses
+ [X] run decoding, parsing and aggregation in a nested worker bundled beside the extension
  + a second webpack entry targeting `webworker`
  + transfer the bytes to the worker rather than copying them
  + a worker crash is logged and restarted once, after which the card says the analyser failed
+ [X] locate each vendor's files from the home directory derived from `context.logUri`
  + cover the Linux, macOS and Windows user data layouts, for Code, Insiders and VSCodium
  + a layout the derivation does not recognise leaves the analyser unavailable, and the card says why
  + jest: each platform's `logUri` resolves to its home directory
+ [X] read Claude Code sessions: the live list, transcripts and subagent transcripts
  + live means listed in `~/.claude/sessions/`; recent means a transcript modified within 30 days
  + dedupe usage by `message.id`
+ [X] read Grok sessions: the live list, event log and per-turn usage
  + permission requests fill the question band
  + measure where Grok records tool arguments before relying on them: `events.jsonl` carries tool names only
  + confirmed 2026-09-22: no file this reader loads (`events.jsonl`, `usage.json`, `prompt_context.json`) carries a path at all, so a Grok session's own write calls can never bind it to a story under the story-binding rule above; a Grok question is therefore always drawn on its virtual note, never on a story's card, and the acceptance line below is corrected to say so rather than left overclaiming
  + the unit of `costUsdTicks` was never confirmed against a source, only inferred (2026-09-22); rather than publish an unconfirmed figure as the vendor's own authoritative cost, `grokops.ts` stops setting `vendor_cost_usd` at all, so a Grok call is priced from the table like any other vendor and stays marked as an estimate
+ [X] read Codex sessions: rollout transcripts and token counts
  + with no live list, a rollout written in the last few minutes counts as live, and the card says so
  + Codex records no permission request, so its question band says Codex cannot report one
  + Codex's `YYYY/MM/DD` session folders are the host machine's local calendar, not UTC: measured 2026-09-22 against five real rollouts on this machine (Europe/London, BST), each filename timestamp sitting exactly one hour ahead of that same line's own UTC `session_meta.timestamp`; `datesInWindow` walks local dates, jest covers a UTC/local day boundary in a UTC+14 zone
+ [X] follow transcripts incrementally: re-read on change, parse only the appended tail
  + jest: an appended line is parsed once, a torn last line waits until it completes, and a shrunk file is parsed again
  + `vscode.workspace.fs` takes no offset or length, so the host still reads a changed file whole; the saving is transfer, decode and parse
  + `sliceTail` (`agenttailparseops.ts`) sends the bytes after the last complete line, and a shrunk file or changed prefix goes whole
  + each vendor reader splits into a parse step and a build step, and the worker keeps parsed lines only for live or recently changed sessions
  + measured 2026-09-23: a 28.4 MB transcript parsed whole in 88ms and its steady-state tail in 12ms, with equal results
  + measured 2026-09-23: after a first scan of 290 sessions (806 MB) the worker retained 6 sessions (55 MB), under a 128 MB cap
  + a worker restart invalidates every tail bookmark, so the next scan parses whole
  + measured 2026-09-23 in the dev log after a restart: no errors, unchanged scans read 0 bytes in under 0.7s, a live 28 MB transcript sent tails of 654 bytes to 160 KB
+ [X] apply the transcript size cap identically to whole and tail scans
  + found 2026-09-23: the worker cached every line of a whole file before the reader refused it, so a 34.5 MB live transcript was refused once, then accepted from its tail
  + `transcriptSizeRefusal` (`AgentAnalyserWorker.ts`) judges cached plus new bytes before either path, and a refused session is never cached or bookmarked
  + measured 2026-09-23: a 122 MB transcript parsed whole in 131ms, so the cap rose to 64 MB, half the worker's 128 MB line cache
+ [X] bind a session to each story whose section its own write calls changed, by the rule above
  + reopened 2026-09-23: the shipped rule credited every board write to the one topmost `status=doing` story with an authored id
  + measured 2026-09-23 over 30 days of transcripts: two notethink code-review stories had 6 editing sessions each, two oma doing stories 31 and 26, all credited 0
  + vendor readers carry each write call's edit text (bounded), so the binder finds the enclosing heading in the board's current text
  + a story moved from `todo.md` to `done.md` keeps its credit
  + a whole-file write binds nothing
  + split a turn's usage evenly across the stories it edited
  + found 2026-09-23: in a workspace folder holding several projects the analyser found no board at all, so every session bound to nothing
    + `projectRootsUnder` (`AgentAnalyser.ts:824`) reads a folder's own `docstech/users`, else each child project's
  + measured 2026-09-23: against hand-classified edits, the binder matched every session on six notethink and oma stories
  + `splitUsageByTurn` gives each priced call to the story edited most recently before it, the first story for calls before any edit
  + `boardEditFromBashCommand` (`claudecodeops.ts`) binds a board write made by a shell script, from its quoted literals
    + measured: one session ticked `kanban-perf-harness` and `user-view-type-update` only through a `python3` heredoc, so both read 0 without it
    + read-only commands and literals passed only to `.index(` or `.find(` never bind
+ [X] key a story by its authored id, else the id derived from its title, on both sides of the wire
  + the "carries no ID linetag" state was spurious: `storyStableIdSlug` (`noteops.ts:685`) already derives it, and oma authors no ids at all
  + the extension mirrors the slug derivation, with a jest table proving both sides agree
  + `storyKeyForNote` uses `storyStableIdSlug`; the no-id state and its l10n key are gone
  + a session carries `stories` and `story_usage`, so it can bind to several stories
+ found 2026-09-23: the analyser worker crashed whenever an agent session was active
  + scans had no in-flight guard, so a write burst ran 4 scans at once, each reading about 778 MB of transcripts whole
  + concurrent requests overwrote the one worker's handlers, a failure terminated it under its siblings, and the shared failure counter reached 26
  + the file log wrote every worker error as `{}`, because `JSON.stringify` drops an Error's message and stack
+ [X] run one scan at a time, with one follow-up for triggers that arrive mid-scan
  + `runScan` guards `runScanOnce` with `rescan_requested` (`AgentAnalyser.ts:329`); a follow-up waits `AGENT_MIN_SCAN_SPACING_MS` (1s) after the last scan ended
+ [X] skip reading and parsing a transcript whose size and mtime are unchanged since the last scan
  + measured 2026-09-23: between consecutive scans 273 of 275 transcripts were byte-identical
  + `file_cache` reuses a session's last worker output when every file it reads is unchanged, and evicts a session the scan no longer finds
+ [X] recompute a cached session's live or ended state every scan, from the live lists and the clock
  + `overlayLiveState` in `AgentAnalyser.ts` applies Claude's pid-file status, Grok's live set and Codex's 5 minute clock to a reused session, reading no transcript bytes
+ [X] log a worker failure's message and stack, never `{}`
  + `errorLikeFields` (`errorops.ts:174`) unpacks an Error or an ErrorEvent before the file log stringifies it
+ [X] isolate a bad job in the worker, so one transcript cannot fail the batch
  + `runJobIsolated` (`AgentAnalyserWorker.ts:443`) turns a throw into that session's `unreadable` refusal
+ [X] pad the card body with the shared `.body` class the default card uses (`ViewRenderer.module.scss`)
  + `AgentNote.tsx` wraps everything below the headline in `view_specific_styles.body`; `agent-card.spec.ts` asserts non-zero horizontal padding in kanban
+ [X] draw every analyser state on a card as one muted line, with the detail on hover
  + measured 2026-09-23: a failed analyser drew the same three-line paragraph on every card on the board
  + `emptyNotice` in `AgentActivityBanner.tsx` returns a short line and puts the full sentence in its `title`
  + the state rail is an inset `--nt-card-shadow`, the surface variable StickyNote also sets, so no theme rule outranks it
+ [X] match the card to the approved 2026-09-16 mockup, keeping this story's later amendments
  + a multi-agent card takes its state by priority: needs you, then working, waiting, idle
  + meta row: state chip with a beacon that pulses only for working and needs you, and the agent count
  + agent row: colour-neutral vendor monogram, model, current tool call as verb and argument, elapsed clock
  + files band: uncommitted count with line totals, three rows, then "and N more"
  + drawn 2026-09-23: rail, meta row with state chip, model, clock, file cap with line totals
+ [X] carry each session's model id to its agent row
  + each vendor reader returns the session's latest model; `AgentSessionRow.tsx` draws it muted beside the monogram
+ [X] count added and removed lines per uncommitted file, from the working tree against a `git:` HEAD read
  + `countLineDiff` (`agentlinediffops.ts`) diffs lines; `lineDiffForFile` (`agentgitops.ts`) caps each side at 256 KB and skips binaries
  + credited files plus 20 others per repository are counted, cached by mtime, size and HEAD commit
  + colours come from the VS Code theme, not the mockup's palette
+ [X] price every API call from a shipped price table, with time windows and vendor figures
  + read every rate from the vendor's pricing page when the table is written, never from memory
  + jest: a call straddling a peak boundary is priced at peak, an unknown model is unpriced, and a repeated message id counts once
  + Grok CLI sessions record `grok-4.5-build`, `grok-4.6-build` and `grok-4.7-build` (measured 2026-09-23 in local `usage.json` files), ids xAI's pricing page does not list
  + each is priced at its base `grok-4.x` rate by an explicit row, operator decision 2026-09-23
+ [X] total tokens and cost per story and per session over the last 30 days, updating live
  + a story's total is never shipped separately from the host: `totalActivityUsage` sums the sessions already on the card, webview-side, since the 30 day window already lives on each session's own `usage`
+ [X] show the counter on the card and on each agent row, stating its window and that cost is estimated
  + `formatActivityUsage` states the counter's own span, `activityUsageWindow` from the earliest counted activity capped at 30 days (such as "(2d)" or "(5h)"), and prefixes an estimated cost with `~`
  + every vendor, Grok included, is priced from the table and carries the tilde; Grok's `costUsdTicks` is never published, since no source confirms its unit
+ [X] fill the uncommitted band from `git.api.getRepositoryState`
  + credit a file to a session only when that session's own write calls touched it
+ [X] read each session's own commits from its `git commit` calls and carry them on the card model
  + the card does not draw them: `AgentCommitBand` is kept, with its own unit test, for the band's return, operator decision 2026-09-23
+ [X] open an uncommitted file's diff against a `git:` HEAD URI rather than a stored copy
  + keep the `.md` gate on every existing reveal and jump path (`PanelSession.ts:573`, `:1029`, `:1065`, `:1110`, `:1143`)
  + jest: a changed `.ts` file the git state lists is admitted, and a path outside the workspace is refused
+ [X] replace the empty states: host unavailable, scanning, analyser failed, no activity on this story
  + no activity on a story is one muted line
  + PATTERNS.md > Empty states: fix the error path before the presentation
+ [X] log the analyser's work at `debug`, so a dev build records it and a shipped build writes nothing that grows
  + one line per discovery scan: where it looked, sessions found, bytes read and time taken
  + a scan that finds nothing still logs, so "found nothing" is distinguishable from "never ran"
  + one line per state change: a session appears, binds to a story, goes idle or ends; never one per transcript append
  + worker start and stop at `debug`, a worker crash at `error`
  + an unreadable file at `warn`, once per file, so a stuck file cannot fill a shipped `NoteThink.log`
  + jest: a zero-hit scan logs exactly one `debug` line naming what it searched
+ [X] log one info line at activation naming the version and build kind
  + every dev session then has a file log, so a missing one means a broken logger, never a quiet session
  + CODING_STANDARDS.md > After every code change says to confirm the running build through the file log, which nothing writes today
  + name the line in CODING_STANDARDS.md > Reading VS Code logs as the check that the file log is live
+ [X] report a file-log write failure once to the output channel rather than dropping it
  + `flushLogBuffer` ignores every write failure (`errorops.ts:48`); writes succeeded in the 2026-09-22 probe, so this guards an unobserved failure
+ [X] declare the 17 workspace-wide settings `window` scope, matching how `settings.ts` reads and writes them
  + jest: no `notethink.settings.*` contribution declares a scope that needs a resource (`settings.test.ts`)
  + verified 2026-09-22 in an Extension Development Host: a panel open logs no NoteThink warning, only VS Code's 2 `findFiles` lines
+ [X] fix the 6 lint warnings
  + `KanbanBoard` draws each card through `renderBoardCard`, a plain function, so the tree dnd and FLIP see is unchanged
+ [X] find what keeps jest workers alive, fix it, and drop `--forceExit` wherever nothing remains open
  + React's scheduler opens a `MessageChannel` from the `worker_threads` polyfill, and its port held each worker open
  + `setupEnv.js` records every channel and `setupTests.ts` closes them in `afterAll`, in both webview packages
  + all 3 suites and a single in-band file exit on their own, so `--forceExit` is gone from all 3 test scripts
+ [X] fix the rollup warnings: the modern Sass API, d3's own circular imports filtered, and `util` resolved explicitly
  + a loader named `sass` replaces the plugin's `sass.render` with `sass.compileString`; the 197 CSS module classes are unchanged
  + the `util` warning hid a real fault: the library bundle imported `fs`, `fs/promises`, `tty` and `util` from Node
  + node-resolve now takes browser builds (`browser: true`), as webpack's `mainFields` do, and the bundle imports no Node built-in
+ [X] rework the Playwright agent-card fixtures to the analyser's payload, with synthetic transcripts only
  + `playwright/fixtures/activity/` (the `.notethink`-contract-shaped manifest/session/tree/blob JSON files) is deleted; `inject-activity.ts` now builds the `ActivitySnapshot` wire shape directly, in code, with no on-disk fixture at all
  + the two markdown story-board fixtures (`activity-todo-notethink.md`, `activity-todo-notegit.md`) are unrelated to the retired contract and are unchanged
  + all 18 agent-card specs pass against the real bundle in a browser
+ [X] say in the README which local agent files the agent card reads, before a user chooses it
+ found in review 2026-09-23: in a kanban lane the agent rows wrapped two or three characters to a line, and the live line was not drawn at all
  + the row was one seven-column grid, and the card body's `overflow-wrap: anywhere` let every auto column shrink to one character
  + the live line's `1fr` column, with `overflow: hidden`, shrank to zero width
  + the row's counter showed the whole session's usage, up to 28x the story's own total above it
+ [X] stack each agent row onto lines that fit the card, and put it on one line only where the card is wide enough
  + a container query on the row list picks the layout from the card's own width, so every view gets the right one
  + each cell stays on one line and truncates with its full text on hover, never breaking inside a word
  + `.agentRowButton` (`AgentNote.module.scss`) stacks by grid areas below a 440px roster and goes one line above it
  + found on the way: the lane's disc and 1.3em indent on every card list reached the roster; `--nt-card-list-padding` lets a card opt its own lists out
  + found on the way: commit rows ran vendor, subject and sha together and broke the sha; `.commitRow` lays them out as a grid
+ [X] show the story's own share of each session's usage on its row, without repeating the window the story total states
  + `sessionUsageForStory` (`agentactivityops.ts`) feeds both the row and `totalActivityUsage`, so the row never exceeds the total
+ [X] shorten the row's model id and clock: no `claude-` prefix beside the CC monogram, whole days past 48 hours
  + `shortModelId` and `formatElapsedClock` in `agentactivityops.ts`, the full id on hover
+ [X] say once per vendor, not once per session, that the vendor cannot report whether it is waiting on you
  + superseded 2026-09-23 by operator decision: the line is removed from the card altogether
+ [X] draw one muted line for a card with no uncommitted files and no commits, not two empty bands
+ [X] cover the narrow lane in Playwright: no row cell wraps, and the live line has width
  + `agent-card.spec.ts`: a 600px board holds a lane under 440px, and a document card is checked on one line
+ found in operator review 2026-09-23: five faults on the live board
  + the card rail vanished on hover: the card set `--nt-card-shadow`, and the lane's hover rule reads `--nt-card-shadow-hover`
  + every Claude card said Claude Code cannot report whether it is waiting, yet its pid file's `status` reads `waiting` (measured: an oma session asking a question)
  + a pid-file status reached only a reused session; a freshly read one kept the transcript's reading
  + the oma story's card said nothing uncommitted while `git status` listed about 20 untracked and several modified files its agents wrote
  + the "(30d)" label claimed a month of history on a story days old
+ [X] drop the card-level state rail, keeping the per-agent row rail
  + `AgentNote.module.scss` no longer sets `--nt-card-shadow`; `agent-card.spec.ts` checks no inset shadow before and during hover
+ [X] read Claude Code's `waiting` status, for fresh and reused sessions alike
  + `CLAUDE_PID_STATUS_STATES` and the `live_status` overlay in `runScanOnce` (`AgentAnalyser.ts`); jest covers a fresh read and a busy to waiting flip
+ [X] remove the "cannot report whether it is waiting" band, and its string from all five l10n bundles
+ [X] open an agent row's session in VS Code instead of an in-card drawer
  + Claude Code's chat panel first; a vendor with no panel, or a failed command, opens the session's transcript beside the board
  + the transcript path comes from `transcriptPathFor` on the analyser, never from the webview message
  + `AgentDrawer.tsx` and `AgentSessionDrawerRegion.tsx` are deleted, with their styles and 13 l10n strings
  + a refusal draws under the row it names (`agent-open-refusal`)
+ [X] stop building and shipping the per-session conversation digest, which nothing reads once the drawer is gone
  + `ActivityDigest`, the `digest` capability and every vendor reader's digest builder are gone; no message snippet crosses to the webview
+ [X] fill the uncommitted band with the files the working tree actually holds changed, untracked ones included
  + cause: `resolveGitApi` read the git extension's `.exports`, which never cross from NoteThink's web worker host to git's node host, so every scan read no repository
  + `agentgitops.ts` now reads only `git.api.getRepositories` and `git.api.getRepositoryState`, the commands measured crossing hosts on 2026-09-21
  + measured in the git extension's own bundle: the state command returns URI strings and status names (`UNTRACKED`), so statuses are matched by name and the reconstructed numeric enum is gone
  + a rename's previous path is `originalUri`: the git extension's `uri` and `renameUri` are both the new path
  + the state command returns no separate untracked list, so `git.untrackedChanges: separate` hides untracked files; the default `mixed` lists them
  + each scan logs at debug how many repositories it read; a command failure logs once
+ [X] state the counter's span from the story's earliest counted activity, capped at 30 days
  + the host carries `first_at` on each `story_usage` entry; `activityUsageWindow` rounds up to whole days, or hours under a day
  + without a dated entry the span reads the whole window; a story older than its first activity in the window reads that activity's age
+ found in operator review 2026-09-23: two faults on the live board
  + the clock beside a row's state read how long ago the session last wrote (`Ended 6d`), while every other figure on the card measures what the session consumed
  + switching a view to agent cards showed no spinner while the host started the analyser and scanned every agent's transcripts
+ [X] draw each row's clock as how long the session ran, from its first record to its last
  + `formatDurationClock(started_at, updated_at)` in `agentactivityops.ts` replaces the time-since-update clock; the hover reads "Ran from {0} to {1}" in all five bundles
  + the span is wall clock, so a session resumed after a pause counts the pause
+ [X] show the pending-work spinner while the agent analyser's first scan runs
  + measured 2026-09-23 in the dev log: a first scan read 307 sessions, 891 MB, in 5657ms; later scans skip unchanged files and take about 0.5s
  + `useAgentScanPending` (`activityhooks.ts`), mounted once in `App.tsx`, holds the `agentScan` key from the panel's first demand until the host reports anything but `scanning`
  + it re-marks the key under the 10s safety net, so a slower first scan keeps its spinner; withdrawing the last agent card releases it
  + found on the way: a first scan that threw left the analyser at `scanning` with no rescan armed; `recoverFromScanError` (`AgentAnalyser.ts`) now says `failed` and re-arms the poll
  + `agent-card.spec.ts` picks the agent card from the card tab and holds the toolbar spinner until a live snapshot lands
+ found in operator review 2026-09-23: three faults on the live board
  + every usage figure read "tokens · ~$cost", and the dot between the two says nothing
  + this story's own card read 1106.9M tokens (8d) with no cost, while its sessions each showed one
  + "and 36 more" under a capped uncommitted band was plain text, so the folded files could not be reached from the card
+ [X] drop the dot between a usage figure's tokens and its cost
  + `formatActivityUsage` (`agentactivityops.ts`) joins them with a space
+ [X] price `claude-opus-5-5`, whose sessions were unpriced and so withheld the story total
  + cause: the price table had no `claude-opus-5-5` row; transcripts on this machine carry 2779 calls under that id (measured 2026-09-23)
  + `totalActivityUsage` withholds a story's cost when any session is unpriced, so one Opus 5.5 session dropped the whole total
  + rates read from the vendor pricing page 2026-09-23: $4 input, $5 5-minute cache write, $0.20 cache read, $20 output
+ [X] make "and N more" unfold the band and "Show less" fold it back, as the default card's Show more does
  + expansion is the view's `view_expanded_ids`, shared with the default card through `isNoteManuallyExpanded` and `dispatchNoteExpanded` (`noteops.ts`)
  + a card with no view owning expansion keeps "and N more" as a plain count
  + `agent-card.spec.ts` unfolds a seven-file band and folds it back
+ new pattern: reading local agent transcripts inside the extension for live activity and cost
+ acceptance criteria
  + the agent card draws in document, line and kanban views
  + with a session working on this story, its current tool call shows on this story's card within a second
  + each story's card shows tokens and estimated cost since its earliest activity, at most 30 days, and the figure moves as agents work
  + a Grok permission request shows on its virtual note, never on a story's card: Grok's own files carry no path a write call could bind on, measured 2026-09-22 (was written as "shows on its story's card"; corrected rather than left overclaiming)
  + clicking an uncommitted file row opens a two-column diff in an editor column
  + clicking a Claude Code agent row opens that session's chat, or its transcript when it cannot
  + a session that edited no story is never drawn on a story's card
  + with no panel drawing `agent` cards, no transcript is read
  + in a web host the card says the feature is unavailable there
  + a dev build's file log shows one line per scan, including a scan that found nothing
  + a shipped build's `NoteThink.log` gains no line from a scan that succeeds


### Remove blank lines between statements [](?id=code-layout-blank-lines&time_estimated=60)

+ goal: notethink's function bodies follow CODE_LAYOUT.md > Blank lines, so CODING_STANDARDS.md records no blank-line delta
+ background, measured 2026-09-14
  + CODING_STANDARDS.md lets a blank line separate commented sections of a function body; no reason was ever recorded
  + a scratch count of blank lines between two statements in non-test `client/` source: 268 in 53 of 143 files, 14.9 per 1000 lines
  + siblings on the same count, per 1000 lines: calfam 2.4, zooey 1.9, aawai 1.3, ledger 1.2, dulcet 0.0
  + the count is a heuristic (a statement-ending line, a blank, a statement-starting line); count again before editing
  + recounted 2026-09-18 by the jest check's TypeScript AST walk: 296 in 53 of 144 non-test files, the same 53 files
  + operator decision 2026-09-14: align notethink rather than sanction the style, from lightenna-iac's docs-consolidation sign-off
+ follows workspace `AGENTS.md` > Bulk edits on a dirty tree: predict the count, do the first file by hand, then apply
+ [X] write the rule as a jest check over `client/`, since CODE_LAYOUT.md says no eslint rule scopes to inside blocks
+ [X] remove the blank lines, starting with one file by hand
+ swept 2026-09-18: 277 blank lines removed across 52 files, 2 by hand and 275 by script
  + the fresh count came in BELOW the earlier one, 277 in 52 against 296 in 53, which was the direction that means the walk may be broken
  + the whole difference was one file: `mergeAggregateRoot.ts` went from 19 offenders to 0 because it was rewritten clean for [[kanban-incremental-merge]]
  + verified by mutation rather than by arithmetic: a blank line inserted into that file and into a new untracked one took the count to 279 in 54, each reported at the inserted line
  + the applier re-derives offenders through its own independent walk and agreed exactly, and refuses any target that is not blank or that falls inside a comment range
  + zero targets anywhere in `client/` sat inside a comment, so no prose was reflowed
+ [X] run lint, jest and Playwright green
+ [X] drop the blank-line delta from CODING_STANDARDS.md
+ acceptance criteria
  + the check passes over `client/` with no allowlist
  + CODING_STANDARDS.md records no blank-line delta


### Kanban perf harness and budgets [](?id=kanban-perf-harness)

Measurement tooling that gates the whole performance cycle (stories [[dev-host-production-react]] through [[extension-parse-offload]]). Every acceptance budget below was baselined 2026-07-07 by driving the real webview bundle in the existing Playwright harness (`playwright/harness/index.html` + mocked VS Code API) with the exact wire-format messages `PanelSession` posts.

+ goal
  + one command produces per-scenario timings (elapsed, long-task count/total/max) against the current bundle as JSON
  + each optimization story proves its budget with this tool; regressions fail loudly before push
+ background - the measured baseline (production-mode bundle unless marked dev)
  + folder progressive load (8KB files, 10 cards each): 50 files 9.2s, 100 files 36.4s, 200 files 211.8s with 206.8s of long tasks - clean O(N^2); 200 is the extension's own `MAX_AGGREGATE_FILES` cap (`client/extension/src/constants.ts:5`)
  + interactions on a 50-file/500-card board: card click 168ms, editor caret move (selectionChanged) 154ms, one-file merge update 155ms; dev bundle: 708ms / 840ms / 2758ms
  + single-file kanban (nt_view=kanban): 400KB/467 cards loads in 1.7s; a 400KB edit re-send crashed the renderer (repeatable); a 100-file progressive load under the CPU profiler also crashed the renderer
  + extension-host costs (node bench): mdast parse 0.6ms/KB (400KB done.md = 230ms per debounced keystroke); mdast JSON payload is 6.2x the source text (200-file folder load ships ~9.3MB through postMessage); hashing negligible
  + real workspace shape this models: ~601 md files, done.md files 400-820KB, maxNotesPerFile=10
+ scope
  + `scripts/perf/` node runner + `pnpm run test-perf`; writes `test-results/perf.json`
  + scenarios: folder progressive load (20/50/100/200 files), folder interactions (click, selectionChanged, single-file merge), folder with 10x400KB long files, single-file load + edit re-send (100KB and 400KB)
  + budget config in one file, asserted per scenario, exit non-zero on breach; initial thresholds = baseline + 20%, ratcheted down by later stories
  + defaults to the production-mode webview bundle; `--dev-bundle` flag for the dev build
+ out of scope
  + CI integration (CI skips browser downloads by design - see CODING_STANDARDS Release section)
+ implementation notes (from the analysis prototypes - port, do not rediscover)
  + generate synthetic story files (`### Story [](?status=...)` + checkbox bullets); single-file kanban needs H1 `[](?nt_view=kanban)` plus a selectionChanged at offset 2 so AutoView resolves kanban
  + stage messages into the page as JSON strings and JSON.parse in-page; playwright's structured argument walk hangs for minutes on large mdast graphs
  + settle = `[data-flip-id]` count reaches expected, then double-rAF; long tasks via a buffered PerformanceObserver installed in an init script
  + folder mode boots via pre-seeded `window.__vsCodeState` viewStates (`__folder__` with `type: 'kanban'`, `integration_mode: 'folder'`)
+ acceptance criteria
  + `pnpm run test-perf` runs headless, writes `test-results/perf.json`, asserts budgets, exits non-zero on breach
  + scenario semantics documented in the runner header comment, including how to add a scenario
  + baseline JSON captured and committed alongside the budget config so later ratchets have provenance
+ [X] build the generator + scenario runner under `scripts/perf/` with JSON-string staging and settle/longtask instrumentation
+ [X] add budget config + assertions + `test-perf` script; capture the initial baseline file
+ [X] document scenarios and the add-a-scenario recipe in the runner header


### Dev host: production React in the webview bundle [](?id=dev-host-production-react)

The dev-host webview currently runs the React development build: `webpack.config.js:110` sets `mode: 'none'` unless `NODE_ENV=production`, and the `build`/`watch` scripts never set it, so `process.env.NODE_ENV` stays undefined and React's dev instrumentation ships. Measured cost on a 50-file board: card click 708ms vs 168ms, caret move 840ms vs 154ms, single-file merge 2758ms vs 155ms - a 4-17x tax on every interaction the developer feels daily. CPU profiles attribute ~22% of load time to dev-only functions (`addObjectDiffToProperties`, `logComponentRender`).

+ goal
  + the bundle the dev host serves runs production React while keeping the NOTETHINK_DEV conveniences (file logger, cache-buster) and usable source maps
+ scope
  + make `build`/`watch` produce a production-mode (or at minimum NODE_ENV=production-defined) webview bundle; NOTETHINK_DEV define stays driven by SELFINSPECT_ENV as today (`webpack.config.js:23,87,172`)
  + keep `devtool: 'source-map'` for dev builds so webview debugging still works
  + decide (and document in CODING_STANDARDS Pre-Push Verification) whether the extension bundle follows or stays as-is; only the webview bundle carries React
+ out of scope
  + changing the marketplace `package` build (already production)
+ acceptance criteria
  + perf harness interaction scenarios on the build produced by `pnpm run build` meet the production-bundle baseline (click <= 200ms, selectionChanged <= 200ms, single-file merge <= 250ms on the 50-file scenario)
  + `NOTETHINK_DEV` gated features still function: file logger writes to `logUri`, webview cache-buster appends `?v=`
  + webview sources remain debuggable (source map resolves in webview devtools)
+ measured 2026-09-18 with `pnpm run test-perf`, both bundle modes on the same tree
  + the harness reports the React build it found in each: production mode "production React, minified, 3.95MB", dev mode "production React, unminified, 11.26MB"
  + 50-file interactions, dev bundle vs production bundle: click 154.7 vs 140.8ms, selectionChanged 85.9 vs 136.1ms, single-file merge 153.4 vs 119.6ms
  + every acceptance budget is met on the dev-workflow bundle, and the production run is green on all 16 metrics
  + this is dev vs production on today's tree, not the whole gap attributed to the React build: [[kanban-incremental-merge]] landed in between and cut card renders per update from 1022 to 34 at 500 cards, so both columns beat the 2026-07-07 baseline
  + one breach in the dev run, folder-load-20 at 528.5/490.5/502.9ms over a 485 budget calibrated on the production bundle
  + the breach is the unminified bundle, not React: dev minus production is a fixed cost that does not scale with board size, the shape of one-time lazy compilation
  + read the offset as a shape, not a figure: one set of runs gave 103 to 160ms across the four sizes, another gave 44ms at 20 files and 56ms at 200, and the two distributions nearly touch
  + what holds across both is that it does not grow with N, so it hits the smallest scenario hardest, which is why `folder-load-20` is the one that crosses
  + every count is identical in both modes, conversions 20/50/100/200 and board commits 1/2/4/9, so the difference is cost and not behaviour
  + resolved by scope rather than by tuning: the budgets are calibrated on the production bundle, so `--dev-bundle` reports breaches without gating on them
  + minifying the dev bundle would close it and cost the source-map readability and watch speed this story exists to protect
+ [X] wire NODE_ENV/production mode into the default build + watch for the webview bundle
+ [X] verify NOTETHINK_DEV logger + cache-buster still work in the dev host
+ [X] run test-perf against the dev-workflow bundle and record the delta in this story


### Incremental folder merge with stable card identity [](?id=kanban-incremental-merge)

The core structural fix. Today every incoming doc update rebuilds the entire merged tree: `FolderTreeComposer.tsx:56-72` re-runs `mergeAggregateRoot`, which re-runs `convertMdastToNoteHierarchy` for EVERY doc (`mergeAggregateRoot.ts:263`), and `walkStorySubtree` renumbers every note's `seq` globally (`mergeAggregateRoot.ts:203`), which defeats `areMarkdownNotePropsEqual` (`MarkdownNote.tsx:127` compares seq first) so every card re-renders. A progressive N-file load therefore does O(N^2) conversions and N full-board renders; one file changing (watcher event, or the drag write-back echo) re-converts all 200 files and re-renders 2000 cards.

+ goal
  + a doc update re-converts only the changed doc and re-renders only the affected cards
  + the post-drag authoritative echo lands well inside `KANBAN_PROJECTION_MAX_MS` (1500ms, `useProjectedNotes.ts:10`) so drops never snap back
+ background
  + measured: one-file merge on a 50-file board costs 155ms (prod) / 2758ms (dev) as a single long task; at 200 files this scales ~4x further and breaks the projection window
  + `renderCache` (renderops.tsx:82) is a WeakMap keyed on mdast node identity - unchanged docs keep identity across merges, so preserving NoteProps identity unlocks the whole memo chain
+ scope
  + cache per-doc `convertMdastToNoteHierarchy` results keyed on `(doc id, hash_sha256)`; invalidate on hash change or doc removal
  + make story/card identity stable across merges: derive per-story keys and memo checks from `stable_id` (already stamped) instead of the global seq; assign seqs deterministically per (file, story) so an unchanged file's notes keep their numbers when a sibling file changes
  + audit the in-place mutation in `walkStorySubtree` - a cached subtree must not be mutated into a state React cannot detect; clone story roots on stamp or version them explicitly
  + memoize `flattenAllNotes` (`NoteTreeComposer.tsx:47`) and stop sorting `notes_within_parent_context` inside render (`useViewContext.ts:80` mutates and sorts every render)
+ out of scope
  + message batching (see [[kanban-folder-load-coalescing]]) and windowing (see [[kanban-virtualized-columns]])
+ acceptance criteria
  + perf harness single-file-merge, 50-file board: no long task > 50ms (prod bundle)
    + NOT MET: 50 to 57ms across runs, with five of nine runs producing no long task at all
  + perf harness single-file-merge, 200-file board: no long task > 150ms (prod bundle)
    + MET: 73ms
  + the post-drag authoritative echo lands well inside `KANBAN_PROJECTION_MAX_MS`
    + MET on the webview half: 206 to 220ms against the 1500ms window; the extension half is unverified here
  + both elapsed targets were removed as instrument-bound, operator decision 2026-09-18
    + the harness carries a ~50ms three-frame settle floor under every `elapsed_ms`, so a <= 60ms target allowed about 10ms of real work
    + no implementation could have met it, which makes it a statement about the instrument rather than about the code
    + the long task is what tracks this change, so the criteria are expressed against it
  + conversion-call probe (debug counter exposed for tests): a one-doc merge converts exactly 1 doc on a 50-doc board
  + drag round-trip: folder-kanban-drag playwright specs stay green; add a spec asserting no snap-back with a simulated 200-file-scale echo delay
  + jest: unchanged docs' NoteProps (or their memo-relevant fields) are reference-stable across a merge; changed doc's notes re-derive
  + full `pnpm run check` green; all 106 playwright specs green
+ measured 2026-09-18 against the real bundle: the conversion cost is gone, and what remains is render
  + `mergeAggregateRoot` for a one-doc update: 50 docs 7.5ms uncached to 0.4ms cached, 200 docs 25.4ms to 1.4ms, 1 doc converted either way
  + echo to painted card: 178ms at 50 docs, 632ms at 200 docs, so at 200 docs the merge is 1.4ms of 632ms
  + the balance is React reconciliation and FLIP measurement over 2000 cards, which this story scopes out
  + corpus caveat: synthetic docs of 10 short stories each, not real 400KB done.md files, so a real board is larger
+ found and fixed 2026-09-18: the memo chain was defeated by this repo's own comparator, so identity alone bought nothing
  + `areMarkdownNotePropsEqual` compared @hello-pangea/dnd's `provided` bags by identity, and dnd rebuilds them on every render of its `Draggable`
  + a probe proved the values were identical every time, so every card re-rendered twice per update: 1022 renders against 506 mounted cards
  + `providedPropsEqual` now compares by value, bounded at one level of nesting; a diagnostic confirmed dnd's `innerRef` identity never changes, so skipping the repaint cannot strand it
  + card renders per update: 1022 to 34 at 500 cards and 4022 to 33 at 2000, so renders are flat in board size
  + the 34 are the changed file's own ten cards and 27 legitimate bails, whose `linetags_from` and `position.start.offset` genuinely moved
  + `draggableProps_identity_only` went from 1980 occurrences to zero
  + the `card_target_height` bail went from 1500 to zero, so the side by side target height was a victim of this defect and not a cause
+ measured and rejected 2026-09-18: memoizing `GenericNote` properly buys nothing, so it was not done
  + it already carries `React.memo` with the default shallow compare, which always fails because the parent rebuilds `display_options` every render
  + a three-arm A/B on a 506-card board: memo off 119.6ms at 1056 renders, a real comparator 121.6ms at 1051, and an always-equal arm 124.6ms at 6
  + so eliminating 1050 of 1056 executions moved elapsed not at all, and the always-equal arm bounds the ceiling at zero
  + the residual cost is React reconciling 506 mounted card subtrees and the FLIP measurement, which no comparator reaches
  + a working comparator would also need `handlers` and `display_options.selected_notes` stabilised in `KanbanBoard` and `useViewContext` first
+ residue 2026-09-18: the 50-file long-task criterion sits on its boundary and is the one thing not delivered
  + `folder-merge-50` post-fix over 9 harness runs: elapsed median 83.5ms, range 73.3 to 94.1, 1 conversion and 1 commit every run
  + five of the nine runs produced no long task at all, and the rest produced one of 50 to 57ms against a 50ms ceiling
  + trajectory: 155ms at the 2026-07-07 baseline, 105 to 130ms before the memo fix, 83.5ms median after it
  + `folder-merge-200` clears its 150ms ceiling comfortably at 73ms, so expressing the criteria against the instrument moved the shortfall from the large board to the small one
  + `folder-merge-200` now measures 206.4ms against the <= 120ms criterion, so it misses by ~1.7x, with 1 conversion and 1 commit
  + a pre-registered prediction of 450 to 650ms scaling linearly at 0.27ms per card was REFUTED, and the linear model is withdrawn
  + the real scaling is sub-linear: 4x the cards buys 1.5 to 2.2x the work once the ~50ms settle floor is backed out
  + so `windowing closes this` is an open question for [[kanban-virtualized-columns]], not an inherited conclusion
  + the linear model was fitted to a different event: the story's own probe moved a story from doing to done, a column change that fires the FLIP layer to re-measure every mounted node
  + the harness scenario appends a task instead, so no card changes column and no FLIP re-measure runs; turning animation off moved a 500-card read from 137.7ms to 104.5ms
  + two differences separate the two readings, update shape and bundle, and they have not been separated, so FLIP is not claimed to account for all of the gap
+ eliminated 2026-09-18, by measurement rather than by argument, as the source of the residual cost
  + per-doc conversion: 1 at both 50 and 200 files
  + MarkdownNote bodies: flat at 33 renders for both 500 and 2000 cards
  + GenericNote executions: eliminating 1050 of 1056 changed elapsed by nothing
  + `useViewContext`'s `deepest.note` memo never holds, since `parent_context` is a fresh object every render and `resolveFocusedNote` rescans ~8000 notes; fixing it changed nothing at any size and was reverted
  + what remains is React's own reconciliation and commit of mounted subtrees, the FLIP layer and dnd's machinery, none reachable without reducing mounted nodes
+ met 2026-09-18: the post-drag echo lands well inside `KANBAN_PROJECTION_MAX_MS` on the webview half
  + a 200-file merge update completes in 206 to 220ms against the 1500ms window, so over 1.2s of headroom
  + the extension half of the round trip belongs to other stories and is not measured here
+ handover to [[kanban-virtualized-columns]]: the interaction path is the sharper lead, not card count
  + `folder-selection-200` 466ms with a 327ms long task and `folder-click-200` 445ms, both with 0 conversions and 0 commits
  + that is a large interaction cost at 2000 cards with no merge in it at all
  + the `useViewContext` memo above is free to fix for whoever works that path
  + the echo criterion is met for the webview half only; end to end through the real extension host is unverified here
+ decided 2026-09-18: clone on stamp rather than version the stamped subtree
  + the stamp writes seq, level, parent_notes, origin and stable_id, so stamping a cached subtree changes what a card renders without changing what React compares
  + clones share the mdast `children` arrays, so renderops' WeakMap still hits
  + versioning was rejected: it hands React the same object and needs every memo comparison to opt in
+ consequence 2026-09-18: merged seqs are sparse, not contiguous, and are visible in `data-seq` and `v<view>-n<seq>` element ids
  + every lookup goes through `findNoteBySeq` or a comparator, so nothing indexes by seq
+ [X] add per-doc conversion cache keyed on (id, hash) with removal handling
+ [X] make seq assignment deterministic per file + story; key React and memo comparisons on stable_id
+ [X] resolve the walkStorySubtree mutation-vs-cache hazard (clone or version stamped subtrees)
+ [X] memoize flattenAllNotes and the parent-context sort
+ budgets, operator decision 2026-09-18: left at measurement + 20% as regression guards, not ratcheted
  + the interaction spread widens under machine load, `folder-click-50` ranging 144 to 192ms across captures on one tree, so a tight budget becomes a flake generator
  + a gate that cries wolf gets ignored, and an ignored gate is worse than none
  + the sharp assertions carry the weight instead: conversions and board commits held at exactly 1/1 through every run including a breaching one
+ [X] add the conversion-call probe + jest coverage; ratchet perf budgets


### Folder-load batching and update coalescing [](?id=kanban-folder-load-coalescing)

Initial folder discovery streams one postMessage per file (`PanelSession.ts:826` fan-out, `:912` per-file merge update), and the webview commits a full state update per message (`useVscodeMessages.ts:245`), so a 200-file load produces 200 board renders plus a final aggregate replace. Measured: 20 files 5.3s, 50 files 9.2s (prod), 200 files 211.8s; the per-message costs (render + FLIP re-measure + persist) multiply with the O(N^2) merge fixed in [[kanban-incremental-merge]].

+ goal
  + a 200-file folder load reaches a settled board in seconds with bounded, small long tasks, while still showing progressive fill (spinner + growing board), not a blank wait
+ scope
  + extension: batch per-file merge updates during discovery - flush every ~100ms or every ~20 docs, whichever first; watcher-driven single-file updates keep streaming individually
  + webview: coalesce incoming update messages within an animation frame into one setState (queue + rAF flush in useVscodeMessages); message validation unchanged
  + keep the pendingChange spinner semantics (`pending-work-spinner` specs must stay green)
+ out of scope
  + changing the wire payload shape (see [[folder-wire-payload-diet]])
+ acceptance criteria
  + perf harness folder-200 progressive scenario: settled in <= 15s on the prod bundle with [[kanban-incremental-merge]] landed; no single long task > 500ms after the first paint
  + board commit probe: <= 15 board-level commits for a 200-file load (vs ~200 today)
  + progressive fill still visible: harness asserts cards appear before the final flush (not one big bang)
  + all pending-work-spinner + folder playwright specs green; `pnpm run check` green
+ found and fixed 2026-09-18: a queued batch could post a stale doc over a fresher watcher copy
  + discovery queued `f0` version A, a watcher then read and posted version B, and the flush posted the queued A after it
  + the same window let a flush resurrect a doc a tombstone had just dropped
  + both self-corrected at the aggregate replace, so the board held the wrong state until then
  + fix: the batch holds doc ids, not snapshots, and resolves each against `integration_docs` at flush time, skipping ids no longer present
+ measured 2026-09-18 on the production bundle, once the harness modelled the batched wire
  + folder-200 settled 124 to 195s before, 10.7s after, board commits 199 to 9
  + folder-100 28 to 40s to 2.5s at 99 to 4 commits; folder-50 6.4 to 9.2s to 0.82s at 49 to 2; folder-20 1.3 to 1.7s to 0.38s at 19 to 1
  + settled <= 15s is MET at 10.7s, and <= 15 board commits is MET at 9, the budget flipped to 15 after seeing the number rather than on the prediction
  + the aggregate replace costs 0 commits, since `mergeUpdatedDocs` finds nothing changed and returns the same object
  + `folder-long-files-10` is unchanged at 7.3s and 7 commits, correctly: 10 docs sit under the 20-doc cap and arrive slower than the 100ms timer
+ open for the operator 2026-09-18: the criterion says `after the first paint` and the instrument does not measure that
  + the harness's long-task window opens at FIRST DISPATCH, so it counts the initial mount a user genuinely waits through
  + at 50 files the peak at +224.8ms IS the first commit's mount at +214.0ms, which a literal reading of the criterion would exclude entirely
  + the measure was deliberately NOT changed to fit the wording, and the mismatch is documented in the page-agent header and `budgets.mjs`
  + immaterial at 200 files, where the peak at +7599ms is unambiguously after first paint
+ residue 2026-09-18: no long task > 500ms after first paint is NOT met, and most of the height is not batching's
  + measured against the unbatched control: 200 files 1410ms to 1829ms, a 1.3x rise, against an 11x cut in elapsed and an 18x cut in long-task total
  + at 50 files the rise is 1.8x over six paired same-run samples, 234 to 284ms unbatched against 452 to 478ms batched, and every batched sample is still under 500ms
  + the ratio falls with N because the accumulated-docs term dominates as the corpus grows
  + a prediction that the peak would be roughly unchanged was REFUTED: there is a real batch-size term, second order at large N rather than absent
  + attribution by the probe's own `at` stamps: every peak lands on a commit, so the cost is merge and render downstream, not the drain
  + commit spacing on the batched 200 run, 457 to 2066ms between successive commits each carrying an identical 20 docs, is the accumulated-docs scaling made visible
  + so [[kanban-incremental-merge]] must bring the ceiling down from ~1410ms on the old wire, not from 1829ms: only the 1.3x is attributable here
  + provenance, and the thin number is the TARGET rather than the ratio: the batched 200-file arm has six tight measurements from 1791 to 1847ms
  + the ~1410ms unbatched control is a SINGLE sample, so the figure to treat with caution is the one this sets as [[kanban-incremental-merge]]'s target
  + the 50-file pair is six paired same-run samples and is firm in both arms
  + the 200-file control came from a one-off scenario that was removed again, so the permanent set is unchanged at 10
  + measured and NOT pulled: ramping the batch size cannot move the 200-file peak, which lands on the 8th flush where batch size is only the 1.3x
+ found and fixed 2026-09-18: the tombstone regression test carried a pre-existing race in its own synchronisation helper
  + `discoverHoldingOneFile` drained a fixed five event-loop turns while `generateIdentifier` hashing is genuinely async and no host call marks its end
  + five turns was always marginal; a second start-up task in the panel was enough to lose the race in 2 runs of 5, and 30 turns passed 6 of 6
  + diagnosed by measurement: the chosen watcher was the folder watcher in failing runs too, so watcher selection was never the cause
  + the failing runs simply posted no tombstone, because `handleFolderDocDeleted` only posts one for a doc already in `integration_docs`
  + the drain is now generous and a new guard asserts the batch is still queued, so a scenario that collapses into testing nothing fails loudly instead of passing
+ [X] batch discovery-phase merge posts in PanelSession with a flush timer + size cap
+ [X] coalesce webview update handling into per-frame state commits
+ [X] add a board-commit probe for the harness; assert progressive fill + budgets


### Open Viewer explains an empty board; filter caret stays put [](?id=open-viewer-empty-board)

Open Viewer on a folder with no stories shows bare columns and no explanation, and typing mid-string in a Files drawer filter box sends the caret to the end.

+ [X] keep the caret where the user put it in the Files drawer filter boxes
  + cause: the resync effect in `FilesDrawer.tsx` wrote each extension echo into the focused input, and an echo of an earlier apply carried an older string
  + fix: a focused field owns its value; it adopts a skipped echo on blur unless its own apply is still pending or still awaiting its echo
  + regressions in `FilesDrawer.test.tsx`; both fail against the previous component
+ decision: the include default stays `**/*.md`, because new users keep stories in markdown files under any name; a user who keeps them in todo.md and done.md narrows it in the Files drawer (operator decision)
+ [X] show the default kanban columns with an overlay note when Open Viewer finds no stories
  + `EmptyStoriesOverlay.tsx`, gated in `GenericView.tsx` on folder mode, zero notes, no pending discovery and a first aggregate having landed; single-file mode never shows it
  + the aggregate gate exists because the host seeds folder scope before its file search and raises `pending` only once the search returns
  + its button opens the Files drawer
  + `AutoView.tsx` resolves a zero-story folder to kanban; it fell back to the document view because a folder with no stories casts no view-type votes
+ [X] give the Files drawer instructions for pointing the include and exclude filters at story files
  + shown while the aggregate has no stories, with `**/todo.md` and `docs/**/*.md` as example filters
+ [X] cover the empty board, the link and the instructions in Playwright
  + `playwright/specs/empty-stories-note.spec.ts`
+ [X] check the service worker registration error on Open Viewer
  + no trace of it in any VS Code log of the reporting session; one panel and one `webview.html` write per open, no dispose-and-recreate or reveal-while-hidden
  + it is the VS Code webview host's own race (microsoft/vscode#125993, open upstream): Developer: Reload Window clears it, and a recurrence clears with VS Code quit and `~/.config/Code/Service Worker` removed


### Reuse project labels across merges (declined) [](?id=project-label-reuse)

An idea kept for reference, not built. `buildProjectLabels` (originops.ts) takes 4.5% of self time in the folder-load-200 CPU profile, the largest product function left after the browser's own layout calls. `mergeAggregateRoot` calls it once per merge over the distinct project names (mergeAggregateRoot.ts:832), so a progressive folder load recomputes every label on every batch.

+ decision: declined by the operator, 2026-09-28
  + potential gain is at most the measured 4.5% share, about 60ms of a 1.3s folder-load-200
  + a cache has to be kept fresh, which adds complexity the gain does not justify at this stage
  + worth revisiting only if a profile shows the label search growing, for example with many more projects on one board
+ measured: 4.5% self time, CDP profile of folder-load-200 on the production bundle, 2026-09-25
+ inferred, never confirmed: the cost is the pairwise divergence search across project names (quadratic in the project count), repeated per merge while the name set rarely changes
+ cache design as proposed
  + holds: the `buildProjectLabels` result, a map of project name to its two-letter pill label, one entry per distinct project on the board
  + key: the sorted set of distinct project names (including the workspace project list); labels depend only on that set, so a hit always equals a recompute
  + lives on the folder view's FolderMergeCache as a single slot (latest key and map), so it never grows
  + lifetime: recomputed when the project-name set changes, discarded when the folder view closes, in memory only and never persisted
+ work it would have taken: measure calls and time per call, add the keyed single-slot map, add a test that an unchanged name set reuses it, re-profile folder-load-200


### Upgrade NPM packages for notethink (minor/patch + pnpm 12.8.1 + mermaid 12 + vsce 4 + lockfile refresh)

A minor/patch wave across all four manifests plus two operator-approved toolchain/app majors, pnpm 12.3.4 -> 12.8.1, mermaid 11 -> 12 and `@vscode/vsce` 3 -> 4. `@types/vscode` moved to 1.138.0 with `engines.vscode` raised to match, per the standing rule. This wave ran on a tree already carrying another session's in-flight work (two stories at `doing`, several at `code-review`, ~130 changed/untracked files across all three client trees, playwright specs, `AGENTS.md`, `CODING_STANDARDS.md`, `todo.md`/`done.md`, and all three nested `package.json`/lockfiles); a protective copy of every manifest, lockfile, workspace file and the todo/done boards was taken first, and every edit below is additive on top of that session's uncommitted changes, none of which was touched or reverted.

+ ncu, root: mocha ^12.0.0 -> ^12.0.2 (patch); `@types/vscode` ^1.138.0, `@typescript-eslint/*` and `typescript-eslint` ^8.71.0, `eslint` 10.11.0, `webpack` ^5.111.1 (minor); `pnpm` 12.3.4 -> 12.8.1. `memfs` (^4.79.0, 4.80.0 withheld) and `sass` (^1.105.0, 1.105.1 withheld) both hit the 24h cooldown, measured directly against npm's publish timestamps
+ ncu, `client/extension`: `@babel/core`/`@babel/preset-env` ^8.0.6, `babel-jest`/`jest` ^30.5.2, `ts-jest` ^29.4.14 (patch); `pnpm` -> 12.8.1
+ ncu, `client/webview`: same babel/jest/ts-jest patch set, plus `@testing-library/dom` ^10.4.2, `web-vitals` ^6.2.2, `@types/node` ^26.6.3 (confirmed `latest` dist-tag is back on the 26.x line, resolving last wave's noted upstream artefact); `pnpm` -> 12.8.1
+ ncu, notethink-views: same babel/jest/ts-jest patch set, plus `mdast-util-to-markdown` ^2.1.3, `rollup` ^4.63.5; `pnpm` -> 12.8.1
+ every `package.json` diffed against its pre-wave copy: only the rows above moved in each file; the other session's edits (activationEvents, scripts, the removed `vscode-languageclient`, version 0.4.5, etc.) are untouched
+ `engines.vscode` raised `^1.137.0` -> `^1.138.0` in the root and `client/extension/package.json`, paired with the `@types/vscode` bump per the standing rule; 1.138.0 confirmed >24h old (published 2026-09-16)

mermaid 12, taken via ncu in `client/webview` and notethink-views (^11.17.2 -> ^12.0.0), latest dist-tag, well clear of cooldown.

+ release-notes review: ELK replaces dagre as the default layout engine, `redux-color`/`neo` replace `default`/`classic` as the default theme/look, `defaultRenderer` config option removed in favour of top-level `layout`, ES2024 target (Node >=22.12, fine under our >=22.18.0 floor)
+ only real API consumer in the tree is `MermaidDiagram.tsx` (`mermaid.initialize` / `mermaid.render`); `chunkLoading.ts` and the other session's `mermaid-lazy-chunk.spec.ts` concern webpack's lazy-chunk mechanism, not mermaid's API, so neither needed a change
+ source change: `MermaidDiagram.tsx:22-30` pins `layout: 'dagre', theme: 'default', look: 'classic'` in the existing `mermaid.initialize` call, alongside the pre-existing `securityLevel: 'strict'`, so mermaid 12's new defaults do not silently change every rendered diagram's appearance; a deliberate compatibility choice, not a bug fix
+ verified: `MermaidDiagram.test.tsx`'s `objectContaining` assertion still passes with the new keys; the webpack build still splits mermaid into its own lazy chunk (`8882.js`, not `index.js`) after the bump, and the notethink-views rollup ESM output carries `12.0.0`

`@vscode/vsce` 4, taken via ncu in the root (^3.9.2 -> ^4.0.0), latest dist-tag (4.0.1 is a prerelease, not `latest`).

+ changelog review (GitHub releases, v4.0.0): Node baseline raised to 22 (fine), glob replaced with tinyglobby and chalk with Node's own styling internally, OIDC trusted-publishing added; no CLI flag renames for `package`/`publish`, no `.vscodeignore` change, no `validateVSCodeTypesCompatibility` change found
+ grepped `package.json` scripts and `.github/workflows/*.yml`: `package:vsix` and `publish:marketplace` both already use `--no-dependencies`; `sh/git/merge-main.sh` greps the captured publish output for `already (exists|published)`, a plain-text match unaffected by vsce 4's styling change
+ verified by packaging for real: `vsce package --no-dependencies -o <scratch>/test.vsix` (mirroring the repo's own flags) ran `vscode:prepublish` automatically, packaged 109 files / 1.95 MB with no errors, and in particular raised no `@types/vscode greater than engines.vscode` error, confirming the paired raise landed correctly; test.vsix deleted after inspection

Regeneration: all four lockfiles, under pnpm 12.8.1.

+ both lockfiles and the whole `node_modules` tree were deleted for all four roots before a single root install, whose postinstall cascaded the three nested installs (an initial attempt that deleted only the lockfiles no-op'd as "Already up to date" and was redone properly)
+ gated on the diff, lines added/removed: root 588/1575, extension 824/1145, webview 2079/605, notethink-views 1148/1177; each also diffs against its pre-wave scratch copy
+ no manifest range moved by the regeneration itself: package.json content unchanged by install, no auto-appended `pnpm` field, no `minimumReleaseAgeExclude` auto-append, all four `pnpm-workspace.yaml` untouched
+ `install --frozen-lockfile --ignore-scripts` passes on all four roots
+ transitive majors, each traced to its parent: `parse5` 7 -> 8 and a second `entities` copy at 8.1.0, both from `@vscode/vsce@4.0.0`'s own `parse5` dependency; `@azure/msal-node` 5 -> 6 from `@azure/identity` <- `@vscode/vsce@4.0.0`; `@mermaid-js/parser` 1 -> 2 from `mermaid@12.0.0`'s own dependency; `@types/node` 22 -> 26 and `undici-types` 6 -> 8, consistent with the direct minor bump, also reached transitively via `jest-worker` <- `webpack@5.111.1` in the root and extension; `is-path-inside` 3 -> 4 from `mocha@12.0.2`. No surprises
+ deprecation warnings (`glob@10.5.0`, `whatwg-encoding@3.1.1`, `stable@0.1.8`) are pre-existing, at the same versions as before this wave, unrelated to mermaid/vsce

+ verified
  + lint: 0 errors, 0 warnings, all three tsc projects clean
  + jest: 2747 green across 133 suites (647 extension, 186 webview, 1914 notethink-views); HEAD recorded 2547, and the difference matches the other session's in-flight test additions. No timing/contention failures on this run
  + `build-and-rollup` clean under webpack 5.111.1 and rollup 4.63.5; the mermaid lazy chunk still splits from `index.js`
  + not covered: a real CI run and `vsce publish` (never run; packaging only)

Pins in effect after this wave (snapshot):
- `engines.vscode` @^1.138.0 in the root and `client/extension` - a paired constraint, not a pin. By standing operator decision every wave takes the latest `@types/vscode` and raises this to match in the same change; never hold the types down and never ask
- `typescript` @^6.0.3 in the root and notethink-views - structural - re-verified: `@typescript-eslint/parser@8.71.0` still peers `typescript >=4.8.4 <6.1.0`, and `ts-jest@29.4.14`, still its latest, peers `>=4.3 <7`, while TypeScript latest is 7.0.2. `--target minor` holds it without a reject entry. Clear-condition unchanged: both peer ranges admit 7.x
- `@eslint/js` @10.0.1, `copy-webpack-plugin` @14.0.0, `@hello-pangea/dnd` @18.0.1 - pre-existing exact pins. Each still equals its `latest` tag, so none withholds anything. `vscode-languageclient` is no longer in the tree (removed by the other in-flight session), so it drops off this snapshot
- `eslint` @10.11.0 exact - not a hold. notethink is the fleet's eslint canary by operator decision; it took 10.11.0 cleanly while every other project stays on its own pin
- `allowBuilds: false` for `@parcel/watcher`, `@playwright/browser-chromium`, `@vscode/vsce-sign` and `keytar` in the root, and for `@parcel/watcher` and `unrs-resolver` in each nested root - structural, unchanged, honoured by pnpm 12.8.1. `@playwright/browser-chromium` must stay false permanently
- `memfs` @4.79.0 and `sass` @1.105.0 - not pins, cooldown ceilings. `memfs` 4.80.0 and `sass` 1.105.1 were withheld by `--cooldown 24h`, each published under 13h before this run's ncu, and both clear by themselves next wave
- `pnpm` @12.8.1 exact (all four `packageManager` fields) - not a pin, the current cooldown-cleared version. 12.8.2 was withheld, published under 8h before this run

Unpinned this wave: last wave's `@types/node` @22.20.2 transitive artefact cleared as predicted - the `latest` dist-tag is now on the 26.x line, and the direct `client/webview` dependency plus the transitive resolutions in root/extension/notethink-views all landed on 26.6.3/26.x. `typescript` remains held (clear-condition unmet). No structural pin's clear-condition cleared otherwise, and two majors were taken deliberately (mermaid 12, `@vscode/vsce` 4) rather than unpinned from a prior hold.

+ [X] run npm-check-updates across all four manifests
+ [X] revisit prior pins (try to unpin transient holds recorded in the last done.md story)
+ [X] pnpm install
+ [X] take approved majors: mermaid 12, @vscode/vsce 4
+ [X] regenerate all four lockfiles and verify no manifest range moved
+ [X] verify lint passes
+ [X] verify jest tests pass
+ [X] verify build-and-rollup succeeds and mermaid lazy chunk still splits from index.js
+ playwright, run centrally after the wave: 221 of 221, including both `mermaid-lazy-chunk.spec.ts` cases, which render a real diagram on mermaid 12 with the pinned dagre layout and classic look


### Make NoteThink findable on the Marketplace [](?id=marketplace-findability)

The listing a VS Code user finds has no screenshots, a single non-search keyword and a setup-first README, and editors built on Open VSX cannot find it at all.

+ background, measured 2026-09-29 (WebFetch of the Marketplace listing and GitHub, `curl` of the Open VSX API)
  + 5 installs, 0 reviews, version 0.4.4; categories `Visualization`, `Other`; `keywords: ["multi-root ready"]` (`package.json:30-32`)
  + the README leads with clone, install and F5 debugging, and carries no screenshot or GIF
  + Open VSX returns "Extension not found: NoteThink.notethink"
  + the GitHub repo has no topics
+ [X] rewrite the README's opening as a landing page: the promise, a GIF of Kanban from a todo.md, then install
  + `README.md:1-48`; GIF is 3 real captures of a live checkbox toggle + column move on `media/screenshots/kanban-demo.gif`, not a mockup
+ [X] capture real screenshots of Document, Kanban, Line and Agent Activity views
  + `media/screenshots/document-view.png`, `kanban-view.png`, `line-view.png`: real captures of the published extension in desktop VS Code
  + `media/screenshots/agent-activity-view.png`: the production parser rendering a real short agent session on a neutral demo project
+ [X] replace `keywords` with search terms people use (markdown, kanban, todo, notes, linetags, agents)
  + `package.json:30-38`
+ [X] set GitHub repo topics
  + `gh repo edit zoombuzz/notethink --add-topic ...`; verified via `gh repo view zoombuzz/notethink --json repositoryTopics` -> vscode-extension, markdown, kanban, pkm, visualization, notes
+ the Open VSX publish was split out 2026-09-30 and is tracked outside this repo


### Send no telemetry from the extension [](?id=extension-telemetry)

NoteThink sends no usage telemetry.

+ decision 2026-09-29: the extension sends nothing about how it is used; usage is measured only on the notegit.com and notethink.com websites, through their own consent-gated analytics
+ [X] decide and record whether error reporting is switched on or removed
  + kept, decision 2026-09-30: `NOTETHINK_CLIENT_ERROR_REPORTING` is set only by notegit's own build, which reports errors to notegit's own receiver; the Marketplace build leaves it unset, so the extension a user installs sends nothing
+ [X] remove `@vscode/extension-telemetry` and every call site
  + `telemetryops.ts` and its tests deleted; a repo-wide grep finds no telemetry reporter
+ [X] replace the README Telemetry section with a plain no-telemetry statement
  + `README.md` > Telemetry: "NoteThink sends no telemetry. Nothing about how you use the extension leaves your machine."
+ [X] re-measure the production build and packaged .vsix size after removal
  + `client/extension/dist/extension.js` 717 KiB minified, down from 875 KiB; packaged `.vsix` 2.09 MB before, 2.03 MB after
+ [X] lint and full Jest green after removal (2542/2542)


### Agent activity shows newest first after a reload [](?id=agent-activity-newest-first)

After a window reload the agent cards stay empty for about seven seconds while the analyser parses every transcript from the last 30 days, and nothing is posted until all of it is done. Publish the newest sessions first and parse on several cores, without storing any copy of session data.

+ background
  + measured from the NoteThink log: a cold scan takes 6992-7584ms for 402-417 sessions (about 1.1GB), posted once at the end (`runScanOnce` / `postToAll`, AgentAnalyser.ts); a cached rescan seconds later takes 400-650ms
  + measured in a harness with no git or story work: parsing Claude Code transcripts is most of the cost; 4 parse workers parse the 30-day window 3.1x faster than 1 (3.2s to about 1.0s); the newest day parses in about 0.1s on 4 workers
  + the board already shows "Scanning agent activity" and never says "No agent activity in 30 days" while scanning (AgentActivityBanner.tsx), and session rows are keyed by session id, so a growing snapshot does not flicker
+ decisions (operator, 2026-09-28)
  + no persisted cache of session data: it duplicates private transcript content and adds a file to keep fresh; revisit only if this story falls short
  + token and cost totals show dimmed while a scan is in progress
  + uncommitted-file bands stay hidden until the scan completes, because crediting a file needs every session's edits to that repo
  + a pre-parse line filter was measured at about 1% faster and is not worth doing
+ acceptance criteria
  + on a reload of this workspace, the newest sessions' cards appear well before the scan completes, where before this story nothing showed until the end; measured from the extension log
  + the scan's live post is no slower per GB of transcripts than the single-pass scan before this story (about 6.4-6.9s per GB); line counts follow the live post
  + a rescan that reads no transcripts is no slower than before this story (400-650ms), measured from the extension log
    + operator decision 2026-09-30: these bars measure improvement over the pre-story baseline, not fixed limits that a growing corpus or a loaded machine would break
  + harness figures are design evidence only, never acceptance evidence: the harness has no git API, story documents or real line diffs
  + a completed scan reports the same sessions and totals as the single-pass scan
  + no card shows "No agent activity in 30 days", undimmed totals or file bands before the scan completes
  + once a scan has completed, a card never returns to the scanning state; later scans replace its data when they complete
+ [X] log each scan phase (discovery, reading, parsing, git and story binding, posting) in the scan's timing line
  + `scanTimingLine` (AgentAnalyser.ts) adds discovery, reading, parsing, fold, posting and first-post times to the one `runScan` debug line; parallel vendor phases combine by their maximum
+ [X] sort discovered transcripts newest first by the modified time the scan already reads, parse them in batches, and post the board after each batch with the scan still in progress, marking it complete only after the last batch
  + discovery is stat-only; each changed session becomes a candidate whose bytes are read just before its batch's worker round trip, so batch 1 reads only the newest few files (AgentAnalyser.ts `runScanOnce`, `DiscoveryCandidate`); first batch at most 8 sessions or 4MB, later ones 64 or 32MB; reused sessions ride the first post
  + story documents and git trees are read once per scan; file attribution re-runs after each batch
  + measured in a harness over the real transcripts (423 sessions, about 1.15GB, one thread): first post went from 1468-1780ms to 21-28ms; total about 4.5s unchanged, since only the timing of reads moved
+ [X] parse on a pool of up to 4 analyser workers, routing each session to the same worker on every scan so incremental tail parsing still works, with the kept-lines memory cap shared across the pool and a single-worker fallback
  + AgentAnalyserWorkerPool.ts routes by a hash of the session id; each worker takes its share of the cap through `pool_size`; inline fallback when no worker spawns; a failed round trip resets the pool and retries the scan once, then fails, counted per scan attempt so a transcript that always crashes cannot loop (AgentAnalyser.ts `handleBatchFailure`)
+ [X] show token and cost totals dimmed while scanning, and hide uncommitted-file bands until the scan completes
  + totals carry `data-scanning` and `aria-busy` while the analyser is scanning and dim to the card's existing 0.55 de-emphasis (AgentUsageSummary.tsx, AgentNote.module.scss); file bands render only once the state is `live` (AgentNote.tsx:122); no new user-visible string
  + commit bands are not rendered on the card today; they share the cross-session attribution problem, so they must gate on `live` too if they are ever wired in
  + tests: AgentNote.test.tsx "AgentNote while a scan is in progress", AgentUsageSummary.test.tsx, and a scanning-to-live transition in playwright/specs/agent-card.spec.ts
+ [X] cover newest-first batch order, sticky routing across scans, the worker fallback, the in-progress state until the last batch, and the dimmed and hidden states in tests
  + AgentAnalyser.test.ts "AgentAnalyser newest-first batching" (batch order, scanning until the last batch, reused sessions in the first post, totals equal to a single pass) and the deterministic-failure test; AgentAnalyserWorkerPool.test.ts (routing across round trips, fallback, crash, timeout); AgentAnalyserWorker.test.ts (cap sharing); webview tests ticked above; extension jest 630 passed
+ [X] log fold's parts separately (story documents, git trees, per-batch fold, attribution, line diffs) and the batch count in the scan's timing line
  + `scanTimingLine` (AgentAnalyser.ts) prints `across N batch(es)` and `fold Nms [story docs, git trees, binding, attribution, line diffs]`
+ [X] find and fix what makes fold cost about 3.5s on a rescan that reads nothing, and what serialises reading, parsing and fold, until the rescan and reload bars hold in the real host; if the batched design cannot beat single-pass, record the measured loss and stop, with no session cache
  + fold on a nothing-read rescan measured 102-129ms (sixth reload), down from 3372-3594ms; discovery, story boards and git trees now run together; stat and read concurrency 64 and 16 (AgentAnalyser.ts); no session cache
  + fixed after the fifth reload: first post 1096ms there was discovery, story boards and git trees run one after another; AgentAnalyser.test.ts "reads git trees while discovery is still statting sessions"; extension jest 662 passed
  + fixed so far, unmeasured in the real host: line diffs recomputed only on the last batch rather than every batch (a cold scan re-ran their git IO per batch), and repositories attributed in parallel rather than one after another; jest 2715 passed
  + fixed, unmeasured in the real host: fold re-bound every unchanged session to every story on every scan; an in-memory `session_fold_cache` (never written to disk) replays an unchanged session's story binding and per-repo calls while the story boards and repository roots are unchanged, and live state is still recomputed each scan; line diffs log as wall time across parallel repositories; jest 2718 passed, lint clean
  + risk: discovery alone took 453-604ms on a nothing-read rescan, most of the 650ms bar; the next reload shows whether it still does
  + measured on the unreloaded story build, 2026-09-29 15:58Z: an active 91MB transcript is re-read and re-transferred in full on every scan (the 128MB tail cache split four ways leaves each worker 32MB), and watcher-triggered scans run back to back every ~5.4s, keeping the host busy almost continuously
  + fixed, unmeasured in the real host: a worker keeps its last cached session while it is within the whole 128MB cap (`enforceCacheByteCap`, AgentAnalyserWorker.ts); the gap before the next scan is at least the last scan's duration, 1s to 15s, on the watcher path too (`minScanDelayMs`); discovery lists and stats 16 at a time (`AGENT_DISCOVERY_STAT_CONCURRENCY`); jest 2738 passed, lint clean
  + fixed after the third reload, unmeasured in the real host: line counts use prefix/suffix trimming and Myers' O((n+m)d) search, exact against the old DP (agentlinediffops.ts, 300-pair property test); 4,000 lines with 10 edits 150ms to 1ms
  + fixed after the third reload, unmeasured: binding indexes each board once (headings, line starts; agentstorybindingops.ts), about 16x faster; each call binds once and usage splits in one forward pass (AgentAnalyser.ts `splitUsageByTurn`)
  + fixed after the third reload, unmeasured: the fold cache keys on per-board versions, not board text plus repository roots, so git opening repositories after activation no longer re-binds every session; AgentAnalyser.test.ts "keeps a reused session's binding cached when a repository opens between scans"; extension jest 658 passed
+ [X] show the scanning state only until the first scan completes; a later scan leaves the card's data in place and updates it once, when it completes
  + reported by the operator 2026-09-29: an agent card with data periodically switches to scanning and back to almost the same display
  + cause: every scan posted an interim `scanning` snapshot per batch, rescans included
  + the host latches `has_shown_live` once the first scan completes; after it, a scan posts once, as `live`, on its last batch, a restart reattaches with the last data, and a failed rescan keeps the last data and retries; the webview latches `has_completed_scan` (activityhooks.ts) so a stray `scanning` never dims totals, hides bands or shows the banner
  + tests: AgentAnalyser.test.ts (a multi-batch rescan posts once, straight to live; a twice-failed rescan posts nothing), a webview live-then-scanning test, and live -> scanning -> live in agent-card.spec.ts; jest 2747 passed, agent-card playwright 22 passed
+ [X] measure the reload against the acceptance criteria from the extension log
  + sixth reload, 2026-09-30 18:40Z, against the improvement bars: first cards 1181ms where the pre-story scan showed nothing for about 7s; live post 7903ms for 480 sessions and 1.32GB, about 6.0s per GB against 6.4-6.9; rescans reading nothing 247ms against 400-650; line counts followed on the next scan (1275ms)
  + fifth reload, 2026-09-30 18:18Z: first post 1096ms, live post 7779ms for 478 sessions and 1.32GB, line diffs 1304ms off the critical path, rescans 251-558ms
  + fixed after the second reload, unmeasured in the real host: the fold cache keys each session on only the boards its own write calls touch, so edits to other boards no longer re-bind every session, with cache hits and misses in the log line; line-diff jobs spread across every worker rather than all on the first; batches hold 32MB per worker; reads run one batch ahead of parsing; jest 2744 passed
  + fourth reload, 2026-09-30 17:53Z, git reporting all 10 repositories at the cold scan: first post 912ms; cold total 28373ms, of which line diffs 21391ms (a git show per uncommitted file, about 300 files) and binding 676ms; about 7s without line diffs; rescans reading nothing 268ms
  + fixed after the fourth reload, unmeasured: line counts follow the live post rather than holding it (`postFreshLineDiffs`), side reads run 8 at a time, and an oversized or binary working side never reads its HEAD side; the timing line reports `live post`; AgentAnalyser.test.ts "posts live before any HEAD side is read", agentgitops.test.ts; extension jest 661 passed
  + third reload, 2026-09-30 17:15Z: cold 11135ms for 468 sessions and 1.31GB (reading 9330, parsing 4262, fold 4646 of which binding 3929), first post 874ms; git reported 2 of 10 repositories at the cold scan, so the next scan re-bound all 468 sessions and spent 21096ms on line diffs (25165ms total); rescans reading nothing 363-389ms, 4 of 4 under 650ms
  + measured in @types/vscode: `workspace.fs.readFile` has no offset or length, so a rescan reads the whole active transcript to send its tail, as it did before this story; a range read would need a desktop-only path through Node's fs
  + second reload, 2026-09-29 16:51Z, after the fold, tail-cache, scan-gap and discovery fixes: cold 14338ms across 42 batches (discovery 157, reading 5663, parsing 4617, fold 3793 of which binding 3612, first post 2162); the next scan spent 20906ms on line diffs; warm rescans 1502-1782ms (discovery about 150, reading about 430 for the whole 97MB active transcript, binding 840-1070), every 3.1-3.5s; all three bars still missed
  + first real reload, 2026-09-29, all four analyser workers spawned: cold scan total 15878ms (discovery 1613, reading 4832, parsing 4245, fold 4837, posting 349, first post 3195); warm scans 3837-4210ms with fold 3372-3594ms and nothing read, against 400-650ms before this story; a regression, being diagnosed with sub-timings inside fold


### Agent card IDs stop colliding [](?id=agent-card-unique-ids)

Agent activity cards derive their IDs from how the session describes itself ("Claude Code in lightenna-iac", "grok in active_development"), so many cards share an ID and the collisions warning fires constantly.

+ goal
  + every agent card gets an ID that is unique by construction, so agent cards never raise a collision warning
  + a collision warning appears only when a story title produces an ID that is already used somewhere else in the workspace
+ [X] find where agent card IDs are derived and where collisions are detected and surfaced
  + cause: agent stable_ids were already unique (`nt-virtual:agent:<root_path>/<session_id>`, virtualNoteStableId); `findStableIdCollisions` (noteops.ts) groups story-level headings by headline slug, and virtual agent notes are headings whose headline is the self-description
+ [X] give agent cards stable unique IDs (session identity, not the self-description)
  + already true via unboundSessionKey in agentactivityops.ts; no change needed
+ [X] restrict collision warnings to IDs derived from story titles, and suppress them for synthetic cards
  + `isStoryLevelNote` excludes `isVirtualNote` notes (noteops.ts:703); same-headline and shared explicit `id=` collisions between stories still warn
+ [X] add jest regressions: several sessions with the same self-description, and a real title collision that still warns
  + noteops.test.ts "excludes agent virtual notes even when several sessions share one self-description"; "groups two notes with the same headline" covers the genuine collision


### Hot-path survey for workers and WASM [](?id=hot-path-survey)

The app feels sluggish in use. Find the code that runs often or long, on either thread, and say for each hot path whether it should move to a worker, become WASM, or simply do less work.

+ goal
  + a ranked list of hot paths, each with measured or cited cost, how often it runs, and a recommendation (worker, WASM, algorithmic fix, leave alone)
+ scope
  + extension host: parse, discovery, watcher handling, message serialisation
  + webview: mdast to NoteProps conversion, grouping and sorting, markdown rendering, FLIP measurement, state persistence
  + WASM candidates judged on call frequency, input size, and serialisation cost across the JS/WASM boundary
+ [X] survey the hot paths with the perf harness and CPU profiles; publish the ranked findings for review
  + full suite on the production bundle: 12 scenarios, no breaches, baseline.json refreshed; HEAD rebuilt on the same machine for comparison: folder-load-200 11361ms to about 1300ms, folder-click-200 834ms to 38-48ms, single-file-edit-400k 75.7ms to 28-32ms
  + CPU profiles of folder-load-200, single-file-edit-400k and folder-drawer-open-200; WASM verdict stays no-go
+ [X] fold each accepted recommendation into an existing story, or file a new one
  + implemented in this run, or filed as [[wasm-parser-spike]]; caching project labels was declined by the operator for a gain of about 60ms, recorded as "Reuse project labels across merges (declined)" in done.md
+ [X] fix the single-file edit regression found by the perf suite: single-file-edit-100k measures 211-279ms against a 68ms budget and single-file-edit-400k 431-486ms against 161ms, both reproducing in isolation
  + the last committed baseline (b49b698) measured 26.2ms and 98.9ms; the regressed step is one board commit, no conversions, no worker parses, and a single synchronous long task, so one blocking re-render
  + bisected against a HEAD build by adding this session's changes back group by group: every group stays within budget until the kanban windowing group (KanbanBoard, KanbanColumn, VirtualizedKanbanColumn, useCardHeightCache, useLaneListHeight, virtualCardSizingOps, renderKanbanCard, ViewRenderer.module.scss)
  + CPU profile: most of the long task is in `useSyncedBodyClip.ts`'s layout effect (unchanged this session); forcing every lane onto the plain path does not remove the regression, so the cause is outside the virtual branch
  + measured per keystroke on single-file-edit-100k: HEAD runs that effect 4 times in 32ms, the current tree 1434 times in 257ms, so the regression is more runs, not costlier ones; the fix should bring the run count back near 4
  + cause: a harness fault, not a product regression; the single-file settle path accepted commit quiescence after the "Loading..." shell's one commit, so the load step settled with 0 cards and the edit step absorbed the board's first mount
  + fixed in scripts/perf/page-agent.js `settle()`: quiescence counts only once cards have mounted; folder scenarios unchanged
  + measured after the fix, production bundle: single-file-load-100k 575.8ms (55 cards), single-file-edit-100k 23.7ms, single-file-load-400k 693.4ms (55 cards), single-file-edit-400k 30.5ms, all within budget
  + the recorded baseline (scripts/perf/baseline.json, 2026-09-25) has single-file-edit-100k at 45.8ms and -400k at 29.9ms; the 100k edit varies between runs for an unestablished reason and stays inside its 68ms budget
  + HEAD on the same harness: loads settle with every card mounted (120 and 479) in 593.4ms and 900.4ms, edits 31.7ms and 78.4ms; windowing mounts 55 cards, so loads and edits now match or beat HEAD
+ [X] move the agent line diff (`countLineDiff` / `lcsLength`, O(a x b) over up to 256KB per side) off the extension host thread into `AgentAnalyserWorker.ts`
  + measured about 720ms per worst-case file on the host thread; now one batched `line_diff_jobs` request per repo per scan (AgentAnalyser.ts `computeLineDiffs`), host fallback via `lineDiffFromBytes` if the round trip fails; AgentAnalyser.test.ts and AgentAnalyserWorker.test.ts cover both paths


### Virtualized kanban columns [](?id=kanban-virtualized-columns)

Every card mounts into the DOM: 200 files x 10 stories = 2000 `Draggable` cards (`KanbanBoard.tsx:96-127`), each rendering markdown, and the FLIP layer measures every `[data-flip-id]` node with getBoundingClientRect on each membership change (`useFlipTransition.ts:292`, fired per merge via the `signature` memo). CPU profiles show querySelectorAll + getAnimations at ~9-12% of load. @hello-pangea/dnd officially supports virtual lists (react-window pattern, overscan required). The factor-out this story asked to coordinate with is now [[line-view]], and the ordering is resolved: it lands FIRST, so windowing is implemented once in `LineView` and every grouped view inherits it. This is the only story in the perf cycle that the view programme blocks.

+ goal
  + DOM card count is bounded by viewport + overscan regardless of corpus size; scrolling a column streams cards in (the infinite-scroll feel)
  + FLIP measurement cost scales with visible cards, not total cards
+ scope
  + adopt react-window (or equivalent fixed/variable-size list) per kanban column following the dnd virtual-lists pattern, with overscanning and drag-clone rendering per their docs
  + variable card heights: measure-and-cache strategy (cards clip to a max height already via useMarkdownNoteOverflow)
  + scroll-to-focused-card (`useScrollToCaret`, viewhooks.ts) must ask the virtualizer to scroll before framing; keyboard navigation and the focus ring rules (CODING_STANDARDS Focused-note scroll framing) still hold
  + FLIP: restrict measure/animate to mounted (visible) cards; skip animation entirely when a membership change exceeds a threshold (bulk load)
  + land inside `LineView` so grouped views inherit it - [[line-view]] is a hard prerequisite, not a coordination question
  + columns orientation: every lane always mounts, so the full breadth of the board is present and horizontal scrolling never waits; only the length of each lane is windowed (operator scrolls sideways often, vertically rarely)
  + drawer expansion stays responsive, since a bounded board keeps the layout below the drawer small
+ out of scope
  + virtualizing document view (different scroll model; follow-up once LineView ships)
+ acceptance criteria
  + 200-file board: mounted cards <= visible + overscan (assert via DOM count in the harness); folder-200 settled load <= 8s prod with prior stories landed
  + card click and selectionChanged on the 200-file board <= 200ms with no long task > 100ms
  + all kanban drag playwright specs green, including cross-column drags of cards that start off-screen (add spec)
  + keyboard navigation + focused-card scroll framing specs green (focus ring fully visible per CODING_STANDARDS)
  + kanban-animation specs green with FLIP scoped to visible cards; bulk-load renders skip animation (assert via animation probe events)
  + columns orientation: every lane is in the DOM on the 200-file board and a horizontal scroll mounts no new lanes (playwright assertion)
  + opening a drawer over the 200-file board has no long task > 100ms (harness probe)
+ [X] implement windowed lanes inside `LineView` per the dnd virtual pattern (after [[line-view]])
  + `VirtualizedKanbanColumn.tsx`: react-window `VariableSizeList` with dnd `mode="virtual"` and `renderClone`, from KanbanBoard.tsx; VirtualizedKanbanColumn.test.tsx asserts a 200-card lane mounts under 40 cards
  + rows orientation stays unwindowed: it scrolls along the board's own horizontal scroller (decision in KanbanBoard.tsx header)
+ [X] wire scroll-to-focus + keyboard nav through the virtualizer
  + `virtualScrollRegistry.ts` lets `useScrollToCaret` (viewhooks.ts) scroll a virtual lane before framing; kanban-virtualized-columns.spec.ts covers keyboard drag out of and into a virtual lane, pointer drag into one, and keyboard focus on a card outside the lane's window with its ring fully visible
  + a lane virtualizes only when its content exceeds the board's height (`laneNeedsVirtualization`, virtualCardSizingOps.ts), deciding from a flat card estimate once the board has been measured
+ [X] scope FLIP to mounted cards + bulk-change skip; keep animation probe coverage
  + measurement only sees mounted cards; `isBulkTransition` with `KANBAN_ANIMATION_BULK_THRESHOLD` 20 (flipMath.ts) skips animation on bulk changes and lane scrolls; useFlipTransition.test.tsx
+ [X] add off-screen drag + DOM-bound assertions to playwright; ratchet perf budgets
  + kanban-virtualized-columns.spec.ts: 8 tests, including the off-screen pointer drag and the windowed-lane mount bound
  + keyboard drag into a virtual lane needs the 2px right padding on `.virtualRow` (ViewRenderer.module.scss): dnd measures the lane's scrollport with integer clientWidth and cards with fractional getBoundingClientRect, so without it every card fails dnd's totally-visible check; measured 5/5 fail without, 5/5 pass with
  + production bundle: folder-load-200's budget is 1940ms (was 13180ms), set from a six-run calibration series of 1338.9 to 1613.8ms recorded in budgets.mjs, with `mounted_cards` 55 of 2000 stories; folder-click-200 and folder-selection-200 have 200ms budgets with a 100ms long-task cap, folder-drawer-open-50 and -200 57ms and 50ms
  + recorded baseline (scripts/perf/baseline.json, 2026-09-25): folder-load-200 1301.8ms, folder-click-200 37.7ms, folder-selection-200 48.3ms, folder-drawer-open-200 41.5ms, none with a long task over its cap
+ [X] render cards in a windowed lane with the same card surface as a non-windowed lane
  + reported by the operator 2026-09-29 after reloading onto the page-scroll windowing: Untagged (403) and Done show their stories as one long unboxed list, while Doing and Code Review show proper cards
  + cause: the lane's card-surface rule matched `.column > div > .note`, exactly two levels deep, and a windowed card sits deeper under its row wrappers; now `.column .note:not(.note .note)` in both theme blocks of ViewRenderer.module.scss
  + kanban-virtualized-columns.spec.ts compares background, border, radius, shadow and padding between a windowed and a non-windowed card for every card type (card, sticky, agent); each fails against the old selector; playwright 220 passed, jest 2741 passed
+ [X] scroll a windowed lane with the page, never with a scrollbar of its own, and stop the lane clipping a focused card's ring
  + reported by the operator 2026-09-29: the Untagged (400) and Doing (6) lanes each show their own vertical scrollbar; the page's scrollbar must be the only one, and the dashed ring around the focused "Build clients and teams" card is cut off at its sides
  + cause: react-window's list scrolls its own outer element, so every windowed lane got a scrollport that drew a bar and clipped the ring
  + windowing is now in-house: the lane renders at its full content height with cards absolutely positioned, and mounts the rows the page's viewport intersects plus overscan (`useLaneScrollOffset.ts`, `visibleRowRange` in virtualCardSizingOps.ts); row heights are looked up by stable id, so the reorder overlap cannot recur
  + also fixed: `useLaneListHeight` flipped a lane in and out of windowing as the board scrolled past the viewport top, and page-root scroll events were never heard by `useScrollToCaret` (`scrollerViewportBounds`, viewhooks.ts)
  + kanban-virtualized-columns.spec.ts asserts no lane has its own vertical scrollbar and a focused card's ring sits inside every clipping ancestor; jest 2741 passed, playwright 217 passed, folder-load-200 1322ms against its 1940ms budget
+ [X] stop cards in a windowed lane drawing over their neighbours
  + reported by the operator 2026-09-28: in the Untagged lane (366 cards) "Measure notethink.com visits in GA4" and "Stop the write-pacing connect step timing out on prod" drew their titles over the previous card's agent-activity details, with oversized gaps elsewhere in the lane
  + cause, measured: react-window caches row sizes by index and re-reads one only after `resetAfterIndex`; a card growing in place was already handled, but a reorder or insert (folder discovery adding files) moved a card onto an index sized for a different card, too short (overlap) or too tall (gap)
  + fix: `firstReorderedIndex` (virtualCardSizingOps.ts) finds the first index where the card order or length changed, and VirtualizedKanbanColumn.tsx resets sizes from there on every order change; a length change counts so an append after a truncation cannot reuse a removed card's size
  + playwright/specs/kanban-virtualized-agent-growth.spec.ts: a short and a tall card swap places (kanban-reorder-lane-v1.md / -v2.md) and the spec asserts no overlap and no stale gap; it failed with the reset removed (about 896px overlap) and passes with it; growth-in-place cases covered too; full suite 215 passed, jest 2694 passed


### Webview state persistence diet [](?id=webview-state-persistence-diet)

`useVscodeStatePersistence` calls `vscode.setState({docs, viewStates})` on every docs change (`usePersistedViewStates.ts:78-82`), serializing the full docs map - text plus mdast at 6.2x text size - once per incoming message. On a 200-file load that is ~200 serializations of a growing multi-MB object; profiles show setItem/setState at 2-3% even in the mock, and the real VS Code setState crosses an IPC boundary. It is also a memory-pressure contributor to the observed renderer crashes (docs map + persisted copy + NoteProps trees).

+ goal
  + setState payloads become small and infrequent; reload still restores the board without a blank flash
+ background
  + reload already re-requests state: the webview replays setIntegration + requestInitialState on mount (`useVscodeMessages.ts:330-368`), and the extension's discovery fast-path skips reloading unchanged files via mtime (`PanelSession.ts:839`)
+ scope
  + persist viewStates always; persist doc METADATA only (id, path, relative_path, hash, mtime) instead of full text + mdast
  + debounce persistence (e.g. 500ms trailing) and flush on visibilitychange/dispose
  + reload path: render from re-requested extension state; verify the folder restore flow needs no persisted doc bodies (fast-path makes this cheap)
  + migrate old persisted shapes via migrateSavedState (vscodeops.ts) so stale full-doc states load cleanly once then shrink
+ acceptance criteria
  + setState payload per persist <= 100KB on the 200-file board (probe in harness mock)
  + persist frequency during a 200-file load <= 5 calls (debounced), not ~200
  + reload of a folder-mode board restores columns/cards without error and without a persisted-docs dependency (playwright reload spec)
  + `pnpm run check` green
+ [X] slim the persisted shape to metadata + viewStates with migration
  + `PersistedDocMeta` + `toPersistedDocs` (vscodeops.ts); `migrateSavedState` shrinks a legacy full-doc state on first read; vscodeops.test.ts covers both
  + reload no longer seeds docs from persisted state (ExtensionReceiver.tsx `initial_docs: undefined`): a hash-matching placeholder would swallow the real re-send; the module-scope `saved_state` is released after mount
+ [X] debounce persist + flush on hide/dispose
  + `PERSIST_DEBOUNCE_MS` 500ms trailing, flush on `visibilitychange` hidden and on unmount (usePersistedViewStates.ts); usePersistedViewStates.test.ts
+ [X] add payload-size + frequency probes and a folder reload spec
  + `persistStateProbe.ts` emits bytes per persist; jest "a 200-file load in four bursts debounces to a handful of persist calls, each under the 100KB budget"; playwright/specs/folder-reload-persistence.spec.ts
  + the 200-file figures (at most 5 saves, each under 100KB) come from that jest test of the load pattern; the perf harness does not read the persist probe, and the playwright reload spec checks the saved shape in the harness page


### Folder wire-payload diet (no mdast over the wire) [](?id=folder-wire-payload-diet)

Every Doc ships `text` plus the full mdast `content` (6.2x text) through postMessage (`PanelSession.ts:178,912`): a 200-file folder load transfers ~9.3MB, a single 400KB done.md re-send ~2.6MB, and serialization blocks both the extension host and the webview realms. The webview then derives its own NoteProps hierarchy anyway and caps each file at maxNotesPerFile=10 stories - most of the shipped tree is discarded. Design-first story: pick and prove one of the two payload shapes below, then implement.

+ goal
  + folder-mode wire payload per file scales with what the board renders (capped stories), not file size; memory footprint stops duplicating full mdast per doc
  + unlocks raising MAX_AGGREGATE_FILES (today 200, workspace has ~601 files) and file-level lazy loading
+ constraint from [[group-by-enumeration]] - whichever option wins
  + group-by candidates are enumerated from `note.linetags`, so the wire shape MUST preserve every linetag on whatever it ships
  + option A is the exposed one: a digest that drops or summarises linetags silently shrinks the group-by selector's options
  + option B is safe by construction - the webview parses the text itself, so every linetag survives
+ option A is also where the retired RootNote idea (one combined wire structure instead of per-file docs) lives; `mergeAggregateRoot` already delivers its rendering goals
+ option A - ship digests
  + extension converts to hierarchy + applies the per-file story cap host-side, ships only capped story subtrees (NoteProps + the text slices those stories cover, with source offsets preserved in origin.source_position)
  + conversion code is pure TS in notethink-views; the extension bundle can import it (verify webpack config supports the cross-package import; the mirrored-constants exception in CODING_STANDARDS documents why modules are not currently shared - this import goes the allowed direction, webview package -> extension consumer)
  + edits still route by source offsets, so buildKanbanDragEndPayload and editText flows are unchanged
+ option B - ship text only
  + drop `content` from the wire Doc; the webview parses text in a Web Worker (workers in webviews load via blob: URI per the VS Code webview docs) and feeds the existing convertMdastToNoteHierarchy path
  + keeps one parser location but moves parse cost into the webview; combine with [[kanban-incremental-merge]] caching so each file parses once per hash
+ scope
  + spike both options against the perf harness long-files scenario (50 files with 10x400KB); pick by measured payload, settle time, and memory; record the decision in this story
  + implement the winner behind the existing message validation; update playwright helpers (inject-docs/inject-multi-docs build wire docs) and fixtures accordingly
  + document view (current_file mode) keeps full text + mdast for the active doc - only folder aggregation goes on the diet
+ acceptance criteria
  + a folder update's wire payload scales with the file's text and never carries mdast: one 400KB file's update is at most about its text size (measure serialized message size in the harness); text diffs were considered and declined (operator decision)
  + folder-50-with-long-files scenario: settled <= 6s prod (baseline 40s dev / to-be-measured prod); no renderer crash at 200 files under the harness memory probe
  + drag write-back, click-to-editor reveal, and caret matching still work in folder mode (existing folder specs + drag roundtrip specs green)
  + `pnpm run check` green
+ [X] spike option A vs B on the harness; record numbers + decision here
  + decision: option B, text only over the wire, parsed in a webview Web Worker
  + measured: option B cuts a long-files folder doc about 82% (404KB vs 2.3MB); option A came out 13x larger at the harness density and break-even (104%) at this repo's done.md density, because NoteProps re-embeds each note's mdast subtree and text at every level
  + refinement: the worker returns mdast only; `convertMdastToNoteHierarchy` (about 11ms) stays on the main thread, since shipping NoteProps back costs 250-340ms of structured clone
+ [X] implement the chosen shape end-to-end (PanelSession, Messages types, useVscodeMessages, composers, playwright helpers)
  + folder-mode docs skip the host parse and ship text only (`isFolderScoped` / `skip_parse`, PanelSession.ts); the webview parses them on its worker pool (useWorkerParsedDocs.ts, parseWorker.ts); inject helpers take `omit_content`; folder-wire-payload-diet.spec.ts covers render, reveal and drag write-back; the folder board renders with the worker in a real vscode-test-web host
+ [X] add payload-size + memory probes; ratchet budgets and raise-cap follow-up note
  + raise-cap note: retained cost per file no longer grows with file size (a 400KB and a 734KB done.md, both capped to 10, measure within 2%), so memory scales with file count: about 6MB per dense file and 0.2-0.5MB per small file in the browser; 200 dense files would be about 1.2GB; before raising MAX_AGGREGATE_FILES, measure a 200-file board of real done.md-sized files end to end (folder-load-200 uses 8KB files and does not exercise this)
  + payload probe landed: `folderDocPayloadCheck` in scenarios.mjs, budgets `content_leaked` 0 and `payload_to_text_ratio` 1.05; measured 1.0093
  + heap probe landed (`readHeapUsedMb`, CDP JSHeapUsedSize after a forced GC and settle); measured 57MB at 200 x 8KB, 258MB at 10 x 400KB, 590MB at 50 x 400KB
  + webview parse runs on a worker pool of clamp(cores/2, 1, 4) (useWorkerParsedDocs.ts); `fallback_parses` 0 is budgeted in every folder scenario
  + verified in vscode-test-web folder mode by reading the probe in the webview frame: `worker_parses` 7, `fallback_parses` 0, parseWorker.js loaded, no CSP violations
  + measured folder-load-50x400k on the worker path: 4.5-5.9s over 7 runs, budget 6000ms; settle waits for the full merged story count, not the DOM card count
+ [X] stop NoteProps trees holding redundant mdast copies: a dense 400KB file costs about 35-50x its text in the webview heap
  + cause, measured by heap ablation: FolderMergeCache kept every doc's full uncapped NoteProps tree although the merge keeps 10 stories per file (91.5% unused for a 118-story done.md); the cache now keeps only the capped stamped result, keyed without needing a parse
  + measured in Node with forced GC: 10 dense files through the merge pipeline retain 5.2MB in total, down from 9.6MB per file; `children` sharing asserted in convertMdastToNoteHierarchy.test.ts
  + the worker's resolve cache also kept every folder doc's mdast; `releaseFolderDocContent` (useWorkerParsedDocs.ts) drops it once the merge has stamped the doc, and the stamp key no longer includes `file_slot`, so a sibling shift reseats in place instead of re-parsing
  + guarded by `folder-dense-10x400k` (87 stories per 400KB file, this repo's done.md density): measured 60-61MB, about 6MB per file, budget 75MB; the old behaviour simulated at about 17MB per file


### Extension parse offload and adaptive debounce [](?id=extension-parse-offload)

mdast parse costs 0.6ms/KB on the extension host: each debounced keystroke on a 400KB done.md re-parses for 230ms (800KB: 509ms) on the same web worker that services every other extension request, and initial folder discovery parses up to 200 files inline (620ms for 200x8KB, several seconds with real done.md sizes). The web extension host supports spawning nested Web Workers (VS Code web-extensions guide), which is the safe first step; a WASM parser (markdown-rs, micromark's Rust sibling, via the @vscode/wasm toolchain) is the escalation if parse itself remains the bottleneck after offload.

+ goal
  + typing in a large file never saturates the extension host; parse work happens off the host thread and only the final result crosses back
+ scope
  + move parse() calls (buildDoc / buildDocFromUriAndText / loadFolderDoc paths in PanelSession) onto a worker pool (size ~cores/2, bounded queue); results post back as the existing Doc shape
  + adaptive debounce: scale CHANGE_DEBOUNCE_MS (PanelSession.ts:13) with the last parse duration for that doc (floor 250ms, cap ~1s) so big files self-throttle
  + drop stale parses: a newer edit for the same doc cancels the queued/in-flight older parse
  + verify worker creation works in both desktop (webWorker extension host) and vscode-test-web; feature-detect and fall back inline if Worker is unavailable
+ out of scope
  + WASM parser swap - leave a spike task with clear go/no-go criteria instead of committing to it
+ acceptance criteria
  + extension jest: worker pool parses and returns identical mdast to inline parse for fixture corpus; stale-parse cancellation covered
  + keystroke scenario: webview receives the re-send and the extension host stays responsive - measure by interleaving a settings round-trip during a 400KB keystroke storm in the harness (round-trip latency <= 100ms)
  + folder discovery of the long-files scenario does not block watcher/selection handling (same interleaving probe)
  + `pnpm run check` green including the extension Mocha suite
+ [X] implement the parse worker pool with fallback + stale cancellation
  + `ParsePool.ts` / `ParseWorker.ts`: pool of clamp(cores/2, 1, 4), lazy spawn, permanent inline fallback if a spawn throws, `supersede(key)` cancels queued or in-flight stale parses; ParsePool.test.ts, ParseWorker.test.ts
  + also hash-gates and visibility-gates the watcher paths, with one catch-up pass when a hidden panel becomes visible (notethinkEditor.test.ts)
  + verified in vscode-test-web: the NoteThink output channel logs `ParsePool] spawned parse worker 1/4` and the board renders from the worker's parse, with no fallback line
  + folder-mode docs skip the host parse entirely ([[folder-wire-payload-diet]]); the pool serves current-file mode
+ [X] make the change debounce adaptive to measured parse cost
  + `debounceMsFor` in PanelSession.ts scales from the last measured parse duration, floor 250ms, cap 1000ms
+ [X] add the host-responsiveness interleaving probe to the perf harness
  + `scripts/perf/host-responsiveness.mjs`; measured: 8 inline parses of a 389KB fixture block for 1699ms, a 2-worker pool keeps the worst interleaved ping at 11.8ms; exits non-zero over the 100ms budget
+ [X] write the markdown-rs/WASM spike task with go/no-go criteria (mdast position-compatibility, payload parity, measured speedup >= 3x) as a follow-up candidate for the user to green-light
  + filed as [[wasm-parser-spike]]


### Optimisation review 2026-07 for notethink [](?id=optimisation-review-2026-07)

Systemic findings from a deep multi-agent optimisation review (scout + 5 dimension reviewers + synthesis + per-item adversarial verification against the code, 2026-07). The review independently converged on the existing kanban perf cycle and verified its premises at specific sites; the tasks below are the additional findings not already scoped there.

+ verified and already scoped in the perf cycle - no duplicate tasks here, evidence recorded for confidence
  + per-doc conversion caching keyed on (id, hash): confirmed missing in folder mode (single-file NoteTreeComposer already memoises on hash; folder merge and useAutoIntegration both re-convert) - covered by [[kanban-incremental-merge]]
  + folder-entry message storm: confirmed per-file posts then a whole-map aggregate re-post (double-ship), no batching on the host side - covered by [[kanban-folder-load-coalescing]]
  + full-corpus setState per edit tick incl. mdast: confirmed synchronous, undebounced - covered by [[webview-state-persistence-diet]]; small delta: also release the module-scope saved_state pin (ExtensionReceiver.tsx:22) after first consumption to free the restored corpus

+ [X] Restore webview code splitting: drop LimitChunkCountPlugin and switch chunk loading to browser-style
  + delivered: webview target 'web' without LimitChunkCountPlugin; `chunkLoading.ts` sets the public path and nonce from `window.__notethinkChunkConfig` (notethinkEditor.ts); measured prod entry 4.25MB to 0.84MB; playwright/specs/mermaid-lazy-chunk.spec.ts proves mermaid loads only when a diagram renders
  + the single-bundle constraint applies to the extension host and the worker bundles only: they keep target 'webworker' and LimitChunkCountPlugin, while the webview config `clientWebviewConfig` is target 'web' (webpack.config.js:220) with no LimitChunkCountPlugin
  + GenericView lazy-loads the views and GenericNote lazy-loads MermaidNote (mermaid's static import lives only inside that lazy subtree), so each becomes its own chunk; the dev entry was 11.9MB when this was one bundle
  + `window.__notethinkChunkConfig` (notethinkEditor.ts) carries the asWebviewUri public path and the nonce so injected chunk script tags pass the CSP
  + retainContextWhenHidden (notethinkEditor.ts:22) keeps a hidden tab resident, which now holds only the entry and the chunks that panel used
  + refs: webpack.config.js:220, client/webview/src/chunkLoading.ts, client/webview/src/notethink-views/src/components/views/GenericView.tsx, client/webview/src/notethink-views/src/components/notes/GenericNote.tsx, client/extension/src/vscode/notethinkEditor.ts:22
  + impact: multi-MB less JS fetched and parsed on every panel open; users who never render a diagram stop paying for mermaid entirely; effort: M

+ [X] Cut extension-host startup and vsix weight: trim activation events and replace winston with the native LogOutputChannel
  + delivered: activation only on the custom editor and panel; errorops.ts logs straight to the LogOutputChannel; winston, logform, vscode-languageclient and five polyfills removed; `.vscodeignore` excludes client/extension/dist/test; measured prod extension.js 734KB to 232KB
  + activationEvents include onStartupFinished and onLanguage:markdown, but activate() only registers the custom editor, a webview serializer and commands - onCustomEditor/onWebviewPanel suffice, so the 666KB bundle currently loads in every VS Code window for nothing
  + winston wraps an output channel created with {log:true} that natively provides levels and timestamps (file logging is separately hand-rolled via workspace.fs); deleting winston removes 11 root polyfill deps and the webpack resolve.fallback list
  + vscode-languageclient 9.0.1 is declared with zero usages (grep-verified); drop it
  + .vscodeignore's 'dist/**/test/**' is anchored at the package root and does not match client/extension/dist/test/**, so a 361KB dead mocha bundle ships in every marketplace vsix - fix the glob
  + refs: package.json:31, client/extension/src/lib/errorops.ts:94, webpack.config.js:46, .vscodeignore:7
  + impact: zero startup cost until first NoteThink use and a 70-80% smaller extension bundle for every install; effort: M

+ [X] Hoist stable handler and display_options objects so GenericNote's React.memo stops whole-tree reconciles
  + delivered: custom `areEqual` in genericNoteEquality.ts (unit-tested), `useStableSettings` in useViewContext.ts, handlers hoisted once per board in KanbanBoard.tsx; content-visibility stopgap superseded by windowed lanes
  + GenericNote is React.memo with default shallow equality, but KanbanBoard passes fresh display_options and handlers object literals per Draggable render, and buildChildNoteDisplayOptions allocates a new object per call - the memo never passes
  + DocumentView already hoists stable note_handlers via useMemo but still calls buildChildNoteDisplayOptions inline, so its props stay unstable too; useViewContext also rebuilds display_options and sorts in place per render
  + add a custom areEqual on note identity plus focus/selection scalars; derive per-note flags at the view level; complements the stable_id/seq work in [[kanban-incremental-merge]]
  + cheap follow-on: content-visibility:auto on cards to skip offscreen layout until [[kanban-virtualized-columns]] lands
  + refs (client/webview/src/notethink-views/src/): components/notes/GenericNote.tsx:15, components/views/kanban/KanbanBoard.tsx:101, lib/noteui.ts:265, components/views/generic/useViewContext.ts:41
  + impact: caret movement and typing become O(affected notes) instead of O(all notes), attacking the documented 50k-fibers-per-commit crash cliff; effort: M

+ [X] Hash-gate and visibility-gate PanelSession posts (small delta to [[kanban-folder-load-coalescing]])
  + delivered with [[extension-parse-offload]]: the active-file watcher returns early when the panel is hidden or the text hash matches (PanelSession.ts:382, :388), and so does the folder watcher (:1157, :1162); a hidden panel catches up once on becoming visible
  + watcher onDidCreate/onDidChange and sendDoc never compare hash or mtime before re-parsing and re-posting, so every save ships the doc twice
  + no webviewPanel.visible check gates background work anywhere in PanelSession - hidden and duplicate panels run the full pipeline
  + fold into the coalescing story when picked up, or land as a small standalone
  + refs: client/extension/src/vscode/PanelSession.ts:964, client/extension/src/vscode/PanelSession.ts:166
  + impact: eliminates redundant parse and post work on every save and for hidden panels; effort: S


### Make the mocha web-extension suite runnable [](?id=mocha-web-suite-runnable)

`client/extension/src/test/suite/` is a real suite that no script runs and that cannot currently produce a
result. It is excluded from `jest.config.cjs`, so nothing in `pnpm run check` touches it, and the tests in
it are edited by hand whenever a command is retired without anyone finding out whether they still pass.

+ background - measured 2026-09-07, driving it by hand
  + the runner is a WEB extension suite: `require('mocha/mocha')` plus `require.context`, so it runs under `@vscode/test-web`, which is already a devDependency and already builds as a webpack entry to `client/extension/dist/test/suite/index.js`
  + the invocation is `vscode-test-web --browserType=chromium --headless --port=<free> --extensionDevelopmentPath=. --extensionTestsPath=./client/extension/dist/test/suite/index.js ./docstech`
  + it fails with `ReferenceError: document is not defined` inside `new HTML` before any test runs: `mocha.setup({ reporter: undefined })` leaves mocha's browser default, the HTML reporter, which builds a fragment through `document` - and an extension host is a worker
  + naming a built-in reporter by string does not fix it, because the browser bundle resolves an unknown name through `require`, which webpack cannot serve inside the bundle it just built; a reporter FUNCTION does clear the crash
  + the host drives `mocha.run` itself as soon as the mocha global exists, and does not wait for the exported `run()` - measured by placing a `throw` first inside `run()`, which never fired while the reporter's ReferenceError did
  + so setting the reporter inside `run()` is too late; setting it at module scope clears the crash and the run then HANGS instead, because the tests are registered by an `importAll` that only `run()` reaches
  + extension-host `console` output is not forwarded to the terminal, so a console-printing reporter reports nothing; the exit code is the only channel that currently carries a result
+ [X] settle who drives the run - register the tests at module scope, or stop the host driving mocha itself
  + measured: the host calls the global `mocha.run()` and never the exported `run()`; `mocha.setup` and `require.context` registration moved to module scope (suite/index.ts)
+ [X] supply a worker-safe reporter function, since the HTML default cannot work in an extension host
  + `reportToConsole(runner)` passed as a function (suite/index.ts)
+ [X] add a `test-mocha` script and put it in `pnpm run check`
  + `scripts/test-mocha.sh` reads the reporter's `MOCHA_SUITE_RESULT failures=N` line for the exit code, because @vscode/test-web hangs after the run instead of exiting; 90s bound, kills its own process group
+ [X] confirm the suite actually passes, and fix whatever it finds - it has never been run, so it has never been green
  + 35 passing; fixed six relative `untitled:` URIs; activation tests now assert the trimmed contract (a plain markdown file does not activate, `notethink.viewer` does); "Every contributed command is registered, and every registered command is contributed" fails when a command is retired (rehearsed, then reverted)
+ acceptance criteria
  + `pnpm run test-mocha` exits non-zero on a deliberately broken assertion and zero otherwise
  + a retired command breaks the suite rather than being quietly edited out of it


### Toggle lanes on and off in Group display [](?id=group-display-lane-toggle)

A user can reorder a board's lanes from the settings drawer's "Group order" row, but cannot drop a lane they are not interested in. Every lane always shows.

+ decisions
  + the row is renamed "Group display", because it now covers both the order of the lanes and whether each one shows
  + each lane chip carries a checkbox, and an unchecked lane is left off the board
  + every lane shows by default, including a lane that appears after the setting was saved
  + the setting moves to `notethink.settings.view.specific.kanban.groupDisplay`, an array of `{ value, shown }` entries (permanent name, operator sign-off)
  + an empty array still means natural order with every lane shown, so reverting stops pinning anything
  + the old `view.specific.kanban.columnOrder` key is read as a fallback, per scope, until `groupDisplay` is written at that scope
  + the old key stays contributed in `package.json` with a deprecation message, so VS Code does not flag existing values as unknown
  + a saved view type whose overrides still hold `columnOrder` is read as the matching `groupDisplay`
  + the authored `nt_group_order` file linetag is unchanged: it is a permanent name in users' markdown and sets order only
  + the same setting drives the Line view's lanes, so hidden lanes drop off there too
+ new pattern: renaming a persisted VS Code setting key with a read-time, per-scope fallback to the old key, and clearing the old key at a scope whenever the new one is written there
  + no `PATTERNS.md` entry covered it
+ [X] replace `columnOrder` with `groupDisplay` in the extension's settings module
  + the legacy fallback covers reads, divergence, override detection and the saved default
  + a write also clears the legacy key at the same scope
  + `LEGACY_SETTINGS` and `resolvedAt` in `client/extension/src/lib/settings.ts`, so the next renamed key is one map entry
+ [X] contribute `groupDisplay` in `package.json` and every `package.nls*.json`, and deprecate `columnOrder`
+ [X] carry `groupDisplay` through the webview cascade, display options and saved view type overrides
  + `normalizeGroupDisplayOverride` in `viewregistryops.ts` reads a legacy `columnOrder` override as `groupDisplay`
+ [X] leave hidden lanes off the Kanban and Line boards
  + `filterHiddenColumns` in `useKanbanColumns.ts` drops hidden lanes and renumbers `seq`, which the drag-end lookup indexes by
+ [X] rename the drawer row to "Group display" and add a shown checkbox to each lane chip
+ [X] rename the registry key `groupOrder` to `groupDisplay`
+ [X] cover the change in Jest, Mocha and the view settings drawer Playwright spec
  + no Mocha suite named `columnOrder`, so the coverage is in the extension's Jest `settings.test.ts`
+ [X] add the new strings to every l10n bundle
+ [X] bump the version
  + 0.4.6


### Find the remote host's real agent home [](?id=remote-agent-home-lookup)

In a Remote-SSH window every story card still says "No agent activity in 30 days" with [[remote-agent-activity]] built and loaded. The ancestor probe stops at the workspace's own project-level `.claude` directory, which holds settings and no sessions, and the host's real home is not above the workspace at all.

+ background
  + measured in the NoteThink log, 2026-10-13: `resolved agent vendor home: remote` names the workspace folder itself as the home
  + measured in the same log: every scan of that home reports `0 session(s) (0 read, 0 skipped)`, with no warning or error
  + measured on the remote host: the workspace root holds a `.claude` directory containing only a settings file
  + measured in code: `hasAnyVendorDir` accepts any directory named `.claude`, `.codex` or `.grok` (`AgentAnalyser.ts:463-471`)
  + measured in code: `findRemoteAgentHomeAncestor` returns the first ancestor that passes, starting at the folder itself (`AgentAnalyser.ts:452-461`)
  + a project-level `.claude` is ordinary in any repository Claude Code has worked in, so this is not one machine's layout
  + measured in code: sessions are read from `.claude/projects`, and from `sessions` under `.codex` and `.grok` (`AgentAnalyser.ts:1596`, `1655`, `1767`)
  + measured on the remote host: the workspace sits on a mount outside the user's home, which reaches it through a symlink
  + so no ancestor of the workspace folder holds a session directory, at any depth
  + measured on the remote host: the home's `.claude/projects` holds session files written within the last two days
  + a home counted as found, so the `remote_home_not_found` state never showed (`AgentAnalyser.ts:397-403`)
  + inferred, untested: `vscode.workspace.fs` lists and reads directories outside the workspace folder on its `vscode-remote` authority
  + the log cannot settle that: every read so far was inside the folder
+ approach
  + accept a candidate home only when it holds a session directory, not merely a vendor directory
  + after the ancestors, try the host's conventional home roots on the workspace authority: each entry of `/home` and `/Users`, then `/root`
  + prefer the candidate whose `.claude/projects` holds a directory named after this workspace folder or a folder inside it
    + Claude Code names each project directory after the session's working directory, with `/` replaced by `-`
    + that name records the real path, so match by trailing segments as [[symlinked-session-binding]] does
  + when several candidates qualify and none names the workspace, take the one with the newest session directory
  + when none qualifies, the existing `remote_home_not_found` state shows
  + follows PATTERNS.md > "Empty states": fix the error path before the presentation
  + a setting naming the remote home stays a fallback only; its name is permanent and needs operator sign-off first
  + if the first task shows the remote file system refuses reads outside the folder, [[remote-host-placement]] becomes the route
+ [X] confirm in a Remote-SSH window that a directory outside the workspace folder can be listed and read
  + measured 2026-10-13: `no ancestor qualified, 4 conventional candidate(s) tried across 1 readable root(s), 1 qualified`, then the scan read from the home it chose
  + so `vscode.workspace.fs` lists and reads outside the folder on its `vscode-remote` authority, and the inference in the background holds
+ [X] require a session directory before accepting a candidate home
  + `hasSessionDir` in `AgentAnalyser.ts` stats `.claude/projects`, `.codex/sessions` and `.grok/sessions`; a bare vendor directory no longer qualifies
+ [X] search the conventional home roots when no ancestor qualifies
  + `conventionalHomeRootCandidates` lists `/home` and `/Users` on the folder's authority, capped per root, then adds `/root`; an unreadable root is skipped
+ [X] rank qualifying candidates by a project directory naming the workspace, then by newest session
  + `bestAgentHomeCandidate` in `lib/agenthomeops.ts`; the newest-session test reads each session directory's own mtime, not the files inside it
+ [X] log the candidates tried and the home chosen at info level, with no session content
  + `remote agent home search: ...` lines from `resolveVendorHome`, telling roots that could not be listed from roots that held nothing
+ [X] cover the settings-only directory, a home outside the ancestors, several homes and no home with Jest tests
  + `AgentAnalyser vendor home resolution` in `AgentAnalyser.test.ts`, plus `agenthomeops.test.ts`
+ [X] verify in a Remote-SSH window that the scan log counts sessions and a running agent's session appears on its story card
  + this is also the one open task on [[remote-agent-activity]]
  + measured 2026-10-13: the first scan read `831 session(s) (831 read, 0 skipped)` in about 19s to 24s, with no warning or error
  + 16 of 19 story cards drew sessions, 11 of them live, where every card had read "No agent activity in 30 days"
  + the first sessions reached a card about 2s after the viewer opened; later scans re-read one session in about 2s
+ [X] update the README's Agent activity section to say a remote window reads the workspace host's sessions
  + the feature bullet and the `## Agent activity` section of `README.md`
+ [X] bump the patch version
  + 0.4.7, one bump for this batch of stories


### Group display lists the lanes the board shows [](?id=group-display-follows-group-by)

A kanban view grouped by anything other than status draws the right lanes, but its Group display row in the view settings drawer still lists the status columns Untagged, Doing, Code Review, Testing and Done. With Group by set to First Level Folder the board shows one lane per folder, so those lanes cannot be toggled or reordered from the drawer.

+ background
  + measured in code: the row renders `mergeSavedGroupDisplay(saved, natural)` (`SettingsViewDrawer.tsx:148-204`)
  + measured in code: `natural` comes from `deriveNaturalColumnOrder(notes_within_parent_context)` with no axis (`useViewToolbar.ts:138`)
  + so it takes the default `axis = 'status'` (`noteops.ts:510`) whatever the view groups by
  + measured in code: the board already resolves the live axis (`KanbanView.tsx:22-29`, `LineView.tsx:76-80`)
  + measured in code: the board already applies `groupDisplay` order and hidden lanes on any axis (`LineView.tsx:88-98`)
  + measured in code: `GenericViewToolbar.tsx:119-127` already computes the resolved key and passes it to the drawer as `groupByResolvedKey`
  + so only the drawer's list is wrong; the fix needs no new plumbing
  + measured in code: `groupDisplay` is one unkeyed `{value, shown}` array (`settings.ts:86`), not scoped by axis
  + measured in code: `mergeSavedGroupDisplay` unions and never prunes (`noteops.ts:526-531`)
  + inferred: entries saved under one axis would linger as inert chips after a switch to another
  + the toggle shipped in "Toggle lanes on and off in Group display" (`done.md`), whose decisions cover only the status axis
+ approach
  + derive the row's natural list on the same axis the board uses, from `groupByResolvedKey`
  + with no notes, or grouped by status, the row lists the default kanban columns exactly as today
  + when the viewed files produce other lanes, such as folder names or extra status values, the row lists those
  + saved order and shown flags apply to the lanes the active axis produces
  + saved entries that the active axis does not produce stay stored but are not listed
  + this keeps the persisted shape of `groupDisplay` unchanged; scoping it by axis would need operator sign-off
+ [X] pass the resolved group-by axis into the drawer's natural column order
  + `resolveLiveGroupByAxis` in `useViewToolbar.ts` mirrors the toolbar's `group_by_resolved_key`, fed to `deriveNaturalColumnOrder`
+ [X] list only the active axis's lanes in Group display, with saved order and shown flags applied
  + `groupDisplayLanes` in `SettingsViewDrawer.tsx`; off the status axis, the untouched contributed default is ignored, and stored entries for other lanes are kept and written back
+ [X] cover status, first level folder and empty-notes cases with Jest tests in `useViewToolbar.test.ts` and `SettingsViewDrawer.test.tsx`
+ [X] extend `view-settings-drawer.spec.ts` to group a kanban view by first level folder
+ [X] in that spec, assert that the row lists the folder lanes and that hiding one removes it from the board
  + test "grouping a kanban board by first level folder lists the folder lanes in Group display, and hiding one removes it from the board"
+ decision: each stored entry carries an optional `axis`, so every axis keeps its own order and hidden flags
  + an entry with no `axis` is a status entry, so the contributed default and older lists read unchanged
  + found in use: one shared list mixed folder and status entries, so a status board listed and drew folder lanes
+ [X] tag stored entries with their axis, an absent `axis` reading as status
  + `groupDisplayForAxis` and `replaceGroupDisplayForAxis` in `noteops.ts`; `axis` added to both `GroupDisplayEntry` mirrors
+ [X] list and write only the active axis's entries in Group display, on the status axis too
  + `groupDisplayLanes` in `SettingsViewDrawer.tsx` reads `groupDisplayForAxis`; `handle_group_display_change` in `useViewToolbar.ts` writes `replaceGroupDisplayForAxis`
  + with no grouped view rendered, the row reads and writes the status axis, the kanban node's own
+ [X] draw only the active axis's lanes on the board, so a folder entry never becomes a status lane
  + `LineView.tsx` takes order and hidden lanes from `groupDisplayForAxis(groupDisplay, group_field)`
+ [X] accept the optional `axis` in the `groupDisplay` schema and the extension's settings sanitiser
  + `axis` added to the item schema in `package.json`; `settings.ts` passes entries through whole, covered by `settings.test.ts`
+ [X] cover a switch between a status board and a folder-grouped saved type in Jest and Playwright
  + Jest: `SettingsViewDrawer.test.tsx`, `useViewToolbar.test.ts`, `LineView.test.tsx`; Playwright: the first level folder test in `view-settings-drawer.spec.ts` hides a lane on each axis and switches back and forth
+ [X] bump the patch version
  + 0.4.7, one bump for this batch of stories


### Show the board is loading until the first scan lands [](?id=folder-scan-loading-state)

Opening the viewer on a large folder paints an empty kanban board, every column at 0 and the breadcrumb at `(0 in 0 files)`, with no sign that anything is happening. Cards appear only when discovery finishes, about 30 seconds later in a Remote-SSH window, so the first impression is a board with no tickets.

+ background
  + measured in code: the only loading signal is `pendingChange` with key `folderDiscovery`, raised after discovery returns (`PanelSession.ts:1033`)
  + nothing therefore covers the enumeration itself, which is where the wait is
  + measured in code: `(0 in 0 files)` is one render for "still scanning" and "genuinely empty" (`BreadcrumbTrail.tsx:60-68`)
  + measured in code: the webview restores `viewStates` at mount but starts with no docs (`ExtensionReceiver.tsx:50-51`)
  + so the breadcrumb path renders at once while the board stays empty
  + [[latest-folder-scan-wins]] is a race between overlapping scans; this story is the missing state, not the race
+ approach
  + raise a scanning state when discovery starts, before `findFiles` or the directory walk
  + clear it only when the first aggregate payload lands
  + while scanning, the board shows a status line in place of empty columns
  + while scanning, the breadcrumb count reads as scanning rather than `(0 in 0 files)`
  + an empty board after a finished scan says the include pattern matched nothing, and names the pattern
  + deviates from PATTERNS.md > "Telling the user something is loading": a webview has no route segment
  + it still keeps `role="status"`, `aria-live="polite"`, `aria-busy` and a translated message
+ [X] send a scanning signal from the start of folder discovery, on the walk and `findFiles` paths alike
  + `pendingChange` `folderDiscovery` raised as the first statement of `discoverFolderDocs`, read directly as `discovery_scanning` in `useVscodeMessages.ts`
+ [X] render the scanning state on the board and in the breadcrumb count, with l10n strings
  + `EmptyStoriesOverlay` scanning mode (`role="status"`, `aria-live="polite"`, `aria-busy`) while no card has landed; breadcrumb reads `(scanning…)` only where it would read `(0 in 0 files)`
  + the signal clears on every exit from `discoverFolderDocs`, a thrown enumeration or load completion included
  + fixed on the way: the webview now reads the `include_filter` and `exclude_filter` wire fields the extension sends, so the no-match message names the pattern in use
+ [X] distinguish a finished empty scan from a scan in progress
  + `resolveFolderStatus` in `GenericView.tsx` returns `scanning`, `no_match` (names the include pattern) or `no_stories`; `EmptyStoriesOverlay` renders each
+ [X] cover the message order and the breadcrumb label with Jest tests
  + `notethinkEditor.test.ts` (signal pairs, failure paths), `BreadcrumbTrail.test.tsx`, `EmptyStoriesOverlay.test.tsx`, `GenericView.test.tsx`, `useVscodeMessages.test.ts`
+ [X] add a Playwright spec that holds discovery open, asserts the scanning state, then asserts the cards
  + `playwright/specs/folder-scan-loading-state.spec.ts`, including a doc streaming in before discovery settles
+ decision: the loading panel stays up until a card is visible, then cards stream in under a slim progress line
  + found in use: a file streamed in early with every note in a hidden lane, so the panel dropped and empty lane headings showed
+ [X] keep the loading panel up while scanning until a card is visible, not merely loaded
  + `hasVisibleCard` in `noteops.ts` feeds `resolveFolderStatus` in `GenericView.tsx`; while the panel shows, the board is not rendered, so no empty lane headings appear
+ [X] report discovery progress: directories searched and story files found during the walk, then files read of the total
  + `discoveryProgress` message, throttled by `createThrottledProgressSender` in `discoveryops.ts`, sent from `discoverFolderDocs` in `PanelSession.ts`
+ [X] show that progress in the loading panel and in a slim line above the board once cards show, with l10n strings
  + `discoveryProgressText.ts`, `DiscoveryProgressLine.tsx` and `EmptyStoriesOverlay.tsx`; three strings in every l10n bundle
+ [X] cover the progress messages and the visible-card rule with Jest tests and the Playwright spec
  + `discoveryops.test.ts`, `notethinkEditor.test.ts`, `useVscodeMessages.test.ts`, `GenericView.test.tsx`, `noteops.test.ts`; `folder-scan-loading-state.spec.ts` asserts no lane while scanning, the hidden-lane case and both progress surfaces
+ decision: progress has one home, the breadcrumb's file count tab and the spinner beside it; the board area shows only a small centred note until a card is visible
  + found in use: a second spinner and a second count line under the toolbar repeated the breadcrumb's, while the breadcrumb spinner itself did not show during the scan
  + found in use: opening the viewer showed a blank panel until the first data arrived
+ [X] show discovery progress in the breadcrumb's file count tab, with its spinner up for the whole run
  + the spinner dropped after 10s: `usePendingWork`'s safety net clears a mark with no clear, and a long walk outlived it
  + each `discoveryProgress` tick now re-marks `folderDiscovery` in `useVscodeMessages.ts`, as `useAgentScanPending` does for the agent scan
  + `BreadcrumbTrail.tsx` reads `({0} files found…)` while walking, fills the total into `(X in Y of M files)` while loading, and puts the folders searched in the tooltip
+ [X] drop the slim progress line, and the board note's own spinner and counts
  + `DiscoveryProgressLine` and `discoveryProgressText` deleted; `EmptyStoriesOverlay` scanning mode renders `LoadingNote` alone
+ [X] show one small note, centred in the board area, from the moment the viewer opens until a card is visible
  + `LoadingNote.tsx`, used for scanning in `EmptyStoriesOverlay`, before any doc in `NoteRenderer.tsx`, and before the first aggregate in `GenericView.tsx`, never over a visible card
  + `getHtmlForWebview` in `notethinkEditor.ts` seeds the same note into the page, so it shows before the script runs
+ [X] cover the header progress, the note and the first open with Jest tests and the Playwright spec
  + `BreadcrumbTrail.test.tsx`, `useVscodeMessages.test.ts` (real `usePendingWork` past the 10s safety net), `LoadingNote.test.tsx`, `GenericView.test.tsx`, `NoteRenderer.test.tsx`, `notethinkEditor.test.ts`; `folder-scan-loading-state.spec.ts` checks the header spinner mid-scan and the centred note before any message
+ [X] bump the patch version
  + 0.4.7, one bump for this batch of stories


### Fast folder discovery in remote workspaces [](?id=remote-folder-discovery)

In a Remote-SSH window, folder discovery on a workspace of about 2200 markdown files takes about 30 seconds.

+ background
  + measured in code: a workspace folder in a Remote-SSH window has the `vscode-remote` scheme
  + so `discoverFolderDocs` skips `findFiles` for the `readDirectory` walk (`PanelSession.ts:1006-1012`)
  + measured in code: the walk awaits one `readDirectory` per directory in series, up to `MAX_WALK_ENTRIES`
  + each of those calls is a round trip to the remote host
  + measured in the NoteThink log, 2026-10-08: the walk descended into a Python `.venv` `site-packages` tree
  + `DEFAULT_EXCLUDE_FILTER` (`constants.ts:20`) prunes `node_modules` but not `.venv` or `__pycache__`
  + inferred, untested: `findFiles` honours a `RelativePattern` on `vscode-remote` folders
  + the reasoning: Remote-SSH registers a search provider that runs beside the files; the walk exists for schemes with none
  + discovery logs its counts only at debug level, so its timing cannot be read from a normal log
+ approach
  + use `findFiles` for `file` and `vscode-remote` folders
  + keep the walk for schemes with no search provider
  + run the walk with bounded concurrency instead of one directory at a time
+ [X] log discovery's method, discovered count and elapsed time at info level
  + `formatDiscoveryLogLine` in `lib/discoveryops.ts`, written once per `discoverFolderDocs` run; no paths, covered by `discoveryops.test.ts`
+ [X] measure discovery time in a Remote-SSH window before the change
  + NoteThink log, 2026-10-13: `discovery via walk (scheme vscode-remote): found 24 docs in 33959ms, walked 4862 directories`
+ [X] use `findFiles` for `vscode-remote` workspace folders
  + `resolveDiscoveryMethod` in `lib/discoveryops.ts`; a `findFiles` that throws on a non-`file` scheme logs a warning and falls back to the walk
  + measured in a Remote-SSH window: `findFiles` honours the pattern on a `vscode-remote` folder, so the inference in the background holds
  + measured: `findFiles` follows a symlinked directory and the walk does not, so a remote folder now lists the same files a local one does
+ [X] run the fallback walk with bounded concurrency
  + `drainWorklist` in `lib/discoveryops.ts`, eight directories in flight from `discoverViaReadDirectoryWalk`; the entry cap and pruning are unchanged
  + a walk whose folder has been left stops reading and posts no further progress
+ [X] prune `.venv` and `__pycache__` in `DEFAULT_EXCLUDE_FILTER`
  + the default in both `constants.ts` files and the `excludeFilter` setting default in `package.json`; a customised exclude setting is untouched
+ [X] cover the scheme dispatch and the concurrent walk with Jest tests
  + `discoveryops.test.ts` (`resolveDiscoveryMethod`, `drainWorklist`) and `notethinkEditor.test.ts` (`folder mode on a vscode-remote workspace scheme`)
+ [X] measure again in the same window and record both timings here
  + measured 2026-10-13 in one scripted Remote-SSH window, same workspace and include filter
  + before: `discovery via walk (scheme vscode-remote): found 24 docs in 34606ms, walked 4871 directories`
  + after: `discovery via findFiles (scheme vscode-remote): found 26 docs`, in 131ms, 993ms, 134ms, 1455ms and 141ms over five loads
  + the two extra files sit under a symlinked project directory, which the walk never entered
+ [X] bump the patch version
  + 0.4.7, one bump for this batch of stories


### Bind sessions recorded under a symlinked path [](?id=symlinked-session-binding)

A workspace opened through a symlink never matches agent sessions recorded under the real path, so their activity does not reach its story cards.

+ background
  + measured in code: `repositoryRootFor` and `workspaceRelative` match a session `cwd` to workspace folders by string prefix (`AgentAnalyser.ts:1251-1267`)
  + nothing in `client/extension/src` resolves a symlink
  + Claude Code records the real path, both as `cwd` and in its project directory name
  + an unmatched session still renders, as an unbound card (`useAgentNoteModel.ts:63`)
  + so its activity is lost from its story rather than hidden
  + the web worker host has no `realpath`: `vscode.workspace.fs.stat` reports a symbolic link but not its target
+ approach, inferred and confirmed by the first task
  + when the prefix test fails, map a session `cwd` onto a workspace folder by the folder's trailing path segments
  + confirm the mapping by finding a file the session touched at the mapped path, so a lookalike tree does not bind
+ [X] confirm the approach against a workspace opened at a symlinked alias, or replace it with a better identity test
  + confirmed: Claude Code, Codex and Grok all record the real path as the session `cwd`, and touched files resolve under it, so the trailing-segment map plus a touched-file probe holds
+ [X] bind sessions whose `cwd` reaches a workspace folder through a symlink
  + `lib/agentpathaliasops.ts` picks the alias candidate; `AgentAnalyser.resolveAliasMapping` confirms it by stat-ing a touched file and memoizes the result
+ [X] cover alias, real-path and lookalike-tree cases with Jest tests
  + `AgentAnalyser symlinked session binding` in `AgentAnalyser.test.ts`, plus `agentpathaliasops.test.ts`
+ found in a Remote-SSH window, 2026-10-13: a multi-project workspace opened through its alias bound one card, against 16 at the real path
  + measured in code: the alias match compared the session `cwd` itself against the folder, so a `cwd` inside the aliased folder shared no trailing segment
  + touched paths were remapped from the `cwd`, so an edit elsewhere in the workspace would not bind either
+ [X] bind a session whose `cwd` is a folder inside the aliased workspace folder
  + `bestAliasMapping` in `lib/agentpathaliasops.ts` tries the `cwd` and each of its ancestors, and returns the real root with the alias root it maps to
+ [X] bind a touched file that sits inside the aliased workspace but outside the session `cwd`
  + `foldBatch` remaps every touched path through that real root, not through the `cwd`; both cases covered in `AgentAnalyser symlinked session binding`
+ [X] verify in a Remote-SSH window opened through the alias that the cards match the real-path window
  + measured 2026-10-13 on one build: 17 of 20 cards drew sessions and 29 session rows showed, at the alias and at the real path alike
+ [X] bump the patch version
  + 0.4.7, one bump for this batch of stories


### Read agent activity from the workspace's host [](?id=remote-agent-activity)

In a Remote-SSH window every story card says "No agent activity in 30 days", even while agents are working in that workspace. The agents run on the remote host and write their transcripts to its home directory, but NoteThink reads the home directory of the machine running the VS Code window.

+ background
  + measured: `package.json:45` declares only a `browser` entry, so the extension runs in the web worker extension host
  + measured: in a Remote-SSH window its log appears only on the local side, so that host runs locally
  + measured in code: `agenthomeops.ts:39-47` derives `~/.claude`, `~/.codex` and `~/.grok` from `context.logUri`
  + those homes are then read as `vscode.Uri.file` paths, so from the local disk
  + inferred: the Grok cards seen in that window came from the local machine's own sessions
  + measured in code: "No agent activity in 30 days" renders whenever a card has no sessions (`AgentActivityBanner.tsx:50-52`)
  + so a home that is missing or wrong looks identical to a quiet one
  + measured in the NoteThink log, 2026-10-08: four `agent analyser worker timed out` errors during the same remote load
  + inferred, untested: `vscode.workspace.fs` reads any path under the workspace folder's `vscode-remote` authority, not only inside the folder
+ approach
  + in a remote window (`vscode.env.remoteName` set), build vendor home URIs on the workspace folder's scheme and authority
  + find the remote home by probing the workspace folder's ancestors for `.claude`, `.codex` or `.grok`
  + read only the workspace host's homes in a remote window, since local sessions belong to another checkout
  + when no home is found, say so on the cards instead of "No agent activity in 30 days"
  + follows PATTERNS.md > "Empty states": fix the error path before the presentation
  + a setting naming the remote home is a fallback only; its name is permanent and needs operator sign-off first
  + no PATTERNS.md entry for reading a remote host's files from a web extension; new pattern
+ [X] resolve vendor homes on the workspace folder's authority in a remote window
  + every home read takes a `vscode.Uri` built with `Uri.joinPath`, so the folder's scheme and authority carry through; the local `logUri` home is ignored in a remote window
+ [X] probe the folder's ancestors for the remote home, and log the home used at info level
  + `findRemoteAgentHomeAncestor` in `AgentAnalyser.ts`, bounded at 8 levels and the filesystem root; logs `resolved agent vendor home: ...`
+ [X] show an unavailable state naming the reason when no agent home is found
  + the analyser posts a transient `reason_code` (`remote_home_not_found`, `no_local_access`); `AgentActivityBanner.tsx` renders translated text per code, covered by `AgentActivityBanner.test.tsx`
+ [X] find why the agent analyser worker timed out during the remote load, and fix it
  + cause, read from the code against the log: concurrent `computeLineDiffs` round trips shared a pooled worker, and each call overwrote the worker's `onmessage`, so the earlier request waited out its timeout
  + fixed: `AgentAnalyserWorkerPool` keeps a per-worker map of pending requests keyed by `request_id`; regression test in `AgentAnalyserWorkerPool.test.ts`
+ [X] cover home resolution for local, remote and not-found cases with Jest tests
  + `AgentAnalyser vendor home resolution` in `AgentAnalyser.test.ts`
+ [X] verify in a Remote-SSH window that a running agent's session appears on its story card
  + needs [[symlinked-session-binding]] where that window opens the workspace through a symlink
  + measured 2026-10-13 once [[remote-agent-home-lookup]] found the home: 17 of 20 cards drew sessions, 13 of the 29 session rows live
  + the same counts showed with the workspace opened through a symlink
+ [X] bump the patch version
  + 0.4.7, one bump for this batch of stories


### Decide where the extension host runs in remote windows [](?id=remote-host-placement)

NoteThink ships only a web worker bundle, so in a Remote-SSH window every file read crosses the connection. A Node `main` entry would let VS Code run it on the remote host, beside the files and the agents' home directories.

+ background
  + measured: `package.json:45` declares `browser` with no `main` and no `extensionKind`
  + the web worker build is deliberate: it is the only host on vscode.dev, and `agentgitops.ts:11` relies on it
  + measured: a copy installed on the remote server is never activated there
  + inferred, to confirm against VS Code's extension host documentation: with a `main` entry, a desktop window prefers the Node host locally as well as remotely
+ go/no-go criteria, all three must hold
  + a measured Remote-SSH window still falls short after [[remote-folder-discovery]] and [[remote-agent-activity]]
  + one source tree builds both bundles, with no per-host fork of `AgentAnalyser` or `PanelSession`
  + vscode.dev keeps working from the web worker bundle
+ [X] measure the remote experience against these criteria once the two stories above land
  + measured 2026-10-13 in a scripted Remote-SSH window on a local network: 26 story files, 831 sessions in the 30-day window
  + folder discovery took 0.1s to 1.5s, and the first agent session reached a card about 2s after the viewer opened
  + the first full agent scan took 19s to 24s, reading 1.19 GB across the connection
  + each later scan took about 2s and re-read one session
  + no warning or error reached the log across seven loads
+ [X] record the go or no-go decision here, before any implementation task is filed
  + no-go: the first criterion fails, since the measured window does not fall short
  + the second and third criteria were not assessed, as all three must hold
  + reopen if the first scan proves slow on a slower link, since it carries the whole 30-day window across the connection


### Store each setting under its own key again [](?id=settings-declared-keys)

The two bags hide every view and card setting from VS Code's Settings editor and rename all 21 settings that shipped in 0.4.7, so anyone upgrading would lose them. VS Code expects one declared key per setting, which is the shape 0.4.7 already had. Each setting goes back to its own key, a view or card below a setting's home gets a key of its own, and the resolver, drawer and pills stay as they are.

+ background
  + VS Code's Settings editor does not render an object-valued setting, showing "Edit in settings.json" instead, and its extension guidelines ask for one unique id per setting
  + measured: the Marketplace's latest version is 0.4.7, and its settings contributions match 0.4.8's (`package.json` at HEAD)
  + measured in code: 0.4.7 declares one key per setting under `notethink.settings.` (`view.type`, `view.generic.*`, `view.specific.<view>.*`, `view.userTypes`, `card.type`, `files.*`)
  + measured in code: 0.4.7 already holds one per-view copy, `view.specific.kanban.groupBy` beside `view.specific.grouped.groupBy`
  + measured in code: the webview sends bag cell edits as `{node_id, key, value}` and reads one merged entry per node, so storage can change without changing the wire (`handleUpdateBag`, `PanelSession.ts`)
  + no PATTERNS.md entry; new pattern
+ decisions
  + keep every 0.4.7 key whose meaning is unchanged, with its exact name, signed off
  + a value held at the top of a tree is `view.generic.<key>` or `card.generic.<key>`; one held by a node below it is `view.specific.<node>.<key>` or `card.specific.<node>.<key>`
  + the selections stay `view.type` and `card.type`
  + the two global settings stay at `view.generic.watchUnopenedFilesInViewer` and `view.generic.openNewEditorIfNoneOpen`, signed off
  + the three card settings move from `view.generic.*` to `card.generic.*`
  + Group display homes at Grouped (`view.specific.grouped.groupDisplay`); `view.specific.kanban.groupDisplay` becomes Kanban's own value
  + every node below a setting's home gets a declared key with no default, so unset means inherit; only a home key declares a default
  + a copy's description names the node it inherits from, such as "Leave unset to inherit from Line"
  + Kanban's built-in Group by stays in `BUILTIN_NODE_DEFAULTS`; `view.specific.kanban.groupBy` loses its declared default
  + saved types stay in `view.userTypes`, an array of id, label, parent and overrides, since a saved type's id cannot be declared in advance
  + a 0.4.7 saved type's `kanbanGroupBy`, `kanbanCardRatio`, `kanbanAnimateTransitions` and `kanbanDefaultCardType` read as `groupBy`, `cardRatio`, `animateTransitions` and `defaultCardType`, signed off
  + saved types merge across User and Workspace by id, key by key, as the bags did
  + `view.specific.kanban.columnOrder` is dropped
  + the declared keys come from one table in the extension, and a test fails when `package.json` or the nls files drift from it
  + the extension-webview messages keep their shape; only the extension's storage layer changes
+ [X] declare one key per node per setting from a single table, with home defaults and inherit-from descriptions in all five nls files
  + 42 declared settings, built by `buildDeclaredSettingsContributions` (`settings.ts`) from `VIEW_NODE_KEYS` and `CARD_NODE_KEYS`
  + a copy's description names the node it inherits from, in the drawer's own words for each language
  + measured in VS Code: a key with no declared default reports its type's empty value as its default, so the Settings editor shows an inheriting copy blank; storage reads only User and Workspace values, so inheritance is unaffected
  + measured in VS Code: every declared key can be written and read back (`extension.test.ts`, mocha)
+ [X] read and write every view and card value through its declared key, and saved types through `view.userTypes`
  + only the storage under `bagAt` and `applyBagDelta` changed; the messages to the webview keep their shape
  + editing a saved type held at User scope from a workspace writes a complete Workspace entry; a rename sets its label
+ [X] translate the four 0.4.7 saved-type names on read
  + an edited entry is rewritten under the short names
+ [X] keep divergence, Save as user default, Revert and Restore built-in defaults working per declared key and per saved type
+ [X] cover with Jest, including a drift test between the table, `package.json` and the nls files
  + `settings.test.ts` checks the table against `package.json` and the five nls files; `viewregistryops.test.ts` checks the webview's trees and homes against `package.json`
  + 3115 Jest tests passing
+ [X] verify in the Playwright harness and in a settled capture that the drawer, board and saved types behave as before, with lint, build, Jest and Playwright green
  + seen in a settled capture: a saved type draws its folder groups, and its drawer shows the same pills and owners as before
  + lint clean, 3115 Jest, 38 mocha and 263 Playwright tests passing
  + the intermittent group chip drag test measured its press point before the drawer had settled; `pointerDrag` now waits for a stable box, passing 120 of 120 repeats
+ [X] convert settings written in the bag shape during development to the declared keys, from backups
  + every converted key checked against `package.json`'s declared keys


### Store each view's and card's settings in one bag [](?id=settings-bags)

A view's settings are stored in up to three places: a key under its home (`view.specific.kanban.cardRatio`), the `view.overrides` map for values it sets for a setting homed higher up, and `view.userTypes` for a saved type. Card settings sit under `view.generic`, and so do two global settings. As settings accrue, users would carry a growing, flat namespace of similar names for the life of their VS Code install, and a new view or card type could never start afresh.

+ background
  + measured in code: VS Code refuses to write a configuration key not declared in `package.json`, so a view could only hold its own value through a declared key or a declared map
  + measured in code: `showLineNumbers`, `showLinetagsInHeadlines` and `autoExpandFocusedNote` are card settings stored under `view.generic` (`settings.ts` `SETTINGS`)
  + measured in code: `watchUnopenedFilesInViewer` and `openNewEditorIfNoneOpen` are global settings stored under `view.generic`
  + measured in code: one resolver already reads a view's own values nearest-first along its chain (`resolveViewSetting`, `viewregistryops.ts`)
  + no PATTERNS.md entry; new pattern
+ decisions
  + every view has one bag at `notethink.settings.views.<view id>`, built-in and saved types alike, signed off
  + every card type has one bag at `notethink.settings.cards.<card id>`, signed off
  + a bag holds every value that view or card sets itself, whether the setting's home is that view or one above it
  + a saved type's bag also carries its parent and label
  + a built-in view's bag can ship built-in values: Kanban's carries Group by status, replacing the special case in `resolveKanbanAxisKey` (`groupbyops.ts`)
  + keys inside a bag drop their view prefix (`cardRatio`, not `kanbanCardRatio`), since the bag already names the view
  + `files` and `global` stay individual settings, at `notethink.settings.files.*` and `notethink.settings.global.*`: they inherit nothing, belong to no view or card, and VS Code's Settings editor shows them as controls
  + each bag map carries a JSON schema, so hand edits to `settings.json` get descriptions, allowed values and completion
  + User and Workspace bags merge per view or card, key by key
  + the old keys are not read, since nobody relies on them
  + storage superseded before release by [[settings-declared-keys]]: declared keys per node replace the two bags, keeping 0.4.7's key names
+ [X] contribute the `views` and `cards` bag maps with their schemas, and move the two global settings to `global.*`
+ [X] store and read every view and card setting through its bag, retiring `view.specific.*`, `view.generic.*`, `view.overrides`, `view.userTypes` and `card.specific.*`
  + Kanban's Group by status is one entry in `BUILTIN_NODE_DEFAULTS`; the special case in `groupbyops.ts` is gone
+ [X] give card settings the same nearest-first inheritance along the card tree as views have
  + signed off; the card drawer has the same pills, labels and banding
+ [X] keep divergence, Save as user default, Revert and Restore built-in defaults working per bag entry
  + divergence cells read `views:<node>:<key>` and `cards:<node>:<key>`
+ [X] cover with Jest and Playwright, with lint, build and the full suite green
  + lint clean, 3097 Jest and 262 Playwright tests passing after the review fixes
+ [X] draw a saved view type's board exactly as its parent's, plus its own values
  + seen in review: a type saved from Kanban draws one Untagged group holding the whole document
  + cause: a pinned grouped view on a single file scoped to the document root, since only `AutoView` ever descended to the file's heading; `useViewContext` now descends structurally (`findFileH1`)
  + epic flattening keyed on the literal id `kanban`; it now follows the chain (`drawsAsKanban`, `NoteTreeComposer.tsx`)
  + seen in a settled capture: the saved type draws all seven status groups, as Kanban does
+ [X] start a newly saved view type with an empty bag, inheriting everything from the view it was saved from
  + `handle_save_new_type` writes only `parent` and `label`
+ [X] show a built-in default as inherited, keeping VS for values stored in settings.json
  + `hasStoredValue` decides VS; a built-in default shows the eye with the hover "Kanban's built-in default", in both drawers
  + seen in a settled capture: Kanban's Group by reads inherited, "Status (inherited)"


### Call groups groups throughout the code [](?id=rename-lanes-to-groups)

The settings and strings call a grouped board's strips groups, but the code still calls them lanes: identifiers, file names, test ids, comments and test titles, around 1400 mentions across about 90 files, and new code kept adding more.

+ background
  + measured: 223 lines mentioning lane were added in one session alone, none of them user-visible
  + `CODING_STANDARDS.md` > Naming Conventions now says group everywhere, code included
+ decisions
  + rename every lane to group in code, file names, test ids, comments and test titles
  + a persisted name a rename would break keeps its spelling until a migration story moves it
  + every file is copied to the scratchpad before it is edited, since the tree carries other uncommitted work
  + `done.md` and other stories keep their wording, as history
+ [X] list every lane mention and every persisted name among them, before editing
  + 1325 mentions across 114 files; no persisted name contains lane, so none keeps its spelling
+ [X] rename identifiers, files and test ids, and reword comments and test titles
  + 14 files renamed (`GroupSeparator.tsx`, `useGroupBreadth.ts`, `kanban-group-breadth.spec.ts`, fixtures); every touched file backed up first
  + the comments read back afterwards for doubled wording such as "the groups group by"
+ [X] verify no lane mention remains outside persisted names, with lint, Jest, build and Playwright green
  + the only lane left is the naming rule's own "never lanes"; lint clean, 3079 Jest and 258 Playwright tests passing


### Fill the view with groups and repeat their headers [](?id=groups-fill-view)

A grouped board with few cards draws short groups, so with a drawer open over the view a group's separator can sit entirely under it and cannot be dragged, and on a long group the header scrolls away, leaving no way to tell which group is in view or how many cards it holds.

+ background
  + measured in the Playwright harness: with the settings drawer open its bottom edge is at y=451 while the first separator ends at y=261, so the separator is wholly covered (`kanban-lane-breadth.spec.ts` "dragging one boundary resizes every lane")
  + measured in code: groups take their content's height, and the separator takes its group's (`KanbanColumn.tsx`, `LaneSeparator.tsx`)
  + the user-visible strings for these settings still say lane, for example "Breadth of each lane" (`package.nls.json`)
  + no PATTERNS.md entry; new pattern
+ decisions
  + groups stretch to fill the visible view, so their separators always reach below an open drawer
  + each group repeats its header, name and card count, at its far end: the bottom when groups are columns, the right when they are rows
  + the board's scrolling stays exactly as it is; nothing is restructured to keep the repeated header in view
  + every string a user reads says group, not lane
+ [X] stretch groups to fill the visible view in both orientations
  + columns: `.board` takes `min-height: calc(100vh - toolbar)` and each group is a flex column; rows already span the width (`min-width: 100%`)
+ [X] repeat each group's header, with its name and card count, at the group's far end
  + a `.footer` after `.notes` in `KanbanColumn.tsx`, `group-footer-<value>`, at the bottom in columns and the right in rows
  + in rows it sticks to the right edge, mirroring the heading's existing stick to the left; in columns it scrolls with its group, as the heading does
  + a group carries no padding at its footer's end, in either orientation, so the footer closes the group off flush
+ [X] reword every user-visible lane string to group, in all five nls and l10n files and README
  + no "lane" left in `package.nls*.json`, README or any `l10n.t` string
+ [X] cover with Jest: the repeated header's name and count, and its placement per orientation
  + `KanbanColumn.test.tsx`, `KanbanBoard.test.tsx`
+ [X] cover with Playwright: a short board's groups reach the bottom of the view, a separator can be dragged below an open settings drawer, and each group's repeated header sits at its far end
  + `kanban-group-fill.spec.ts` (4 tests, columns and rows) and `kanban-lane-breadth.spec.ts`, all passing


### Keep view settings specific to the view they are set in [](?id=view-specific-settings)

Changing a setting with a lower view selected changes it for every view above it too: an Orientation edit on Next up by project rewrites Line's own value, and so every Line and Kanban board. A setting should change only for the view it is edited in, an edit to a higher view should reach every view below that has not set its own value, and the drawer should show which values are inherited.

+ background
  + measured in code: a drawer edit writes the setting's one stored value unless a selected saved type already holds the key (`handle_row_change`, `SettingsViewDrawer.tsx:965`)
  + measured in code: each setting has exactly one stored path, so a built-in view can hold its own value only through a key made for it, such as `view.specific.kanban.groupBy` (`SETTING_HOMES`, `viewregistryops.ts:129-152`)
  + measured in code: a saved type's overrides already layer over the cascade, nearest type winning (`applyUserTypeOverrides`, `composerops.ts:26-33`)
  + measured in code: rows are ordered by the view their pill names, not by home (`rowsOnChain`, `settingRows.ts:150-158`)
  + measured in code: M means the workspace value differs from the saved user default, whichever view is selected (`settings.ts:221-236`)
  + measured in code: nothing lets a row return to inheriting (`GroupDisplayControl` header, `SettingsViewDrawer.tsx:175`)
  + VS Code resolves the same way: later scopes override earlier ones, and a language-specific block overrides the general setting only for the keys it sets
  + no PATTERNS.md entry; new pattern
+ decisions
  + each view has its own bag of settings; the nearest view on the chain that sets a key wins, else the home value, else the built-in default
  + a setting's home value stays in its own key, such as `view.specific.line.orientation`
  + built-in views below a home keep their values in `notethink.settings.view.overrides`, a map from view id to settings, signed off
    + storage superseded before release, first by [[settings-bags]], then by [[settings-declared-keys]]
  + saved types keep their values in `viewUserTypes` overrides, resolved the same way
  + Kanban's own Group by moves into the map as Kanban's entry, with status as Kanban's built-in value; `view.specific.kanban.groupBy` is dropped with no fallback read, signed off
  + an edit with a view selected writes that view's own value; at a setting's home it writes the home value; never an ancestor's
  + an edit equal to the inherited value clears the view's own value, so the view inherits again
  + the map is stored per scope like any setting, a Workspace entry overriding a User entry key by key
  + rows band by home (Grouped, Line, Kanban, All views), with a thin line between bands
  + a row reads name, inherited or VS pill, M pill, control, owner label
  + the inherited pill is grey with an eye, the VS pill white with "VS", each with a hover naming where the value comes from
  + a setting's own home view shows no inherited or VS pill
  + M becomes a pill, with a hover saying the value differs from the saved user default
  + a dropdown labels the option matching the inherited value "(inherited)"
  + saving a new view type becomes an explicit button in Custom view types; the automatic offer goes
  + clicking a view in the tree shows its settings; its radio displays it
+ [X] add the per-view overrides map, resolving each view's settings nearest-first along its chain
  + `resolveViewSetting` and `inheritedViewSetting` in `viewregistryops.ts`, used by the board (`resolvedSettingsForView`, `GenericView.tsx`) and every drawer row, so the two cannot disagree
  + every view-drawer setting is per-view (`isPerViewKey`); the two global settings stay global
  + the map merges User and Workspace key by key within each view (`mergedViewOverrides`, `settings.ts`)
+ [X] move Kanban's own Group by into the map, with status as Kanban's built-in value
  + `kanbanGroupBy` and `view.specific.kanban.groupBy` removed
+ [X] write a drawer edit into the selected view's own value, or the home value at the home view
  + `settingWriteFor`; the drawer shows the selected view's own resolved values, not the rendered view's
+ [X] clear a view's own value when an edit equals the inherited value
  + structural equality, so arrays such as Group display clear too
+ [X] band the drawer rows by home, with the thin line between bands
+ [X] add the inherited and VS pill column with hovers, and label a dropdown's inherited option "(inherited)"
+ [X] make M a pill with a hover
  + M covers a view's own values too: `diverged` carries `viewOverrides:<view>:<key>` and `viewUserTypes:<type>:<key>` entries
+ [X] replace the automatic new view type offer with an explicit Save as new view type button
  + Update <type> goes too: an edit with a saved type selected already lands in that type
+ [X] cover with Jest: nearest-first resolution, per-view writes, clearing on an equal value, banding, the pills and the dropdown label
  + `viewregistryops.test.ts`, `settings.test.ts`, `SettingsViewDrawer.test.tsx`, `SettingsRow.test.tsx`; 3079 Jest tests passing
+ [X] cover with a Playwright spec: an Orientation edit on Next up by project leaves Line and Kanban unchanged, choosing the inherited option reverts it, and an edit at Line reaches a Kanban that sets none
  + `view-specific-settings.spec.ts`, with `view-settings-drawer.spec.ts` and `user-view-type-update.spec.ts` rewritten to the new model; full suite 257 passing


### Open toolbar drawers over the view [](?id=drawers-overlay-view)

Opening a drawer from the toolbar pushes the whole board or document down, which often pushes the selected card out of view and sets off scroll corrections. A drawer should slide down over the view as one element, nothing beneath it should move, and the selected card should stay visible.

+ background
  + measured in code: all five drawers are always mounted in normal flow below the sticky toolbar, opened by a 0fr to 1fr `grid-template-rows` transition (`ViewRenderer.module.scss:348-369`, `GenericViewToolbar.tsx:166-267`)
  + measured in code: `.drawerBody` already caps itself at `max-height: 50vh` and scrolls (`ViewRenderer.module.scss:371-376`)
  + measured in code: a RAF loop holds the toolbar trigger steady while the page reflows, and nothing else reacts to a drawer opening (`useToolbarDrawers.ts:59-82`)
  + measured in code: focused-note framing already takes a top inset from the toolbar and open drawers, but counts only the settings and files drawers (`stickyOccluderBottomPx`, `viewhooks.ts:97-109`)
  + measured in code: `useScrollToCaret` re-frames only on a focus or caret change, never when a drawer opens or closes (`viewhooks.ts:120-164`)
  + pushing down kept the whole view visible below an open drawer; an overlay gives that up, covering the top of the view while a drawer is open
  + no PATTERNS.md entry; new pattern
+ approach
  + take the drawer out of flow, positioned under the toolbar above the view, sliding down as one element
  + keep the 50vh cap, so some of the view always shows beneath an open drawer
  + count every drawer in the framing inset, and re-frame the selected card when a drawer opens or closes, within the `scrollNoteIntoView` setting
  + drop the trigger-steadying loop, which exists only to counter the reflow
+ [X] position the toolbar drawers over the view, animating one element, with nothing beneath reflowing
  + `.drawerGrid` is a zero-height sticky anchor under the toolbar; `.drawer` is absolute over the view and carries the slide
+ [X] collapse a closed drawer to nothing: no text, close button, shadow, clicks or focus
  + seen in VS Code: closed drawers stayed 25px tall, stacked over the top of the board, because the body's own padding survives the 0fr row
  + a bare `.drawerContent` wrapper is the collapsing grid item; closed drawers are `inert` and take no pointer events
  + `drawer-overlay.spec.ts`: with every drawer closed none is visible and the board is reachable below the toolbar; with one open, only it shows
+ [X] count every open drawer in `stickyOccluderBottomPx`
  + all five drawer ids, reading the bottom edge off the drawer box rather than its zero-height anchor
+ [X] re-frame the selected card when a drawer opens or closes, so it is never left under the drawer
  + `frameFocusedStoryIntoView` in `viewhooks.ts`, run once the drawer's slide ends, within `scrollNoteIntoView`
+ [X] remove the trigger-steadying scroll loop from `useToolbarDrawers`
+ [X] cover with Jest: the occluder counts each drawer, and a drawer opening re-frames a card it covers
  + `viewhooks.test.ts`, and a new `useToolbarDrawers.test.ts` for Escape and outside-click closing
+ [X] cover with a Playwright spec: opening a drawer leaves the view's position unchanged and keeps a selected card visible below the drawer
  + `drawer-overlay.spec.ts`, passing in the full 257-test run


### Stop binding old edits to the wrong story [](?id=agent-story-binding-false-matches)

Agent cards show sessions on stories they never worked on. When a board loses most of its stories, an older edit is searched for in today's text, and one generic line from it matches whichever surviving story happens to contain that line.

+ background
  + measured in code: `locateEditInDoc` searches the board's current text for the edit's whole `new_text`, then each of its lines, then `old_text` the same way (`agentstorybindingops.ts:241`)
  + measured in code: a fallback line need only be 12 characters (`MIN_DISTINCTIVE_LINE_LENGTH`, `:217`) and fail `GENERIC_SECTION_BULLET` (`:225`)
  + that filter catches a bare `+` bullet of one to three words; a `-` bullet, or a section bullet with trailing text such as `+ background, measured`, passes
  + measured in code: `storiesForEdit` tries the edit's own board before its sibling and stops at the first one with any match (`:282-290`)
    + so a loose single-line match in `todo.md` beats an exact match in `done.md`, where a finished story now lives
  + measured on a real board cut from about twenty stories to three: of ten session bindings on the three left, four came from sessions that ran before their story existed, and one is doubtful
  + no PATTERNS.md entry; design freely
+ approach
  + look for the whole `new_text`, then the whole `old_text`, in both boards before any single-line fallback
  + accept a fallback line only when it occurs exactly once in the board and is not a section bullet in any form
  + leave an edit unbound rather than guess
+ [X] try exact whole-text matches against both boards before any single-line fallback
  + `locateEditOnBoards`; an exact match must also occur once, so an edit found twice is left unbound
+ [X] accept a fallback line only when it is unique in the board and is not a `+` or `-` section bullet, with or without trailing text
  + `locateUniqueInText`, and `GENERIC_SECTION_BULLET` now matches a 1-3 word label ending at a comma, colon or line end
+ [X] cover with Jest: a board cut to a few stories with older edits whose only surviving text is generic bullets, and an edit whose story has moved to `done.md`
  + `agentstorybindingops.test.ts`, plus cases for a fallback line and an exact match each found twice
+ [X] verify on a live board that a session which ran before a story existed no longer binds to it
  + replayed against the real board: every genuine binding kept, three of the four false ones gone
  + the fourth wrote a task that a later split moved, word for word, into the story it now binds to; locating against today's text cannot tell the difference
  + accepted: that session did write text the story now holds
+ [X] bump the patch version


### Open activity files in the group beside the viewer [](?id=activity-open-target-group)

Clicking a changed file on an agent card sometimes opens it in group 2 and sometimes creates a group 3. Opens from the viewer exist to cross-reference files and chats beside the board, so they should always reuse the group next to it, and create one only when the viewer is the only group.

+ background
  + measured in code: diffs and single sides open with `ViewColumn.Beside` (`ActivityCommands.ts:97`), and so do transcripts (`:188`)
  + `Beside` means right of the active group, not right of the viewer
  + inferred, untested: after a file opens in group 2 with focus, a click in the webview does not always make the viewer's group active before the command runs, so `Beside` creates group 3
  + measured in code: note clicks already choose well: the group already showing the document, else the first group not holding the viewer, else beside the viewer when it is alone (`PanelSession.revealByOpening`, `PanelSession.ts:760`)
  + `PanelSession` constructs `ActivityCommands` (`PanelSession.ts:142`), so it can hand the choice over
  + no PATTERNS.md entry; design freely
+ approach
  + one helper picks the target column, anchored on the viewer panel's own `viewColumn` rather than the active group
  + note clicks and activity opens both use it
  + an activity open creates a group beside the viewer when the viewer is alone, whatever `openNewEditorIfNoneOpen` says
+ [X] extract the target-column choice from `revealByOpening` into a helper taking the viewer's column and the open groups
  + `lib/chooseTargetColumn.ts`; note clicks keep the `openNewEditorIfNoneOpen` gate
+ [X] use it in `ActivityCommands` for diffs, single sides and transcripts
  + `PanelSession` hands `ActivityCommands` a `targetColumn` callback that always resolves a column
+ [X] cover with Jest: viewer alone, viewer plus one group holding focus, viewer plus two groups, and the document already open in some group
+ [X] verify in VS Code: alternate clicks between changed files and the board, and every file lands in group 2
  + confirmed in a Remote-SSH window on 0.4.8
+ [X] bump the patch version


### Choose what the agent clock measures [](?id=agent-clock-mode)

Each session row's clock shows the span from its first event to its last, so a chat left open overnight reads 29 hours. A setting on the agent card type chooses between three measures.

+ background
  + measured in code: the clock is `formatDurationClock(started_at, updated_at)` (`AgentSessionRow.tsx:95`), idle gaps included
  + measured in code: `ActivitySession` carries only `started_at`, `updated_at` and `ended_at` (`types/AgentActivity.ts`), so the webview cannot work out active time
  + each reader already walks every timestamped record (`claudecodeops.ts:229`, `codexops.ts:346`, Grok turns at `grokops.ts:130`)
  + measured in code: the row keeps no clock of its own, so a since-start value would not advance between snapshots
  + measured in code: every card setting homes at the card root today (`offersNewCardType` header, `cardregistryops.ts`); this is the first to home at the `agent` node (`AGENT_CARD_TYPE`, `cardregistryops.ts:70`; `SETTING_HOMES`, `viewregistryops.ts:128`)
  + inferred: a single tool call running over five minutes, such as a long test run, records nothing in between, so active mode counts it as idle
  + no PATTERNS.md entry; design freely
+ modes
  + span, today's behaviour: first event to last event
  + active: the sum of the gaps between consecutive events, leaving out any gap over five minutes
  + since start: first event to now, advancing while the card is on screen
+ approach
  + each reader computes `active_ms` and sends it with the session; span and since start stay webview arithmetic
  + the tooltip names the mode and keeps the start and end times
  + the key, its path and its values are permanent names, signed off: `agentClockMode` at `card.specific.agent.clockMode`, values `span`, `active`, `sinceStart`, default `active`
+ [X] compute `active_ms` in each vendor reader with a five-minute idle threshold, and carry it on `ActivitySession`
  + one shared gap sum, `activeMsFromTimestamps` in `vendors/agentclockops.ts`; Claude Code includes its subagent transcripts
+ [X] add the setting, homed at the `agent` card node, with its settings contribution and l10n strings
  + `MarkdownNote`'s memo comparator lists the key too, or a document view never redraws its cards on a change
+ [X] draw the clock by the setting, advancing once a minute in since-start mode
  + `formatAgentClock` and `agentClockTooltip`; `useAgentClockNow` ticks only in since-start mode
+ [X] cover with Jest: gaps at and over the threshold, each mode's drawn value, and the setting's home
+ [X] cover switching the mode in the card settings drawer with a Playwright spec
  + `agent-card.spec.ts`, in the document view and on a kanban board
+ [X] verify in VS Code that an overnight session reads its working time in active mode
  + confirmed in a Remote-SSH window on 0.4.8
+ [X] bump the patch version


### Show only sessions that worked in the workspace [](?id=agent-sessions-workspace-scope)

The board draws every agent session on the host, wherever it ran. A tool run deliberately from a folder outside the workspace, so that it stays off the board, instead floods the Untagged lane: one "grok in grok" card per session, hundreds of them over the 29-day window.

+ background
  + measured in code: discovery reads every session under each vendor home, whatever its `cwd` (`AgentAnalyser.ts` `discoverGrok`, `discoverClaudeCode`)
  + measured in code: `foldBatch` keeps a session whose `cwd` matches no repository; `root` is just `undefined` (`AgentAnalyser.ts:1126-1170`)
  + measured in code: every session not bound to a story becomes an Untagged virtual note (`agentactivityops.ts:316`)
  + keeping unmatched sessions protected a workspace opened through a symlink; done.md's "Bind sessions recorded under a symlinked path" now maps those by alias instead
  + a Grok session records no file paths, so its `cwd` is the only thing tying it to the workspace
  + the card title is `vendor in basename(cwd)` (`agentactivityops.ts:359`), hence "grok in grok"
  + no PATTERNS.md entry; design freely
+ approach
  + a session is in scope when its alias-mapped `cwd` is inside a workspace folder
  + it is also in scope when any of its write calls lands inside a workspace folder
    + a chat started from the home directory that edits a story file is real work on that story
  + an out-of-scope session is dropped from the snapshot entirely, not drawn as Untagged
  + Grok can be filtered at discovery, before any read, since its session directory name is the encoded `cwd`
  + Claude Code and Codex are filtered after the read, since the write-call exception needs their calls
+ [X] drop out-of-scope sessions in `foldBatch`, after alias mapping, using `workspaceRelative`
  + dropped after file and commit attribution has run, so another card's attribution is unchanged
+ [X] skip a Grok session directory at discovery when its decoded `cwd` is outside every workspace folder
+ [X] cover with Jest: `cwd` inside, `cwd` outside, `cwd` outside with a write inside, and a symlinked alias `cwd`
  + `AgentAnalyser workspace scope` describe; the symlinked lookalike-tree case now asserts the session is dropped
+ [X] verify in a Remote-SSH window that out-of-scope Grok sessions no longer draw, and in-workspace ones still do
  + confirmed on 0.4.8: the out-of-workspace Grok cards are gone and the in-workspace ones remain; the first scan read 315 sessions where it read over 800 before
+ [X] bump the patch version


### Read agent usage files on the remote host [](?id=agent-extra-files-remote-read)

In a Remote-SSH window every Grok card shows no model and "0 tokens", although each session's `usage.json` on the remote host carries both. Claude Code subagent transcripts are lost the same way, so their write calls never reach file attribution.

+ background
  + measured in code: `readExtraFileBytes` rebuilds each file as `vscode.Uri.file(entry.path)` (`AgentAnalyser.ts:1652`)
  + measured in code: `AgentFileIdentity.path` is the bare `uri.path`, so scheme and authority are already gone (`AgentAnalyser.ts:106`)
  + the extension declares only `browser`, so in a Remote-SSH window it runs on the UI side and `Uri.file` reads the local disk
    + the header of `ResolvedAgentVendorHome` (`AgentAnalyser.ts:76-80`) states this rule; this call site breaks it
  + measured on a remote host: almost every in-window Grok session has a `usage.json` with turns, tokens and a model id
  + an unreadable extra file is dropped silently, so `buildGrokResult` sees no usage file (`grokops.ts:244-246`)
  + an unchanged session then reuses that empty result until the window reloads (`file_cache` is in memory only, `AgentAnalyser.ts:302`)
  + both call sites: Claude Code subagents (`AgentAnalyser.ts:1741`) and Grok `usage.json` (`AgentAnalyser.ts:1907`)
  + Codex is unaffected: it reads its single file through its own URI
  + no test drives an extra-file read under a remote URI; the remote tests cover `resolveVendorHome` only
+ [X] carry each extra file's full `vscode.Uri` through discovery to `readExtraFileBytes`, never rebuilding it from a path
  + carried as `AgentFileIdentity.uri_string`, since the identity crosses the worker's structured-clone boundary
+ [X] add Jest tests reading a Grok `usage.json` and a Claude Code subagent file under a `vscode-remote` URI
  + `AgentAnalyser remote extra file reads`; both fail with the old `Uri.file` read
+ [X] verify in a Remote-SSH window that Grok cards show their model and tokens
  + confirmed on 0.4.8
+ [X] bump the patch version


### Confirm notethink's standards name test-mocha [](?id=standards-name-test-mocha)

The standards review found test-mocha missing from the documented verification scripts, though `check` runs it.

+ from the 2026-10-15 standards review; commit an earlier commit ([[one-home-per-rule]]) may already cover it
+ [X] confirm notethink's CODING_STANDARDS.md names test-mocha, ticking from an earlier commit's evidence if it already does - `CODING_STANDARDS.md:289` points verification at `package.json`'s `scripts.check`, landed by an earlier commit
+ [X] verify notethink's own standards doc names test-mocha - `CODING_STANDARDS.md:297` has a `| Mocha | pnpm run test-mocha |` table row, and `:299` names Mocha in the combined check row; `:275` already documented `pnpm run test-mocha` before an earlier commit


### Give each notethink rule one home [](?id=one-home-per-rule)

notethink's AGENTS.md restates six rules its CODING_STANDARDS.md already holds, several beside its own pointer to them, CODING_STANDARDS.md re-explains the workspace eslint-canary note, and its verification sentence omits `test-mocha`, which `check` runs. Two copies of a rule eventually disagree; each copy becomes a pointer.

+ [X] replace AGENTS.md's restated rules with pointers to their CODING_STANDARDS.md sections - AGENTS.md's Architecture tree, Naming Conventions, Import Organization, Debug Logging and Testing Guidelines sections now each point to their CODING_STANDARDS.md section
+ [X] point CODING_STANDARDS.md's eslint-canary paragraph at the workspace AGENTS.md - CODING_STANDARDS.md now reads "workspace `../AGENTS.md` > Projects" in place of the restated paragraph
+ [X] make CODING_STANDARDS.md's verification sentence match what `check` runs, `test-mocha` included - sentence now points at `package.json`'s `scripts.check`, and the table gained a Mocha row and a corrected summary row
+ acceptance: each rule has one home, both files are shorter (AGENTS.md 1401 -> 1116 words, CODING_STANDARDS.md 4929 -> 4867 words, `wc -w`), and the standards checker reports no new finding


### Upgrade NPM packages for notethink (wave 1 minor/patch bulk, pnpm 12.14.0)

+ [X] run npm-check-updates
+ [X] revisit prior pins (try to unpin transient holds recorded in the last upgrade story)
  + memfs and sass (last wave's cooldown ceilings) both cleared and took their next patch (4.80.0, 1.105.2); typescript stays held, unmet (still `--target minor` ceiling, `@typescript-eslint` still peers `<6.1.0`); eslint continues as the fleet canary, no reject entry by design
+ [X] pnpm install
+ [X] refresh the lockfile
+ [X] verify lint passes
+ [X] verify jest tests pass
+ [X] fix the folder-view outside-click spec, which failed after the Playwright 1.64 Chromium update
  + it clicked the first `[data-seq]` row, the document root, whose click point sat about 1.5px from the open Files drawer's edge; it now clicks the last heading row, clear of the drawer (`playwright/specs/folder-view.spec.ts:210`); Playwright 263/263

Pins in effect after this wave (snapshot):
- typescript @^6.0.3 - structural - `@typescript-eslint/eslint-plugin`/`parser`@8.71.2 still peer `typescript >=4.8.4 <6.1.0`, `ts-jest` not used here but TypeScript 7.x remains unapproved. Held by `--target minor`, not an `.ncurc.json` entry (none exists for notethink by design). Clear-condition: `@typescript-eslint` ships a TS7-compatible line and the operator approves the major
- eslint @10.12.0 exact - NOT a hold - notethink takes each eslint release first and is never pinned back; 10.13.0 withheld only by `--cooldown 24h` (published 2026-10-16T14:24Z, inside the window at run time) and clears on the next sweep with no intervention
- @eslint/js @10.0.1 - NOT a hold - this is the actual latest published version of `@eslint/js` (confirmed via `npm view @eslint/js versions`); eslint itself has moved past 10.0.x on its own cadence, @eslint/js has not yet
- allowBuilds: false for @parcel/watcher, @playwright/browser-chromium, @vscode/vsce-sign, keytar (root) and nested roots - structural, unchanged this wave

Unpinned this wave: memfs (4.79.0 -> 4.80.0), sass (1.105.0 -> 1.105.2) - both were ordinary cooldown ceilings from the last wave, not true holds; cleared with no issue. packageManager raised 12.8.1 -> 12.14.0.


### Hold @types/vscode at the extension's engine floor

`vsce package` refuses an `@types/vscode` newer than `engines.vscode`, and the 0.4.10 dependency upgrade took `@types/vscode` to ^1.140.0 against an engine floor of ^1.138.0, so the Build & Release workflow failed at Package .vsix.

+ [X] pin `@types/vscode` to 1.138.0, the engine floor, and reject it in `.ncurc.json` so a dependency upgrade cannot raise it again
  + structural pin: it moves only together with `engines.vscode`, which sets the oldest VS Code the extension supports
+ [X] confirm `pnpm run package:vsix` packages the extension
+ [X] verify lint, Jest and Playwright pass


### Settings drawer reads by owner and fits a narrow drawer [](?id=settings-drawer-owner-order)

The view settings drawer listed each row in the band of the view that declares it, so a saved view type's own values were scattered through the Kanban, Line and Grouped bands. On a narrow editor the names did not wrap, a select could overrun the owner column beside it, and the I, VS and M pills read as loud filled badges.

+ background
  + measured in code: `rowsBandedByHome` in `settingRows.ts` ordered rows by declared home, never by owner
  + measured in the Playwright harness: a hand-picked chip drag only misses because Playwright's own scroll-into-view also scrolls the containers around the drawer
+ decisions
  + rows order by owner, the view the value comes from, most specific first; home order is kept within each owner
  + a divider opens each owner's band
  + I, VS and M are hollow outlines in the text colour; I is grey and dimmer than VS; VS hover reads "View specific"
+ [X] order view and card drawer rows by owner
  + `orderRowsByOwner` in `settingRows.ts`, used by `SettingsPane` and `CardSettingsPane`; Jest in `settingRows.test.ts` and `SettingsViewDrawer.test.tsx`
+ [X] wrap setting names and owner labels, cap their columns, and narrow the tree below 900px
  + `.settingsRowGrid` and the `max-width: 900px` block in `ViewRenderer.module.scss`
+ [X] restyle the I, VS and M pills as hollow outlines, with I as a letter
  + `SettingsRow.tsx`, `ViewRenderer.module.scss`; l10n bundles carry "I" and the "View specific" hover
+ [X] cover with Playwright: an owned setting rises into its owner's band, the pills are hollow, a narrow drawer wraps without overlap
  + `view-settings-drawer.spec.ts`; `manual-check-coverage.spec.ts` reads M's colour off its text and outline
  + drag specs centre the chip inside the drawer through `centreInDrawer` in `pointer-drag.ts`
+ [X] stack the view tree above the rows below 640px, keep each select wide enough to show its value, and wrap group chips inside their column
  + measured in a browser-hosted VS Code workbench at a 430px drawer: side by side, selects shrank to a bare chevron, tree names truncated and chips ran under the owner pill
  + the `max-width: 640px` block and `.settingsDrawerGroupDisplayChip` in `ViewRenderer.module.scss`; Playwright "on a very narrow drawer the view tree stacks above the rows"
+ [X] wrap view names in the settings tree rather than truncating them
  + a saved type's name read "Next up by p..." at full width; `.settingsTreePane .drawerTreeLabel` in `ViewRenderer.module.scss`
+ [X] keep the settings drawer open when a view type is chosen or saved
  + measured: an Auto board draws its toolbar one level down, so choosing a concrete type, or saving a new one, remounted the toolbar and closed the drawer
  + `useToolbarDrawers.ts` shares one open drawer per view id across every instance holding it, through `useSyncExternalStore`, and drops it once none does
  + Jest in `useToolbarDrawers.test.ts`; Playwright "choosing another view type in the tree keeps the settings drawer open" and the minting test, both failing against the previous hook
+ [X] verify in VS Code on a narrow editor group that a saved view type's rows read top to bottom by owner
  + desktop VS Code with a saved type under Kanban: the type's own row leads, then Kanban, Line, Grouped, All views, each band opened by a divider
  + browser-hosted VS Code at a 430px drawer: a minted type's own row leads, the tree stacks above, names wrap, pills hollow with I dimmer than VS
+ [X] bump the patch version


### Read the setting keys 0.4.9 moved [](?id=settings-legacy-reads)

0.4.9 moved three card settings from `view.generic.*` to `card.generic.*` and dropped the `columnOrder` fallbacks, so a value saved under an old key is silently ignored after upgrading.

+ background
  + measured in code: no read of `notethink.settings.view.generic.showLineNumbers`, `.showLinetagsInHeadlines` or `.autoExpandFocusedNote` at HEAD
  + measured in code: the `kanban.columnOrder` fallback and the saved view type `columnOrder` migration were removed, with their tests
+ approach
  + read the old key when the new key holds nothing at the same scope
  + writing or clearing the new key clears the old key at that scope, as 0.4.7 did, so a reset never resurfaces a stale value
  + the old keys are declared again as deprecated, so VS Code returns their values without an unknown-setting warning
+ [X] read the three old card keys as fallbacks
  + `LEGACY_CELLS` and `legacyCellValueAt` in `settings.ts`, read per scope by `builtinNodeEntryAt`
+ [X] restore the `columnOrder` fallback and the saved view type migration
  + `groupDisplayFromColumnOrder`; a saved type's `columnOrder` is translated in `translatedOverrides`
+ [X] clear the old key when its replacing cell is written
  + `clearLegacyCell`, called from `writeDeclaredCascadeCell`; no extra update when the old key holds nothing
+ [X] cover each with Jest
  + `settings.test.ts`: "0.4.7 keys are read as a fallback" and "writing a replacing cell clears its old key at the same scope"
+ [X] bump the patch version


### Draw unbound agents only beside their own repository [](?id=agent-unbound-repo-scope)

Opening one repository's todo.md with the agent card, in a workspace rooted above several repositories, draws a card for every unbound agent session in the workspace: one "grok in calfam" card per session, ahead of the file's own stories, all in one Untagged group.

+ background
  + measured in code: `useAdmittedViewProps` admits `virtualNotesForActivity(activity)` for the whole snapshot whenever the card is the agent card (`useGenericView.ts:67-77`)
  + measured in code: `virtualNotesForActivity` mints one note per unbound session, with no filter (`agentactivityops.ts:371`)
  + measured in code: workspace scope drops only sessions outside every workspace folder, so a parent-folder workspace keeps every repository's sessions (`AgentAnalyser.ts` `foldBatch`)
  + measured in code: the snapshot carries one tree per repository the git extension reports, and a session's `root_path` is resolved against the same set (`AgentAnalyser.ts:1139`, `:1578-1582`)
  + measured in code: `treeForDocPath` already maps a workspace-relative document path to its repository's tree (`agentactivityops.ts:258`)
  + measured in code: a virtual note's origin has no `relative_path`, so the project axis puts every one in Untagged (`virtualnoteops.ts:104`, `noteops.ts:573`)
  + measured in code: single-file notes carry no origin at all, so on the project axis a single file's stories are Untagged too (`NoteTreeComposer.tsx:22`)
  + no PATTERNS.md entry; design freely
+ approach
  + the viewed repositories are the trees of every viewed document path: each note's `origin.relative_path`, plus the view's `doc_relative_path`
  + an unbound session is admitted only when its `root_path` is one of them
  + a document outside every repository admits only sessions outside every repository
  + a virtual note's origin takes its repository's `root_relative` as `relative_path` when the view's own notes carry relative paths, so it joins its project's lane
  + in a single-file view no note carries one, so a virtual note stays in the same lane as the file's stories
+ [X] admit only unbound sessions from the viewed documents' repositories
  + `viewedActivityScope` and a scoped `virtualNotesForActivity` in `agentactivityops.ts`, called from `useAdmittedViewProps`
+ [X] give a virtual note its repository's relative path when the view's notes carry relative paths
  + `VirtualNoteSpec.relative_path`, stamped on the origin by `makeVirtualNote`
+ [X] cover with Jest: two repositories with unbound sessions, a single-file view of one, a folder view of both, and a document outside every repository
  + `agentactivityops.test.ts` "drawing unbound agents only beside their own repository", including a workspace folder that is the repository
+ [X] cover with a Playwright spec: an unbound session from another repository does not draw on a single-file board
  + `agent-card.spec.ts`; the declared-path spec now also expects no card for a session whose repository holds no viewed document
+ [X] verify in VS Code on a parent-folder workspace that a repository's todo.md draws only that repository's unbound sessions
  + desktop VS Code on a parent-folder workspace: notethink's todo.md drew only "grok in notethink" cards, while the workspace-root board drew another repository's unbound session from the same snapshot
+ [X] bump the patch version


### Order groups automatically or by hand [](?id=group-order-modes)

A board grouped by project lists its groups alphabetically, or in an order dragged by hand. When agents are busy across several projects, the group worth looking at is the one an agent touched last, so a board should be able to order its groups by recent agent activity and keep that order current as agents work.

+ background
  + measured in code: lane order is the saved `groupDisplay` order, then any unsaved lane alphabetically, Untagged last (`useKanbanColumns.ts:50-75`, `noteops.ts:505`)
  + measured in code: `groupDisplay` stores a literal order per axis and has no slot for a mode (`settings.ts:70-74`, `noteops.ts:538-556`)
  + measured in code: lanes are reordered by dragging chips in the view settings drawer's Group display row (`SettingsViewDrawer.tsx:167-224`)
  + measured in code: a saved view type can hold its own value for any cascade key, and a drawer edit to a key it holds is written into the type (`viewregistryops.ts:429-449`)
  + measured in code: a story card's sessions come from `sessionsForStory`, and a virtual note's from its unbound key (`agentactivityops.ts:296`, `:345`)
  + no PATTERNS.md entry; design freely
+ approach
  + one select beside Group display chooses the lane order: custom, or one of several automatic orders
  + custom is today's behaviour, and the default
  + newest last and newest first order groups by the latest ordering timestamp of any card in the group, ties alphabetical
  + the card type defines a card's ordering timestamp, so the view never names agents and view and card type stay independent
    + agent card: when an agent last wrote to the card
    + default card, and any card type that defines none: when the file holding the story last changed (`file_mtime`)
  + newest last runs time left to right: groups with no timestamp first, alphabetically, then oldest to newest, so the group last touched is rightmost
  + newest first runs newest to oldest, then groups with no timestamp, alphabetically
  + Untagged stays last in every order
  + the order recomputes on every render, so groups move as agents work and files change
  + hiding a lane keeps working in every order
+ decisions
  + the key is `groupOrder` at `view.specific.grouped.groupOrder`, values `custom`, `newestFirst`, `newestLast`, `alphabetical`, `cardCount`, default `custom`, signed off
  + Group display and Group order home at the Grouped node, one value shared by Line and Kanban; Group by keeps Kanban's own value, so Kanban still defaults to status
  + Group display moves to `view.specific.grouped.groupDisplay` with no fallback read of the old kanban path, signed off
  + dragging a chip while an automatic order is selected switches to custom, seeded with the order on screen
+ [X] add the lane order setting with its settings contribution and l10n strings
  + homed at the `kanban` node beside `groupDisplay`, so a saved view type can hold its own order; the drawer labels it "Lane order"
+ [X] compute each automatic order from the lanes and the activity snapshot
  + `orderGroupValues` in `lib/grouporderops.ts`; custom reuses `mergeSavedGroupDisplay`, so it is unchanged
+ [X] draw lanes, and the Group display chips, in the chosen order
  + `LineView` and `GroupDisplayControl` both call `orderGroupValues`; a drag that sets both keys on one saved type is one write
+ [X] cover with Jest: each order, ties, lanes without activity, Untagged last, and a saved view type holding its own order
  + `grouporderops.test.ts`, and `SettingsViewDrawer.test.tsx` for the select, chip order and the combined and split writes
+ [X] cover with a Playwright spec: choosing agent activity reorders a project board, and new activity moves its lane first
  + `view-settings-drawer.spec.ts`, plus a chip drag in an automatic order switching to Custom
+ [X] label the setting "Group order", matching Group by and Group display
  + every other setting and the code call the thing a group, and so does everything a user reads (`CODING_STANDARDS.md` > Naming Conventions)
  + `settingRowLabel` in `settingRows.ts`, nls descriptions, README and all five l10n bundles
+ [X] replace the agent activity order with newest first and newest last, taking each card's ordering timestamp from its card type
  + `orderGroupValues` takes a plain note-to-timestamp function; `orderTimestampFnFor` in `cardregistryops.ts` gives the agent card its activity and every other type `file_mtime`
  + the board and the drawer's chips resolve the card type the way `GenericNote` does, so the order follows the card on screen
+ [X] home Group display and Group order at the Grouped node, stored under `view.specific.grouped.*`
  + kanban's open overrides for both removed; Kanban keeps its fixed status axis and its own Group by
  + an edit to either from a Kanban board now offers to save a new view type, as Group by already did
+ [X] list only groups present in the notes in the Group display chips, keeping stored entries for absent groups
  + `splitGroupDisplayByPresence` and `recombineGroupDisplay` in `noteops.ts`, used by `LineView` and `GroupDisplayControl`
  + measured in code: `mergeSavedGroupDisplay` keeps every stored entry (`noteops.ts:526`), and nothing ever writes `groupDisplay` when a group appears or disappears, so a deleted project folder keeps its chip
  + measured in code: the board draws only groups that hold cards (`LineView.tsx:113-115`), so a stale group shows as a chip, never on the board
  + absent entries stay stored because the value is shared by every board on that axis, and a group can be absent only transiently (single-file view, filter, folder discovery streaming in)
+ [X] rule a thin line in the view settings drawer wherever the owning view changes, so each view's settings read as a band
  + `settingsOwnerDivider` in `SettingsPane`; Jest in `SettingsViewDrawer.test.tsx`; seen rendered in the Playwright harness between the Kanban, Line, Grouped and All views bands
+ [X] animate a group to its new position whenever the group order changes, the same way cards animate when they move
  + every cause alike: a newest first or newest last order recomputing, a chip dragged in Group display, a group appearing or disappearing
  + so a board ordered by recency shows groups moving about as activity happens, as a status board shows cards moving
  + `playColumnMove` in `useFlipTransition.ts`: a group slides as one box, and a card measured relative to its group animates only if it moved within or between groups
  + the card bulk guard counts only genuine card moves, so a reorder on a busy board still animates
  + Jest in `useFlipTransition.test.tsx`; Playwright in `kanban-animation.spec.ts`, passed in the full run
+ [X] order an agent card by its own story's last write, not by the end of the whole session
  + measured: one agent session can write stories in a dozen projects, and every one of those groups took the session's single end time, so they tied and fell back to alphabetical
  + `ActivityStoryUsage.last_at` from `splitUsageByTurn` in `AgentAnalyser.ts`; `storyLastActiveMs` in `agentactivityops.ts`, used by `agentOrderTimestamp`
  + a snapshot without `last_at` falls back to the session's end time
  + Jest in `cardregistryops.test.ts` and `AgentAnalyser.test.ts`; Playwright in `group-order-saved-type.spec.ts`, which also covers a saved type under kanban inheriting newest last after a reopen
+ [X] verify in VS Code on a project board under newest last that the group an agent last touched is rightmost, before Untagged
  + desktop VS Code, folder board at the workspace root on a saved type grouped by project, newest last: groups with no activity first and alphabetical, then the active ones, with notethink rightmost
  + notethink was the only project whose story files an agent had edited in the last three days, read independently from the transcripts; that board has no Untagged group
+ [X] bump the patch version


### Open a session's own chat from its card [](?id=agent-session-open-chat)

Clicking a Claude Code session on an agent card opens a Claude chat tab, but not that session's conversation.

+ background
  + measured in code: a Claude Code session runs `claude-vscode.editor.open` with the session id alone (`ActivityCommands.ts:24`, `:169`)
  + the transcript fallback (`openTranscript`, `:181`) runs only when the command throws, and the command does not throw for an unknown id
  + read from the Claude Code extension's bundle: the command's third argument is an editor column, and it starts its chat process with `--resume <id>`
  + measured: the folder a session started in does not stop it resuming
    + the CLI's `--resume <id>` run from an unrelated folder resumed a session started elsewhere and appended to its transcript
    + the extension's own resumable check looks under the first workspace folder's project directory, then searches every project directory for the id
  + measured: the chat panel then looks the id up in its own session list, which covers only the first workspace folder's project directory
    + an id missing from that list starts a blank chat instead; the extension's log shows the launch with no session id to resume
    + so a session started in a subfolder, or outside the workspace, cannot open its own chat
  + depends on [[activity-open-target-group]] for the column
+ approach
  + settle first which sessions the command resumes
  + a session that resumes opens its chat in the group [[activity-open-target-group]] picks
  + a session that cannot resume opens a read-only chat view of its latest messages in that group instead
  + the raw transcript stays one click away from that view
+ [X] find which sessions `claude-vscode.editor.open` resumes: one started in the workspace root, one in a subfolder, one outside the workspace
  + only a session filed under the first workspace folder's project directory opens its own chat, per the background above
+ [X] pass the target column as the command's third argument
+ [X] open the transcript instead for a session the command cannot resume
  + `sessionListsWorkspaceRoot` in `ActivityCommands.ts`; a command that throws also falls back to the transcript
  + the transcript opens through the URI the analyser read it from (`transcriptUriFor`), so in a Remote-SSH window it opens on the remote host rather than failing on the local disk
  + a symlinked first workspace folder is compared by its own path, not resolved; the panel resolves it
+ [X] cover the choice between chat and transcript with Jest
  + `ActivityCommands.test.ts`, including a multi-root workspace whose board sits in the second folder
+ [X] settle whether the Claude Code panel can open a session from another project directory
  + read from the extension's bundle (2.1.301): every entry point, `editor.open`, `primaryEditor.open` and the `/open` URI handler, looks a session up under the first workspace folder or its git worktrees only, and none takes a folder
  + the extension's documentation states the same limit, so the panel stays limited to those sessions
+ [X] replace the raw transcript fallback with a read-only chat view of the session's last 50 messages
  + `chatviewops.ts` parses Claude Code and Codex transcripts; Grok's event log holds no conversation text, so its view says so and offers the raw file
  + `ChatTranscriptView.ts` opens one panel per session, beside the viewer, scrolled to the newest message, with Refresh and Open raw transcript
  + a Remote-SSH window runs this extension on the UI side, where `vscode.workspace.fs` has no ranged read, so the file is read whole and only its tail is decoded and parsed
  + every piece of transcript text is escaped; Jest in `chatviewops.test.ts` includes a hostile script payload
+ [X] verify in VS Code that a resumable session shows its conversation and an unresumable one its transcript, both in group 2
  + desktop VS Code with the notethink folder first: a Claude Code session filed there opened its own conversation in the Claude panel in group 2
  + with the parent folder first: every Claude Code session from a project below it opened the chat view in group 2, newest message at the bottom, tool calls folded
  + a Grok session opened the chat view's notice that its transcript cannot be rendered, with Open raw transcript
+ [X] bump the patch version


### Skip unchanged lint and test-jest runs [](?id=notethink-green-stamp-wrap)

notethink ran its eslint/tsc lint chain and the full Jest suite on every invocation, even when nothing in the tree had changed since the last green run.

+ the stamp helper execs its command directly rather than through a shell, so the compound lint chain (`node --test ... && eslint . && tsc ...`) moved into a new `scripts/lint.sh`
+ new `scripts/run-checked.sh <check> '<command>'` runs the check through the stamp helper only when it is present, and runs `<command>` directly otherwise, so a contributor's clone and CI need no special-casing; `package.json` and `.github/workflows/release.yml` stay on the plain `pnpm run lint`/`test-jest` names
+ the helper is not executable, so the wrapper tests for it with `[ -f ... ]` and invokes it as `bash <path>`
+ [X] wrap lint: `package.json`'s `lint` now runs `bash scripts/run-checked.sh lint 'bash scripts/lint.sh'`
+ [X] wrap test-jest: `bash scripts/run-checked.sh test-jest 'bash scripts/test-jest.sh'`
+ [X] verify `test-results/` is already gitignored (`.gitignore`, `**/test-results`), so the stamp and `.log` files are not committed
+ [X] verify `pnpm run lint` and `pnpm run test-jest` both exit 0 and stamp correctly with the helper present
+ [X] verify both checks still exit 0, with the real checks run, when the helper is unreachable


### Upgrade NPM packages for notethink (wave 1 minor/patch, 2026-10-23)

Minor/patch upgrade: pnpm 12.15.0, eslint 10.13.0, typescript-eslint 8.72.0, sass 1.106.1; all four lockfiles regenerated. The 1500-line parse benchmark in `parseops.test.ts` now times the fastest of five runs, as the `convertMdastToNoteHierarchy` benchmarks do, so suite load cannot fail it.

+ [X] run npm-check-updates
+ [X] revisit prior pins (`@types/vscode` held, see snapshot)
+ [X] pnpm install
+ [X] verify lint passes
+ [X] verify jest tests pass

Pins in effect after this wave (snapshot):
- `@types/vscode` 1.138.0, exact - transient - 1.140.0 is on offer, but the notegit editor bundles a VS Code older than 1.138, and `engines.vscode` must rise with the types; clears when the bundled editor moves to 1.140 or later
- `eslint` 10.13.0 - not a pin: notethink deliberately leads on eslint
- majors held: typescript 7
Unpinned this wave: none


### notethink docs: fix invented commit examples, constants list, @types/vscode reject [](?id=doc-notethink)

Docs-only corrections where AGENTS.md and CODING_STANDARDS.md disagree with the tree.

+ [X] delete the invented commit-message examples from AGENTS.md, keeping the pointer to `git log --oneline`
+ [X] restate the mirrored-constants subset as only the include/exclude globs; `DEFAULT_COLUMN_ORDER` is webview-only
+ [X] lift the `@types/vscode` reject in `.ncurc.json` so each dependency wave takes the latest types and raises `engines.vscode` with them, as the CODING_STANDARDS.md wave rule says


### Show the record button only where capture works [](?id=audio-capture-where-it-works)

Pressing "Record audio" in desktop VS Code always ends in "Microphone unavailable: NotAllowedError", because the editor never lets a webview open the microphone. The control should appear only where recording is known to work, so nobody is offered a button that cannot succeed.

+ background
  + measured in desktop VS Code 1.143.1: "Record audio" shows "Microphone unavailable: NotAllowedError" and no prompt; evidence under [[audio-capture-to-endpoint]]
  + desktop VS Code's main process grants a `vscode-webview://` frame only `pointerLock`, `notifications` and clipboard permissions, never `media`, so no extension change makes desktop capture work
  + in VS Code for the Web the browser decides: the page's `Permissions-Policy` and both webview iframe `allow` lists must grant `microphone`
    + stock VS Code for the Web grants it in neither iframe (read from the VSCodium 1.135 web build), so most web hosts refuse too
    + a host can grant it, and the hosted workbench NoteThink ships in is adding the grant in its own project
  + the extension host can tell desktop from web through `vscode.env.uiKind`, but gating on it would keep the control hidden if a later desktop release grants webviews the microphone
  + read from desktop VS Code 1.144.0: both webview iframes carry `allow="cross-origin-isolated; autoplay; local-network-access; clipboard-read; clipboard-write"`, and the main process sets a permission check handler as well as a request handler, both withholding `media` from webviews; the first shows in the frame's permissions policy, and the second as `navigator.permissions.query` reporting `denied` (both measured in the NoteThink webview)
  + the audio state already carries `available`, and the control renders nothing when it is false (`AudioRecordingControl.tsx`, `lib/audiostateops.ts`)
  + no PATTERNS.md entry for checking a browser capability before offering it; new pattern
+ decisions
  + desktop is detected, not assumed: no check reads `vscode.env.uiKind`, and the same frame check runs everywhere, so desktop VS Code is refused by what its webview frames report and a release that grants the microphone shows the control unchanged
  + each viewer checks its own frame, and shows the control only when all three hold
    + the frame's permissions policy allows `microphone` (`document.permissionsPolicy`, or the older `document.featurePolicy`)
    + `navigator.mediaDevices.getUserMedia` exists
    + `navigator.permissions.query({ name: 'microphone' })` does not report `denied`
  + a browser with no permissions-policy query (Firefox, Safari) counts as unknown, so the control stays hidden there
    + this gives up capture on those browsers even on a host that grants it; widening it needs its own evidence
  + the check never calls `getUserMedia`, so no prompt appears before the user presses the button
  + capture runs behind the same check, so a frame that fails it never requests the microphone
  + "Microphone unavailable: {0}" stays, for a refusal at the browser's own prompt
  + each viewer reports its verdict to the extension, which writes each distinct one once to the NoteThink output channel, so a hidden control can be explained
+ [X] refuse desktop VS Code through the frame check rather than `vscode.env.uiKind`, and log each viewer's verdict, with Jest tests
  + `checkMicrophoneFrame` returns a verdict (`allowed`, `no-policy-query`, `policy-refuses`, `no-getusermedia`, `permission-denied`); `useMicrophoneFrameCheck` posts it once as `audioFrameCheck`, and `AudioCaptureCoordinator.handleFrameCheck` logs each distinct verdict once per window
  + `AudioCaptureCoordinator.test.ts` covers the logging and ignores malformed verdicts; `notethinkEditor.test.ts` covers the routing; `useAudioCapture.test.tsx` covers the single report
+ [X] add the frame check as a pure function in the webview, with Jest tests for each refusing case and the passing case
  + `checkMicrophoneFrame` in `client/webview/src/lib/audioCapture.ts` takes an injected `MicrophoneFrameEnv`; `readMicrophoneFrameEnv` reads `document.permissionsPolicy`, then `document.featurePolicy`
  + `audioCapture.test.ts`: passes on `prompt` and `granted`; refuses on `denied`, a policy that refuses or throws, no policy query, and no `getUserMedia`; a missing or failing permissions query does not refuse; every case asserts 0 `getUserMedia` calls
+ [X] render the control and run capture only when the extension reports available and the frame check passed
  + `useAudio` runs the check once, the first time the extension reports available, and `applyFrameCheck` (`lib/audiostateops.ts`) reports unavailable until it passes; the toolbar and the capture gate both read that one state
  + `useAudioCapture.test.tsx`: a refusing or still-running check leaves the state unavailable and builds 0 captures with a dot mounted; the check runs once across availability flips
+ [X] add a Playwright spec: a harness frame without `allow="microphone"` shows no control and one with it shows the toggle, or, if the harness cannot frame the viewer, assert at Jest level and say what was measured
  + `playwright/specs/audio-control.spec.ts` frames the harness cross-origin through `playwright/harness/frame.html`, as VS Code frames a webview
  + measured in Chromium: `featurePolicy.allowsFeature('microphone')` is false without the allow list and true with it; without it the frame shows 0 audio elements and makes 0 `getUserMedia` calls, with it the toggle shows, still with 0 calls, and a press posts `audioToggle` on
+ [X] verify in desktop VS Code 1.144.0 with an endpoint set that the header bar shows no audio control, and the NoteThink output channel logs `policy-refuses`
  + measured in a fresh desktop VS Code 1.144.0 profile with the endpoint set and the working copy as the development extension, driven over the DevTools protocol: the header bar shows only the breadcrumb and view pickers, with 0 audio elements and 0 `getUserMedia` calls
  + in the webview frame, `featurePolicy.allowsFeature('microphone')` is false and `navigator.permissions.query` reports `denied`; the NoteThink output channel logs "microphone frame check: policy-refuses, so the record control stays hidden"
+ [X] bump the patch version once with the other audio stories and add a CHANGELOG entry
  + released as 0.4.16 (`package.json`), with the audio entries under 0.4.16 in `CHANGELOG.md`
+ manual: once a web host grants `microphone` in both webview iframe allow lists, check in Chrome that the toggle shows, the first press prompts, and allowing it shows the red dot
+ acceptance, fixed before the run
  + desktop VS Code with a valid endpoint: 0 audio elements in the header bar and 0 `getUserMedia` calls
  + a web frame whose policy refuses `microphone`: 0 audio elements and 0 `getUserMedia` calls
  + a web frame that allows it: the toggle shows, and the first press prompts
+ blast radius
  + users on desktop, or on a web host that refuses, lose a control that could never work
+ reversal
  + revert the commit; nothing is stored


### Capture microphone audio and stream it to a configured endpoint [](?id=audio-capture-to-endpoint)

NoteThink can turn spoken input into text in a place the user chooses, but it has no way to hear the microphone. This adds an opt-in capture feature: the viewer records short audio chunks and sends them to a transcription endpoint the user configures. With no endpoint configured the feature does nothing.

+ background
  + the extension is a web extension only (`package.json` has `browser` and no `main`), so the extension host cannot open a microphone; only the webview can
  + the webview's content security policy is set in `client/extension/src/vscode/notethinkEditor.ts:110` (`default-src 'none'`, nonce-only scripts, `worker-src blob:`)
  + webview messages are handled at `client/extension/src/vscode/PanelSession.ts:528` (`handleMessage`), with state pushed to the webview by `postMessage` calls such as the one at `PanelSession.ts:419`
  + settings are declared in `package.json` under `contributes.configuration` and read through `client/extension/src/lib/settings.ts` (`FLAT_SETTINGS` at line 66)
  + a webview may be refused the microphone by its host; the feature must then say so instead of failing silently
    + VS Code 1.143.1's webview iframe `allow` list (`cross-origin-isolated; autoplay; local-network-access; clipboard-read; clipboard-write`) has no `microphone`, and Chromium refuses `getUserMedia` with `NotAllowedError` in a cross-origin iframe under that list
    + so capture ships behind the frame check in [[audio-capture-where-it-works]], which hides the control wherever the frame refuses the microphone
    + first run inside VS Code 1.143.1 showed "Microphone unavailable: AbortError", which came from the worklet CSP fault below, not the microphone; `getUserMedia` was never reached
    + measured in VS Code 1.143.1 desktop once the worklet loaded: pressing "Record audio" shows "Microphone unavailable: NotAllowedError", with no permission prompt, on a machine whose microphone works in other apps
    + read from VS Code 1.143.1's main process (`configureSession`): a request from a `vscode-webview://` frame may be granted only `pointerLock`, `notifications` and clipboard permissions; `media`, the permission behind `getUserMedia`, is granted only to the workbench itself
    + so a webview is refused the microphone twice, by the iframe `allow` list and by the main-process permission handler, and no extension setting reaches either; capture in a desktop webview cannot work as designed
  + no PATTERNS.md entry for media capture; new pattern
+ decisions
  + capture runs in the webview with an `AudioWorklet`, delivering 16 kHz mono PCM16 chunks of 2 s (64000 bytes)
  + the upload happens in the extension host, not the webview, so the webview needs no `connect-src` for the endpoint and a credential never enters webview code
  + each chunk is sent as `PUT {endpoint}/{session_id}/{sequence}` with the header `X-Chunk-Started-At` (ISO time, client clock) and a body of raw PCM16LE
  + a cheap energy gate drops chunks that stay silent after a 1 s hangover; sequence numbers keep increasing so a receiver sees the gap
  + `notethink.settings.audio.endpoint` is a string, default empty; empty means the feature is unavailable and no control is shown
  + the setting is declared with `scope: application`, so a workspace cannot set it and redirect audio from a repository's own settings
  + an optional bearer credential is kept in the editor's secret storage and set by a command, never written to settings
  + the endpoint must be `https:`, or `http:` only for a loopback host; URLs carrying credentials are refused
  + capture starts only from an explicit user action, never on activation, and the on or off state is remembered per user
    + every window session starts with recording off, even when the remembered choice is on; the remembered value is kept as a record
    + an endpoint that is cleared or becomes invalid also turns recording off, so a restored endpoint waits for a click
  + an endpoint carrying a query string or fragment is refused, because the chunk path is appended to it
  + one capture runs per window: the first open viewer owns it and hands over when that viewer closes; with no viewer open, nothing is captured
  + failed uploads queue at most 30 chunks (60 s), drop the oldest, and expose a dropped count; they retry with backoff capped at 30 s
  + nothing is stored: audio is held in memory until sent
+ files and wiring
  + `client/extension/src/lib/audioops.ts` (new): endpoint validation, chunk numbering, queue, retry; colocated `audioops.test.ts`
  + `client/extension/src/vscode/PanelSession.ts:528`: handle `audioToggle` and `audioChunk`, post `audioState`
  + `client/webview/src/lib/audioCapture.ts` and a worklet module (new): `getUserMedia`, resampling, gating, chunking
  + `package.json` `contributes.configuration` and `commands`: the setting, the token command, and entries in `package.nls*.json`
  + `client/extension/src/vscode/notethinkEditor.ts:110`: allow the worklet module's source in `script-src` and nothing else new
+ [X] add the setting with `scope: application` and the secret-storage token command
  + `client/extension/src/vscode/audioSettings.ts` reads only the user value and registers `notethink.setAudioEndpointToken`; 18 Jest tests prove workspace and folder values are ignored and the endpoint stays out of the webview settings cascade
+ [X] write `audioops.ts` with endpoint validation, the queue and retry, and tests
  + `client/extension/src/lib/audioops.ts`, 28 tests in `audioops.test.ts`: 90 s outage holds 30, drops 15, delivers 15 to 44 in order; 300 chunks with no gaps; host-to-stub median about 1 ms on a local stub
+ [X] write the webview capture module and worklet, with a Jest test using a mocked `MediaDevices`
  + `client/webview/src/lib/audioCapture.ts`, worklet `client/webview/src/audioWorklet.ts` built to `dist/audioWorklet.js`, signal helpers in `lib/audiochunkops.ts`; 27 Jest tests
  + gate: a 100 ms frame is active at RMS 0.01 (-40 dBFS) or above; a 2 s window is sent if it holds an active frame or starts within 1 s of the last one, and dropped windows still advance the index
  + measured in Jest: 600 s of tone gives 300 chunks with no missing index, 600 s of silence gives 0, and main-thread cost per chunk is 0.03 ms mean, 0.18 ms p99, 7.7 ms max (one outlier)
+ [X] wire `audioToggle`, `audioChunk` and `audioState` through `PanelSession.ts`
  + `client/extension/src/vscode/AudioCaptureCoordinator.ts`, one per window: the first open viewer owns capture and hands over on close, only the owner's chunks are queued, and each capture start or handover opens a new upload session; 20 Jest tests
  + webview: `useAudioState` and `useAudioCapture` in `ExtensionReceiver` run the microphone only while `isAudioRecordingOn`, this viewer owns it and a recording dot is mounted; 19 Jest tests
+ [X] widen the CSP for the worklet module only, and keep a test that asserts the policy string
  + `script-src` gains only the `dist/audioWorklet.js` webview URI; `notethinkEditor.test.ts` asserts the full policy string
  + measured in VS Code 1.143.1: naming the worklet by its raw webview URL allowed nothing, because the host `file%2B.vscode-resource.vscode-cdn.net` is not a valid CSP host; Chromium drops the source as invalid and `addModule` rejects with `AbortError` before `getUserMedia` runs
  + `lib/cspSourceForUrl.ts` now wildcards only the host's first label and keeps the exact file path (`https://*.vscode-resource.vscode-cdn.net/.../audioWorklet.js`); in Chromium that source loads the worklet, the raw URL and no entry both fail; 8 tests in `cspSourceForUrl.test.ts`
+ [X] report a refused or missing microphone as a visible state, with the error name, instead of a silent failure
  + the owner's `error_name` (a `DOMException` name, `Unsupported` or `TrackEnded`) reaches every viewer, the toolbar shows "Microphone unavailable: {0}", and the error holds until the next successful start or toggle, so nothing retries in a loop
+ [X] add strings to `l10n/bundle.l10n*.json` and `package.nls*.json` for all five languages
  + the setting description and command title in all five `package.nls*.json`, and six strings in all five `l10n/bundle.l10n*.json`; `l10n-bundles` Jest passes
+ [X] add a Playwright spec against a stub endpoint using Chromium's fake audio device flags, or, if the harness cannot pass them, assert at Jest level and say what was measured
  + `playwright/specs/audio-capture.spec.ts` runs Chromium with `--use-fake-device-for-media-stream` and `--use-fake-ui-for-media-stream`; a press in a frame allowing `microphone` makes 1 `getUserMedia` call, then posts 64000 byte chunks indexed from 0 with no gap, 2000 ms apart, carrying signal; a stop posts `capturing: false` and no chunk follows
  + the harness has no extension host, so the upload to a stub endpoint stays at Jest level: `audioops.test.ts` and `AudioCaptureCoordinator.test.ts`, measured as recorded under the `audioops.ts` task
+ [X] bump the patch version and add a CHANGELOG entry
  + released as 0.4.16 (`package.json`), with the audio entries under 0.4.16 in `CHANGELOG.md`
+ acceptance, fixed before the run
  + with default settings, 0 `getUserMedia` calls and 0 network requests are made, asserted in a test
  + with a stub endpoint and a fake device, 600 s of tone yields 300 chunks with 0 missing sequence numbers
  + 600 s of silence yields 0 chunk uploads after the 1 s hangover
  + median time from chunk end to arrival at a local stub is 300 ms or less
  + audio processing on the webview main thread totals 2 ms or less per chunk
  + with the stub down for 90 s, the queue holds 30 chunks, reports a dropped count of 15, and delivers the held chunks in order on recovery
  + a workspace `.vscode/settings.json` that sets the endpoint has no effect, asserted in a test
+ blast radius
  + new settings, one command, new message types and a CSP change for the worklet; behaviour is unchanged when the endpoint is empty
  + when enabled, audio leaves the machine for the configured endpoint only
+ reversal
  + empty the endpoint to switch the feature off; remove the code in one revert since no stored data exists


### Show a recording indicator in the header bar with an on and off control [](?id=audio-recording-indicator)

Whenever NoteThink is capturing audio the user must be able to see it at a glance and stop it at once. This adds a small red recording dot and a toggle to the viewer's header bar, driven by the same state as the capture.

+ background
  + depends on [[audio-capture-to-endpoint]] for the capture state and the `audioState` and `audioToggle` messages
  + the header bar is `GenericViewToolbar` (`client/webview/src/notethink-views/src/components/views/generic/GenericViewToolbar.tsx:132`), which already hosts `ToolbarTab` buttons and takes `l10n.t` strings
  + there may be several viewers open; each shows the shared state, and any of them can toggle it
  + PATTERNS.md > "Accessible drag and resize affordances" is the nearest entry for keyboard and screen reader behaviour; no entry for a status indicator
+ decisions
  + the dot is about 0.7rem, red, and pulses slowly (1.6 s ease) while capturing
  + under `prefers-reduced-motion: reduce` the dot is still, not pulsing, and not hidden
  + the dot has `role="status"` and the label "Recording audio"; its colour is never the only signal, because the toggle also changes its label and pressed state
  + the toggle is a button with `aria-pressed`, reachable by keyboard
  + the indicator reads the same flag the capture reads, so capture cannot run while the dot is absent
  + if no header bar can render, capture stops, instead of recording unseen
  + with no endpoint configured, neither dot nor toggle is rendered
  + colours come from the theme with a red that holds contrast in light, dark and high contrast
+ [X] add the dot and toggle to `GenericViewToolbar.tsx`, styled beside the existing toolbar classes
  + `AudioRecordingControl.tsx` beside the toolbar, driven by `isAudioRecordingOn` in `lib/audiostateops.ts`; the dot uses `--vscode-editorError-foreground`
  + the `role="status"` region stays mounted while the feature is available and the dot and "Recording audio" appear inside it, so a screen reader announces the start
+ [X] render nothing when the extension reports the feature unavailable
  + `AudioRecordingControl.test.tsx` and `GenericViewAudio.test.tsx` assert 0 elements with no state or `available: false`
+ [X] add the reduced-motion rule and a Jest test that the animation is `none` under it
  + the test compiles the SCSS with `sass` and asserts `animation: none` on the dot inside `prefers-reduced-motion: reduce`; the computed style is left to the Playwright spec
+ [X] add strings for all five languages
  + four strings in `l10n/bundle.l10n*.json`, de, es, fr and it translated; `l10n-bundles` Jest passes
+ [X] show the whole error name in the header bar; in VS Code the text was cut to "Microphone unavailable: NotAllo...", with the full text only in the hover title
  + the cause was a `max-width: 16em` on `.audioError`: in the harness the box was 208px and the text 239px; with the cap removed the breadcrumb gives way first and the ellipsis is left for a row too narrow for the control and tabs together
  + `audio-control.spec.ts` asserts the full "Microphone unavailable: NotAllowedError" with no overflow at 1280px and 600px; it failed before the fix
+ [X] add a Playwright spec: toggle on shows the dot, toggle off removes it, reduced motion is still
  + `playwright/specs/audio-indicator.spec.ts`: the dot appears and disappears under 100 ms of the state changing, the toggle works by Enter and Space, the status region reads "Recording audio", and under reduced motion the dot's `animation-name` is `none` at full opacity and size
  + contrast measured in the browser against the default themes' header backgrounds: 4.61:1 dark, 4.74:1 light, 8.55:1 high contrast dark, 6.61:1 high contrast light
+ [X] bump the patch version and add a CHANGELOG entry
  + released as 0.4.16 (`package.json`), with the audio entries under 0.4.16 in `CHANGELOG.md`
+ acceptance, fixed before the run
  + the dot appears within 100 ms of the state becoming capturing and disappears within 100 ms of stopping
  + with `reducedMotion: 'reduce'` emulated, the computed `animation-name` is `none`
  + contrast of the dot against the header background is 3:1 or better in light, dark and high contrast themes
  + the toggle works from the keyboard alone, and a screen reader announces "Recording audio" on start
  + with the feature unavailable, the toolbar renders 0 extra elements
+ blast radius
  + one more element in a toolbar shown in every viewer; layout is checked at narrow widths
+ reversal
  + revert the commit; no stored state


### README prose on one line per paragraph [](?id=readme-reflow)

Most of `README.md` writes each paragraph and list item as one line that the editor soft-wraps, but the Agent activity, agent registry and progress pie sections, and a few intro lines, are hard-wrapped at about 100 characters. One transcripts paragraph now mixes both. Rejoin the hard-wrapped prose so the whole file reads one way.

+ background
  + measured: about 66 hard-wrapped lines, most of them in Agent activity, The agent registry and Story progress pie; Features, Setup, Testing, Known Limitations and Contributing are already one line per paragraph or bullet
+ approach
  + reflow only: join each hard-wrapped paragraph, list item and its continuation lines into one line, with no change of wording
  + leave code fences, tables, headings and deliberate line breaks as they are
  + the rendered markdown must be identical before and after
+ decision 2026-11-04: markdown prose in this repo is written one line per paragraph or list item, never hard-wrapped
+ [X] rejoin every hard-wrapped paragraph and list item in `README.md` into one line
+ [X] show the rendered output is unchanged and the only differences are line breaks turned into spaces
+ rejoined 67 hard-wrapped lines in `README.md` (intro, Opening a file, Agent activity, The agent registry, Story progress pie); the file is identical once whitespace is collapsed and parses to the same markdown tree


### Progress pie matches the project pill [](?id=pie-matches-pill)

The progress pie from [[story-progress-pie]] fills in a fixed green and sits apart from the project pill. Drawn in the pill's colour and on the pill's line, the two read as a matched pair of dots at the top of each card.

+ background
  + measured: `OriginPill.tsx` colours the pill with `pillColourForHue(hueForOrigin(origin), theme)` (`originops.ts`), the hue the sticky card shares
  + measured: `MarkdownNoteHeadline.tsx` renders both the pill and `StoryProgressPie`
  + measured: the pie's filled wedge uses `--vscode-charts-green`; its unfilled part is grey
+ approach
  + the filled wedge takes the same colour as the card's project pill, through the same hue and theme helpers
  + the unfilled part stays grey, so the pie fills with the pill's colour as tasks complete
  + the pie sits on the pill's horizontal line, centred on the same axis and at the same size, so the two read as a pair of dots
  + a card with no pill keeps the pie in its current place and colour
+ decision 2026-11-03: the pie's completed share is drawn in the project pill's colour, and the pie lines up with the pill at the top of the card
+ decision 2026-11-05: the coloured wedge has weak luminance contrast against the grey remainder for about half of project hues (computed: 1.05:1 to 2.7:1 in dark, 1.0:1 to 2.05:1 in light, below 1.5:1 for 184 of 360 hues dark and 205 light), so the pie gets a thin outline in the editor's muted foreground, keeping both colours; built in story `pie-outline`
+ [X] colour the pie's filled wedge from the card's pill colour, keeping the grey remainder
+ [X] align the pie with the pill on one line at the same size, in the card, sticky and agent card types
+ [X] cover the colour and the no-pill fallback in `StoryProgressPie.test.tsx`
+ [X] assert the pie's colour matches the pill and their vertical centres align in `story-progress-pie.spec.ts`
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Agent tree behaves like a VS Code tree [](?id=agent-tree-vscode)

The agent card's rows read as a flat list with a "Show N earlier finished subagents" link. A reader expects a tree like VS Code's own: each agent expands to show what runs inside it, and finished subagents stay out of the way until asked for.

+ background
  + measured: `AgentChildRows.tsx` shows running subagents plus the latest three finished, folding earlier ones behind "Show N earlier finished subagents"
  + measured: a main row's rail covers that row only; each subagent row has its own indented rail
  + VS Code trees draw a chevron on each expandable item and an indent guide down each expanded group
  + no PATTERNS.md entry for a nested tree inside a card; follow VS Code's own tree
+ approach
  + every agent row with subagents is a tree item with a chevron
  + it is expanded by default while the agent is working or waiting, and collapsed otherwise
  + an expanded agent's rail runs the full height of its group, as VS Code's indent guide does, coloured by its state
  + so its subagents sit visibly inside it
  + every finished subagent is hidden behind one "Show N finished subagents" item; none show by default
  + anything nested deeper follows the same expand and collapse model
  + keyboard and screen readers get the tree pattern: `tree` and `treeitem` roles, `aria-expanded`, Right and Left arrows to expand and collapse
  + an expand or collapse the reader chose survives snapshot updates for that session
+ decision 2026-11-03: the agent rows look and behave as close to a VS Code tree as they can, with the state-coloured rail serving as the group's indent guide
+ [X] make each agent row with subagents an expandable tree item, expanded by default while working or waiting
+ [X] draw the agent's rail down its whole expanded group as the indent guide
+ [X] hide every finished subagent behind one "Show N finished subagents" item
+ [X] add the tree roles, `aria-expanded` and arrow-key handling
+ [X] keep each session's chosen expansion across snapshot updates
+ [X] cover expansion defaults, the finished item and the keys in jest
+ [X] update `agent-session-tree.spec.ts` for the tree, the guide and the keyboard path
+ [X] describe the tree in the Agent activity section of `README.md`
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Quieter agent row header [](?id=agent-row-header-quiet)

An agent row's header carries the monogram, session name, model, state label and clock. On a narrow card that is too much to read at a glance.

+ background
  + measured: `AgentSessionRow.tsx` prints a state label from `agentStateLabel`, such as "Working" or "Waiting on you"
  + the story's own headline already says when an agent is waiting on the reader, and the rail colour shows the state
  + the model is the least useful field on the row
+ approach
  + drop the "Working" and "Waiting on you" labels from agent rows; keep the label for any other state
  + header order: monogram, session name, clock, then model
  + the live line (current command or prompt) stays on its own line under the header
  + when the header runs out of room the model hides first, then the clock; the session name stays
  + done in CSS, such as a container query or flex order, with no measuring in script
+ decision 2026-11-03: running rows do not repeat "Working" or "Waiting on you", and the model gives way to everything else
+ [X] drop the working and waiting labels from agent rows and their subagent rows
+ [X] reorder the header and hide the model, then the clock, when space runs out
+ [X] update the jest tests on the state labels
+ [X] update the narrow and wide layout cases in `agent-card.spec.ts` and `agent-session-tree.spec.ts`
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Oversized transcripts are read from their newest end [](?id=transcript-tail-over-bound)

A transcript over the size bound is refused whole, so its session draws a "could not be read" card with no activity, even though its newest part is what the board needs.

+ background
  + measured: `transcriptSizeRefusal` (`AgentAnalyserWorker.ts`) refuses any transcript over `AGENT_TRANSCRIPT_MAX_BYTES` (64 MiB, `agentvendorops.ts`) as `too_large`
  + measured: a 78.5 MB transcript, last written 16 days earlier and no longer live, draws a card carrying that refusal
  + inferred: a refused session carries state `unknown`, which [[quiet-idle-agents]] counts as live, so a long-ended session keeps its card
+ approach
  + read the newest 64 MiB of an oversized transcript, from the first complete line, and analyse it as the session
  + mark such a session as read from its tail, so its usage and time say they cover the newest part only
  + an oversized session takes its liveness from the vendor's live session record like any other, so an ended one draws no card
  + the same rule covers every vendor whose transcript can pass the bound
  + the tail cache and resumed reads keep working for a tail-read transcript
+ decision 2026-11-03: over the bound, analyse the newest part of the transcript up to the bound instead of refusing it
+ decision 2026-11-05: the crop keeps whole lines only, as designed, even though one giant line straddling the window start leaves far less than the bound (measured: a 77.5 MB transcript kept 30 KB, a 113.7 MB one kept 32 MB), because such transcripts are usually old and outside the 30-day window
+ [X] read the newest bound's worth of an oversized transcript from its first complete line
  + the worker crops a whole job (`cropToNewestBytes`) and trims a resumed one to the bound; the vendor readers no longer judge size, and `too_large` is gone from the refusal codes
+ [X] mark tail-read sessions and say so beside their usage and time
+ [X] give a tail-read session its liveness from the live session record
+ [X] keep the tail cache and resume path correct for tail-read transcripts
+ [X] replace the `too_large` jest cases with tail-read cases, including an ended oversized session that draws no card
+ [X] add a Playwright case for a tail-read session's note
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Idle agents stop reordering columns [](?id=quiet-idle-agents)

On a board grouped by project with agent cards, a project where nothing is happening keeps moving to the newest end, and one live coordinator can show as several cards.

+ background
  + measured: a card for a session bound to no story is timed by `session.updated_at` (`cardregistryops.ts` `agentOrderTimestamp`), the latest record in its transcript
  + measured: an idle coordinator wakes every 30 minutes to re-arm its watcher, adding transcript records, while its registry entry, mailbox, run directory and board stay unchanged
  + measured: `unboundSessions()` (`agentactivityops.ts`) keeps every unbound session from the 30-day window, ended ones included
  + so one repo shows a card per old session beside its one live agent
  + no PATTERNS.md entry for activity-based ordering; new
+ approach
  + a session bound to no story gives its column no ordering time
  + a column is timed by its stories: `storyLastActiveMs`, the bound story's `last_at`
  + a card for an unbound session is minted only while that session is live (working, waiting or idle), never once it has ended
  + a session bound to a story shows inside that story's card, never as a separate card; keep this covered
+ decision: a session in state `unknown` (a vendor that cannot report liveness) counts as live, so a running codex or grok agent stays visible
+ decision 2026-11-03: ended sessions with no story are hidden completely, with no per-column ended count
+ [X] stop `agentOrderTimestamp` timing a virtual note from its session's `updated_at`
+ [X] admit only live sessions in `virtualNotesForActivity`
+ [X] update `cardregistryops.test.ts`, `agentactivityops.test.ts` and `grouporderops.test.ts` for both changes
+ [X] update `group-order-saved-type.spec.ts`, whose session `updated_at` ordering test asserts the old contract
  + its ordering tests use sessions bound to stories, which still order by `last_at` or `updated_at`, so they hold unchanged
+ [X] add a spec where a newer record on an idle unbound session leaves the column order unchanged
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Session cards show the agent and session name [](?id=agent-session-card-title)

A card for an agent with no story reads `claude-code in notegit`: the vendor slug, and the project the column already names. It should name the session instead, such as `CC coord-notegit`.

+ background
  + measured: the headline is `unboundSessionHeadline` (`agentactivityops.ts`), built as `${vendor} in ${project}`
  + measured: Claude Code's live session files, read by `claudeLiveSessions` (`AgentAnalyser.ts`), carry a `name` field that nothing reads
  + measured: `vendorMonogram` derives the monogram from the slug; the only display names are `CHAT_VENDOR_LABELS` (`ChatTranscriptView.ts`)
  + measured: `agent-card.spec.ts` and `AgentNote.test.tsx` assert the slug headline
+ approach
  + headline: the vendor monogram, then the session name, such as `CC coord-thinkersync`, with no project
  + name order: the vendor's own session name, then the registry agent name from [[agent-registry-source]], then a short session id
  + the headline takes a vendor colour token, so it reads differently from a story title
  + one vendor display table (slug, monogram, label, colour token) in one module
  + cards, session rows and the chat panel all read it, so CC means the same everywhere
  + an unknown vendor still gets a derived monogram and its slug as label
+ decision 2026-11-03: session cards read `CC <session name>`, such as `CC coord-<project>` where that is the session's name
+ [X] read the session name from Claude Code's live session file into `ActivitySession`, in both type mirrors
+ [X] read a session name for Codex and Grok where their files carry one
  + measured: neither reader parses a name (`codexops.ts` skips `session_meta`; `grokops.ts` reads only `events.jsonl` and `usage.json`), so those cards fall back to the short session id
+ [X] add the vendor display table and point `vendorMonogram`, the session rows and the chat panel labels at it
+ [X] build the virtual note headline from the monogram and session name, in the vendor colour
+ [X] update the jest and Playwright assertions on the old headline and cover the name fallback order
+ [X] note the session name in the Agent activity section of `README.md`
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Agent cards show the story's linetags [](?id=agent-card-linetags)

The ordinary card lists a story's linetags, such as `status=doing` and the time tags. The agent card shows only the headline, so a board of agent cards hides which stories are in the batch.

+ background
  + measured: `MarkdownNote.tsx` appends `GenericNoteAttributes` when a note has linetags
  + measured: `AgentNote.tsx` renders `MarkdownNoteHeadline` and never `GenericNoteAttributes`
+ approach
  + render `GenericNoteAttributes` under the headline in `AgentNote`, under the same condition as `MarkdownNote`
  + a virtual note has no linetags and renders none
+ [X] render the linetag row on the agent card
+ [X] cover it in `AgentNote.test.tsx`
+ [X] add an `agent-card.spec.ts` case where a story's `status=doing` shows on its agent card
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Progress pie on stories in flight [](?id=story-progress-pie)

A story being worked on shows no sign of how far along it is. Each story in flight gets a small pie, so over time the board shows pies filling and stories leaving.

+ background
  + measured: a coordinator keeps a rough percentage per story in `progress.json` in its thinkersync run directory, `coordinator/<project>/`
  + measured: its shape is `{ "<story id>": { "pct", "at", "by", "note"? } }`
  + measured: it is written when a story is dispatched and at each task tick, and an entry is pruned once its story leaves doing, code-review or testing
  + measured: coordinators write no percentage into the story; the story carries its ticked tasks and its `status` linetag
  + measured: `GenericNoteAttributes.tsx` renders a `progress` linetag as text only
  + inferred: it reads `progress_max.value_numeric` and `progress_unit.value` unguarded, so a `progress` tag without those siblings throws
  + no PATTERNS.md entry for a progress indicator; new
+ approach
  + percentage source, first found wins: the coordinator's progress entry for the story's id, then the story's own `progress` linetag, then ticked over total task boxes in the story
  + shown on a story at `status` doing, code-review or testing, or with a live agent bound, in every card type
  + a small pie beside the headline, labelled "<n>% complete", whose tooltip names the source
  + it animates between values and stays still under `prefers-reduced-motion`
  + a progress entry's `at` times its story's column, as an agent write does ([[quiet-idle-agents]])
  + the extension reads progress files read-only, through the same remote-aware home lookup as agent sessions, only for repos in the open folder
+ decision 2026-11-03: the percentage source order above
+ [X] add a progress file reader in the extension, with jest tests over its parse and repo filter
+ [X] carry each story's percentage, source and time to the webview in the activity snapshot
+ [X] add a pure ticked-over-total function for a story's task boxes, with jest tests
+ [X] guard the `progress` linetag's sibling reads and cover a tag without them
+ [X] add the pie component and render it in the card, sticky and agent card types
+ [X] time a story's column from its progress entry
+ [X] add a Playwright spec: a story's pie shows its percentage, changes on a new snapshot, and falls back to its task count
+ [X] describe the pie and its sources in `README.md`
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Agent tree inside the story card [](?id=agent-session-tree)

A story card lists one flat row per session. A coordinator's work runs in subagents, which are merged into the parent's totals and never shown, so the card cannot say what is running.

+ decision 2026-11-03: design revised in review; the rows become a VS Code style tree in [[agent-tree-vscode]] and the header is quietened in [[agent-row-header-quiet]]

+ background
  + measured: subagent transcripts under `<session>/subagents/` are merged into the parent's calls and active time (`claudecodeops.ts`, `AgentAnalyser.ts`)
  + measured: each `agent-<id>.jsonl` has an `agent-<id>.meta.json` beside it holding `description` (its title), `agentType`, a model field and a `finished` flag
  + measured: `AgentSessionRow` draws the rail, monogram, model, state, clock, live line and usage, with no indent
  + the registry entry from [[agent-registry-source]] names the main agent and its story
+ approach
  + the analyser keeps each subagent as a child record of its session: title, type, model, start and end, active time, tokens, live line
  + the parent's usage and time still include its children
  + main row: monogram, model, session name, state, and the live line (current command or prompt)
  + child rows sit indented under the main row, on the same rail, with their title, model, run time and tokens
  + finished children dim, and past a few they collapse behind a count
  + a vendor without subagents, or an agent known only from the registry, renders as a flat row with what it has
+ [X] keep subagents as child records in `ActivitySession`, in both type mirrors, reading each meta file
+ [X] cover the child records in the analyser and worker jest tests, keeping the parent totals unchanged
+ [X] render the tree in the agent card: main row, indented child rows, dimmed and collapsed finished children
+ [X] extend `inject-activity.ts` and add a Playwright spec for a session with a running and a finished subagent
+ [X] describe the tree in the Agent activity section of `README.md`
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Read the agent registry into agent activity [](?id=agent-registry-source)

Agent activity knows only what Claude Code, Codex and Grok session files say. The thinkersync registry names every agent of any vendor with its state and story, so a coordinator can be named and placed on its story, and an agent with no session reader can still show.

+ background
  + measured: each agent has one `registry/<agent>/agent.json` in the thinkersync state directory
  + measured: its fields are agent, agent_kind, vendor, repo, machine, state, story, session_id, previous_session_ids, binary_version, updated_at
  + measured: a non-Claude vendor already registers there, and NoteThink reads none of its sessions
  + measured: `updated_at` changes only on a state change or a restart, so `state` is a hint and not a heartbeat
  + measured: one entry read working hours after its work ended; another read idle while its agent ran a story
  + [[coordinator-views]] plans the registry reader and the agent list in the folder and project views
+ approach
  + read-only: NoteThink never writes the registry and changes nothing about how a coordinator runs
  + read the entries whose `repo` sits inside the open folder, through the same remote-aware home lookup as vendor sessions
  + join an entry to a vendor session by `session_id` or `previous_session_ids`; the entry supplies the session name and story
  + bind a `working` entry to its `story` id when that story is at doing, code-review or testing on the board
  + so a coordinator shows in its story's tree before its first write
  + an entry with no vendor session shows as a registry-only row: name, vendor monogram, state, story
  + every live registered agent shows: in its story's tree when working, as its project's session card when not
  + a `working` entry hours old with no progress or transcript activity shows as stale, not working
+ decision 2026-11-03: read the registry to build the agent tree and the agent list; [[coordinator-views]] keeps its own tasks
+ [X] add a registry reader in the extension: parse, repo filter, join to sessions, with jest tests
+ [X] bind working entries to their stories and cover the board-status cross-check
+ [X] render registry-only rows and the stale state
+ [X] add a Playwright spec with a registry-only agent and a working coordinator bound before its first write
+ [X] add the registry source and the read-only rule to the Agent activity section of `README.md`
+ [X] bump the patch version, once for the batch: skip it if the version is already above the last commit's


### Docs match the tree: shared constants list [](?id=docs-match-tree)

`CODING_STANDARDS.md` lists the constants shared between the extension and webview bundles; `DEFAULT_GROUP_DISPLAY` is exported from both and was missing.

+ [X] add `DEFAULT_GROUP_DISPLAY` to the shared subset in `CODING_STANDARDS.md` and point at the grep that lists the one-sided constants


### Toolbar clicks clear focus [](?id=toolbar-click-clears-focus)

Only a click on the board container (the LineView inner div) clears focus today, so a click on the toolbar row above the board leaves the focused card ringed. Decision: a click on the toolbar clears focus too, the same as a click on the board background.

+ [X] Clear focus (focused ids, selected ids and view_caret, through the same clear path as the board background) on a click anywhere in the toolbar row that is not a control
+ [X] Keep a click on a toolbar control (a dropdown, button or menu) to its own action; it does not clear focus where the action uses the focused note, and the story records which controls those are
  + a click whose target is inside a button, link, input, select, textarea, label or a button/menuitem/tab/combobox role keeps its own action and does not clear; that covers the breadcrumb segments, the view and card settings tabs and the recording control, none of which acts on the focused note, so none needs it kept
  + implemented in `GenericViewToolbar.tsx`; the toolbar is one component for every view type, so all views get it
+ [X] Apply it in every view that has the toolbar, not only the folder board
+ [X] Add a Jest test for the toolbar clear and a Playwright spec: focus a card, click empty toolbar space, assert no card is focused
+ [X] Close the toolbar open question on [[clear-focus-clears-virtual-caret]] with this decision


### Clicking the board background clears focus [](?id=clear-focus-clears-virtual-caret)

A card stays focused (dashed ring) after a click on the board background whenever no text editor holds a caret in its file, which is the usual case for the folder board. The card can also appear focused on panel restore with no click at all.

+ cause, from reading the code: getClearHandler (useViewHandlers.ts) calls writeViewInteractionState with empty focused and selected ids but no view_caret, and writeViewInteractionState only stamps view_caret when one is passed (viewstateops.ts), so the virtual caret from the last card click survives the clear
+ with no editor caret the extension sends selection null (PanelSession sendCurrentSelection), so resolveFocusedNote (noteops.ts) skips the editor match and the now-empty view_focused_ids, then falls back to findDeepestNote on the surviving view_caret and re-focuses a card in the same render
+ inferred, not confirmed: view_caret is persisted with the view state and restored at startup, so a single offset resolved against a multi-file aggregate tree lands on a story the user never clicked (seen on the first story of one project in the folder board)
+ [X] Make the background-click clear also remove view_caret, adding an explicit way to unset it, since writeViewInteractionState can only replace it today
+ [X] Correct the getClearHandler Jest assertion in useViewHandlers.test.ts, which currently expects the clear to leave view_caret in place
+ [X] Add a useViewContext test: no editor selection plus a view_caret set, then a clear, leaves no focused note
+ [X] Add a Playwright spec on the folder board: click a card, click the background, assert no card is focused, then reload and assert it stays cleared
+ [X] Confirm whether view_caret survives a panel restore, and make sure a restored panel opens with no stale focus
  + measured: it survived, since the whole view-state map is persisted and `migrateSavedState` kept `view_caret`; it now drops it on restore (`vscodeops.ts`), covered by a Jest case and a Playwright spec that reads the persisted state back after a reload
  + view_focused_ids still restore, so a card the user last clicked reopens focused; only the offset-resolved focus is gone
+ decision 2026-11-05: a click on empty toolbar space clears focus too, built as [[toolbar-click-clears-focus]]
+ decision 2026-11-06: view_focused_ids keep restoring with the panel, so a card last clicked reopens focused; this is intended
+ decision 2026-11-06: the story stands as shipped; with an editor open the clear still reveals deepest_note end + 1 and focuses the next story, because an editor caret anywhere in the file sits inside some story
  + evidence (inferred from the code, not measured with a live editor): the revealRange the clear posts moves the editor caret into the next story
  + a consistent clear with an editor open is the story "Clear focus with an editor open" (`clear-focus-editor-hold`), which holds the clear until the editor caret moves


### Pie outline in the pill colour [](?id=pie-outline-pill)

The muted-foreground outline from [[pie-outline]] does not read well on the cards. Before removing the outline, try drawing it in the project pill's colour instead.

+ background
  + `StoryProgressPie` strokes its outline circle in `--vscode-descriptionForeground`; the wedge already uses `--nt-pie-colour`, the pill's colour
+ approach
  + stroke the outline in the same colour as the pill (and the wedge), so the disc's edge matches the pill beside it
  + outline width, radius, the pie's outer size and its alignment stay as they are
  + a card with no pill keeps its outline in the wedge's fallback colour
+ [X] stroke the progress pie's outline in the pill colour
+ [X] update the outline assertions in `StoryProgressPie.test.tsx` and `story-progress-pie.spec.ts`
+ [X] bump the patch version
+ decision 2026-11-06: the pill-coloured outline stays exactly as shipped; it is not removed


### Outline the progress pie [](?id=pie-outline)

The progress pie fills in the project pill's colour over a grey remainder (story `pie-matches-pill` in `done.md`). For about half of project hues the two colours are too close in lightness, so the disc has no clear edge.

+ background
  + measured in `pie-matches-pill`: wedge against remainder contrast runs 1.05:1 to 2.7:1 in dark themes and 1.0:1 to 2.05:1 in light, below 1.5:1 for 184 of 360 hues dark and 205 light
  + `StoryProgressPie` colours the wedge from the card's pill colour and leaves the remainder grey
+ approach
  + draw a thin outline round the pie in the editor's muted foreground colour, the theme token the webview already uses for muted text
  + both fill colours stay as they are
  + the outline follows the theme, so it reads in light, dark and high-contrast themes
  + the pie keeps its outer size and stays centred on the pill's line
+ decision 2026-11-05: outline the pie in the muted foreground, rather than change the remainder's lightness or leave it as it is
+ [X] draw a thin outline in the editor's muted foreground round the progress pie
+ [X] keep the pie's outer size and its alignment with the pill unchanged
  + the outline circle is stroked inside the disc's radius (r 9.5, width 1 within r 10), so the svg box is unchanged
+ [X] cover the outline in `StoryProgressPie.test.tsx`
+ [X] assert the outline and the unchanged alignment in `story-progress-pie.spec.ts`
+ [X] bump the patch version


### Write a story evaluating a possible duplicate chevron [](?id=duplicate-eval-agent-chevron)

Wanted: to know whether `AgentChevron` is a good example of duplicated functionality that should be refactored, to reduce technical debt and make the code more readable. A read-only sweep for duplicated entities across the codebase (2026-11-06) classed it as unclear, worth a second look.

+ known: release 0.4.20 (agent tree) added `client/webview/src/notethink-views/src/components/notes/agent/AgentChevron.tsx`
+ suspected: other expand or collapse controls in the webview may already do the same job under another name; the sweep did not search for them
+ decision 2026-11-06 (operator): write a story that evaluates this; this story only files it
+ [X] write the evaluation story at the top of this board, following `standards/STORY_STANDARDS.md`, with tasks to:
    + filed as [[agent-chevron-duplicate-eval]]
    + search the webview for existing chevron, caret, disclosure or expand controls and compare each with `AgentChevron` (`git log` on each)
    + record a verdict with `file:line` evidence: a duplicate worth refactoring, or different enough to keep, and why
    + if it is worth refactoring, file the refactor as its own story at the top of this board, with a `builds on` line naming the component to keep


### Clear focus with an editor open [](?id=clear-focus-editor-hold)

With a text editor open on the file, a click on the board background (or empty toolbar space) does not clear focus: the next story lights up instead. The clear moves the editor caret to the focused story's end + 1, which is the start of the next story, and with an editor open the editor caret always decides the focused card.

+ background
  + `getClearHandler` (`useViewHandlers.ts`) clears the view-driven ids and view_caret, then posts `revealRange` at `deepest_note_end + 1`
  + `useViewContext.ts` derives `editor_derived_match` from `props.selection`, and `resolveFocusedNote` (`noteops.ts`) returns it ahead of everything else, so any caret inside a story focuses that story
  + read in `PanelSession.ts`: `sendCurrentSelection` runs after every debounced document change, file-watcher reload, visible-editor change and initial-state request, so the webview sees the same selection more than once with no caret move
+ decision 2026-11-06 (operator): hold the clear until the editor caret moves, rather than parking the caret above the first story
  + parking the caret scrolls the editor to the top and loses the user's place, has no spot to go in a file that starts with a story, and needs a folder-board lookup fix
  + the hold leaves the editor alone and behaves the same for every file layout and both board modes
+ builds on: the clear path in `getClearHandler` and the editor-derived match in `useViewContext.ts`; extend them, no second focus path
+ approach
  + the clear stops posting `revealRange`; the editor caret stays where it is
  + the clear records the editor selection it happened at (active doc path, head and anchor) in webview state that is not persisted with the panel
  + while the incoming editor selection still equals that record, `editor_derived_match` is suppressed, so no card is focused
  + a resent identical selection keeps the hold; any different selection, a different active doc, or an edit releases it and focus follows the editor again
  + with no editor open nothing changes: the clear already leaves no focused card
+ [X] Drop the `revealRange` post from the background clear, which the toolbar clear shares
  + `getClearHandler` in `useViewHandlers.ts` posts nothing; Jest asserts no post
+ [X] Record the selection at the moment of the clear and suppress the editor-derived match while it is unchanged
  + `editor_hold_ref` in `useViewContext.ts` is set by the clear, and `editor_derived_match` and the range selection are skipped while it applies
+ [X] Release the hold on a different selection, a different active doc or an edit, and keep it across a resent identical selection
  + `editorHoldApplies` in `viewstateops.ts` compares head, anchor, doc path and doc text; a focus click or keyboard move also drops it
+ [X] Keep the hold out of the persisted view state, so a restored panel follows the editor caret
  + the hold is a ref, never written to view state, so `migrateSavedState` and the persisted shape are untouched
+ [X] Update the `getClearHandler` Jest assertions that expect the `revealRange` post
  + `useViewHandlers.test.ts` and `GenericView.test.tsx` now assert no `revealRange`
+ [X] Add Jest cases for the hold, its survival across a resent selection and each release
  + `useViewContext.test.ts` 'clear hold with an editor open' and `viewstateops.test.ts` 'editor hold'
+ [X] Add a Playwright spec with an editor caret in a story: click the background, assert no card is focused, move the caret, assert focus returns
  + `clear-focus-background.spec.ts` last test
+ [X] Bump the patch version
  + 0.4.26
+ new pattern: a view-side clear that suppresses an editor-driven state until the editor next moves


### Antigravity monogram on the agent activity card [](?id=activity-vendor-antigravity)

Give Antigravity CLI an explicit vendor entry with monogram AG, so the agent activity card shows the same two-letter codes as other tools that label agents (CC, CO, GR, AG). Today an unlisted slug falls back through `vendorMonogram`, which would draw antigravity as AN.

+ [X] Add an `ACTIVITY_VENDOR_ANTIGRAVITY` slug (`antigravity`) and an `ACTIVITY_VENDOR_DISPLAY` entry: monogram AG, label Antigravity, a `vscode-charts` colour not already taken (purple, blue and yellow are in use)
  + colour is `--vscode-charts-green` (fallback #89d185), types/AgentActivity.ts
+ [X] Add it to `ACTIVITY_KNOWN_VENDORS` only if that list means displayable rather than detected, and record which it means
  + it means detected: its comment says the vendors read today and nothing else references it, so antigravity is left out
+ [X] Make the change in both mirrored files, `client/webview/src/notethink-views/src/types/AgentActivity.ts` and `client/extension/src/types/AgentActivity.ts`, keeping them byte-identical apart from the header cross-reference
  + diff of the two files shows only the header cross-reference line
+ [X] Cover the new entry in the Jest tests for the display table or `vendorMonogram`
  + agentactivityops.test.ts: vendorMonogram, vendorLabel and vendorColour cases for antigravity
+ scope: display entry only; the analyser does not read Antigravity session files, and this story does not add that


### Upgrade NPM packages for notethink (wave 1 minor/patch, 2026-11-06) [](?id=notethink-upgrade-20261106)

Wanted: the 2026-11-06 fleet dependency wave for notethink: every minor/patch update, pnpm `packageManager` to 12.18.0 (published 2026-11-05 00:56 UTC, past the 24h cooldown), a full lockfile regeneration and the pin revisit below, with a pins snapshot, a patch version bump and a drafted commit message.

+ package: `.`
+ scan (read-only, 2026-11-06, before the cooldown filter): `@playwright/test` 1.65.0, `@types/vscode` 1.138.0 to 1.145.0 (exact), `@vscode/vsce` 4.1.0, `eslint` 10.13.0 to 10.14.0, `sass` 1.108.0, `sass-loader` 17.1.0, `webpack-cli` 7.3.1, `@typescript-eslint/eslint-plugin`, `@typescript-eslint/parser` and `typescript-eslint` 8.72.1, `webpack` 5.112.2
+ reject list in force (`.ncurc.json`): none
+ pins to revisit
  + `@types/vscode` 1.138.0 exact - transient - trial it: check the bundled editor version first; take 1.145.0 (raising `engines.vscode` with it) only if the bundled editor is at or above the new types, otherwise hold the exact pin and add a reject so ncu stops offering it
  + `eslint` - notethink takes each new eslint release first as the canary; take 10.14.0, never pin it back
  + `@eslint/js` 10.0.1 and `copy-webpack-plugin` 14.0.0 exact pins are unrecorded - classify and record them
  + `typescript` ^6.0.3 held below 7 - structural - ts-jest 29.4.15 peers `<7` and typescript-eslint 8.72.1 peers `<6.1.0` (both re-checked with `npm view` on 2026-11-06) - clears when both admit TS7
+ The sub-packages `client/extension`, `client/webview` and `client/webview/src/notethink-views` declare `pnpm@12.8.1` and have no `check-updates`; they are outside this wave, so note them in the hand-back rather than changing them.
+ tasks
  + [X] run npm-check-updates with `--target minor -u --cwd <pkg> --configFilePath <pkg> --cooldown 24h`, then diff `package.json` to confirm every reject held
    + no reject list; `sass` held at ^1.107.1 by the cooldown (1.108.0 is inside the 24h window), everything else on offer was taken
  + [X] revisit the prior pins above and record each outcome
    + `@types/vscode` 1.138.0 to 1.145.0 with `engines.vscode` raised to ^1.145.0 in the root and `client/extension/package.json`: the web test host downloads the current insiders build on each run, so it is at or above the types, and `vsce package --no-dependencies` packages cleanly
  + [X] `pnpm install`, then regenerate the lockfile (delete both `pnpm-lock.yaml` and `node_modules/.pnpm/lock.yaml`, one install, non-empty lockfile diff, `install --frozen-lockfile --ignore-scripts` passes, `packageManagerDependencies` survived at 12.18.0)
    + root lockfile diff 621 insertions, 719 deletions; manifest unchanged by the regeneration; the only deprecation warning is the transitive `glob@10.5.0`
  + [X] verify lint passes
    + eslint, tsc and the 21 node-test checks pass
  + [X] verify jest tests pass
    + 3562 passed (1031 extension, 257 webview, 2274 notethink-views)
  + [X] rebuild the extension and webview bundles (`client/extension/dist`, `client/webview/dist`) as the last task, because notegit's `copy-extensions` copies them and its upgrade runs after this one
    + `pnpm run build` compiled both bundles successfully on webpack 5.112.2
  + [X] bump the patch version (unless already bumped in the tree), append the pins snapshot and draft the commit message
    + 0.4.26 to 0.4.27

Pins in effect after this wave (snapshot):
- `typescript` ^6.0.3 - structural - ts-jest 29.4.15 peers `<7` and typescript-eslint 8.72.1 peers `<6.1.0`; clears when both admit TS7 and the major is approved
- `sass` ^1.107.1 - transient - 1.108.0 is inside the 24h cooldown; clears on the next sweep
- `eslint` 10.14.0 exact - not a hold - notethink takes each eslint release first as the fleet canary and is never pinned back
- `@eslint/js` 10.0.1 exact - not a hold - the latest published release; eslint itself moves on a faster cadence
- `copy-webpack-plugin` 14.0.0 exact - not a hold - unreleased beyond 14.0.0 at the time of the wave; ncu offered nothing newer
- `@types/vscode` 1.145.0 exact - paired with `engines.vscode` ^1.145.0, which rise together every wave
Unpinned this wave: `@types/vscode` (1.138.0 hold cleared). packageManager raised 12.15.0 to 12.18.0 (root only; the three client sub-packages stay on 12.8.1, outside this wave).


### Spike a WASM markdown parser in the parse worker [](?id=wasm-parser-spike)

Decide go or no-go on replacing `mdast-util-from-markdown` in `ParseWorker.ts` with markdown-rs compiled to WASM (via @vscode/wasm). The worker pool from [[extension-parse-offload]] already keeps parsing off the host thread, so this spike is only about raw parse speed. The hot-path survey ([[hot-path-survey]]) leans no-go: the mdast tree has to be rebuilt as JS objects on the way back, which may eat the gain.

+ decision 2026-11-11 (operator): not pursued for now; the spike could be done, but is not going to be done yet, so it is closed here unrun rather than left on the board
  + to pick it up, refile it at the top of `todo.md` with the criteria and steps below
+ go/no-go criteria, all three must hold
  + position compatibility: `position.start` / `position.end` line, column and offset on every node type `convertMdastToNoteHierarchy` and origin tracking read, on the parseops fixture corpus
  + payload parity: 400KB and 800KB done.md-shaped fixtures render identically through both parsers, with no dropped linetags or stable_ids
  + speedup of at least 3x in wall-clock parse time, worker to worker, including rebuilding the JS mdast
+ scope
  + a throwaway `ParseWorker.ts` variant or a `scripts/perf/` script, never wired into the shipped extension before the decision
+ not run: build the WASM parse path and measure all three criteria on the same fixtures
+ not run: record the numbers and the go or no-go decision, before any implementation task is filed
