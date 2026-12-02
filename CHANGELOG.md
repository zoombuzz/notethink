# Change Log

All notable changes to the "notethink" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [0.4.69] - 2026-12-02

### Changed

- The build target line is easier to drag. No board line's text can be selected any more, and a press anywhere in the gap the line sits in, its label included, drags the line and never selects text or starts a card drag. The line thickens to the band between groups when you hover or focus it, in columns and in rows.
- The line can be dragged again the moment it is drawn in its new place, so a long move can be made as several short drags in a row. It was unmovable until the host's next activity update arrived, because its place came from that update; it now comes from the board file.
- A move of the build target line now shows on the one spinner at the top, and nothing is drawn beside the line: the extra spinner and the message saying where the line moved are gone. A move the host refuses, or that is never drawn, is listed under the Warnings tab, which now also shows for a failed move and flashes when one arrives (not under reduced motion).

## [0.4.68] - 2026-12-02

### Fixed

- The real-host test for moving the build target line by key no longer fails intermittently: after a move the line is drawn first as a plain rule and then as the movable one, and the test now waits for the movable line before focusing it. No change to the extension.

## [0.4.67] - 2026-12-02

### Changed

- The release script `sh/git/merge-main.sh` now refuses to run when the working tree has any uncommitted change, naming the files, before it checks the package, fetches or moves `main`, so a published package always matches a commit on `main`. No change to the extension.

## [0.4.66] - 2026-12-02

### Changed

- The release script `sh/git/merge-main.sh` now reads its arguments: `--help` or `-h` prints usage, and any other argument is refused with an error before anything is fetched, pushed or published. Run with no arguments it releases as before. No change to the extension.

## [0.4.65] - 2026-12-02

### Changed

- Contributor documentation trimmed to the rules and pointers a reader cannot see from the source, and the stock extension quickstart removed. No change to the extension.

## [0.4.64] - 2026-12-02

### Changed

- Cards are now draggable by default on every view type and group-by axis, one rule leaving out only a card no file holds. A card on a board grouped by first level folder, such as Next up by project, can now be dragged within its own project, where before the whole drag was turned off. The drop follows the Drag reorder setting: it moves the story's own text in its file, or under `Updates line tags only` writes ordering linetags. A drop never writes `nt_first_level_folder`, and a release over another project's group is refused, so a drag never moves a story between files: the card goes back with no message and nothing is written. A session card, which no file holds, is not draggable and takes no ordering weight.

## [0.4.63] - 2026-11-30

### Changed

- Dragging a card now moves the story's own text to the drop in its file, and writes no ordering weight: a card dropped into another group has that group's linetag written in the same edit. Cards are shown in file order, and `nt_kanban_ordering_weight` linetags already in a file are neither read nor removed. A new Drag reorder setting (`notethink.settings.view.specific.kanban.dragReorder`) chooses between `Updates file order`, the new default, and `Updates line tags only`. To restore the old behaviour, set Drag reorder to `Updates line tags only` (`dragReorder` set to `linetags`). A move is refused, with a notice and no change, when the file changed since the board was drawn.
- A board whose file has no build target line now shows one at the top of each column, labelled build target, as a reminder that nothing is building for the project. Drag it to a gap and confirm to write it into the file; a board sorted away from file order draws it but cannot move it.
- Where the build target line and the ready to push line fall in the same gap they are now drawn as one line, `build target & ready to push`. Dragging it moves the build target line alone.
- A divider labelled `batch`, or tagged `nt_divider=batch`, is now drawn as the batch line: highlighted like the build target line, in its own stroke, and not draggable. A story's sent tag no longer places any line.
- The build target line written in a board is now the line you drag: the older build line, and the idle form of it, are no longer drawn, so a column never shows two build lines or one only some columns draw. A coordinator builds every story above the build target line and nothing below it (the lowest line when a board has several), and a `sent` tag grants nothing. Dragging it, or using the arrow keys, Home and End, opens a confirmation asking to move the line to include the story above the drop in the next build, and confirming moves the line's own text to just below the story above the drop, with two blank lines either side, adding or removing no tag. It cannot go above the ship line or a story in flight, and a board that changed since the drag began is refused. Reload the window after updating, since the extension host changed.
- Confirming a move of the build target line now shows a spinner beside the line until it is drawn in its new place, then a message saying it has been moved to include that story in the next build (or is at the top of the board, so nothing is). The confirmation no longer counts stories or lists the ones left out. A move that is refused, or not drawn within about six seconds, stops the spinner and says the line could not be moved.
- The Target body ratio now offers 1 : 0.6 and 1 : 0.8 for shorter card bodies, listed first, and starts at 1 : 1 where it started at 1 : 1.4. A ratio you have already chosen keeps its value.
- A list item that has a nested list now shows a chevron in place of its bullet and keeps the nested list folded until you open it, in every view. An item with no nested list keeps its bullet, and whether an item is open is remembered per view, never written to the file.
- A story's sections (every heading below the story's own, such as Questions, Tasks, Review, Release and Background) are now folded under a chevron, contracted until you open them, in every view; a story that has sections draws its bullets plain, and a build target line below such a story is drawn once, between the cards, never inside one.
- The virtual caret is now dropped when its line is hidden or its story loses the highlight: after a section or bullet holding it is contracted (which now closes it), after clicking off a story onto empty board space, and when the story leaves the view. It stays off until the editor's caret next moves, and your editor's own caret is never touched. Clicking empty board space now also un-highlights the story in boards opened with the automatic view type.
- A story's progress pie and its task count now include the boxes inside its sections, which they skipped, so a story whose tasks all sit under Tasks shows its real progress while those sections are folded.
- An opened chevron, on a section or a list item, now sits on the same edge as the text above it, where it was drawn about two pixels to the left of it.

### Fixed

- Moving a story whose file has a heading underlined with `===` or `---` after it no longer takes that heading, and the text under it, along with the story: such a heading now ends the story, as a `#` or `##` heading does.
- The message that says the build target line has been moved is no longer lost when the board redraws its lines just as the move lands.

## [0.4.62] - 2026-11-30

### Changed

- On a board in columns, the standard height now applies to a card's body, not the whole card: the body is cut at the card's width times the Target body ratio (renamed from Target card ratio, with every saved value kept), so a card with a long title or many linetags stands taller than its neighbours and shows as much of its story. Fewer cards fit on a screen as a result. Rows keep the whole-card height.
- A clipped card now opens at the top of its story by default, where it used to open at the next incomplete task. To restore the old behaviour, set Body display to "Next task" in the card settings (`notethink.settings.card.specific.card.bodyDisplay` set to `nextTask`). A focused caret in a hidden line still reveals that line under both values.

## [0.4.21] - 2026-11-03

### Changed

- A story's progress pie fills in the colour of the card's project pill and sits on the pill's line at the pill's height, so the two read as a matched pair of dots at the top of each card. The unfilled part stays grey, and a card with no project pill keeps the green pie as before.

## [0.4.20] - 2026-11-03

### Changed

- The agent card's subagents read as a VS Code tree: each agent with subagents has a chevron to expand and collapse them, is expanded while it is working or waiting, and its state-coloured rail runs down the whole group. Every finished subagent sits behind one "Show N finished subagents" item. The rows carry the tree roles and answer Right and Left, and a collapse or expand you chose is kept as the card updates.
- An agent row's header is quieter: the session's name, then the clock, then the model, with the live line (the current command or prompt) on its own line under it. A working or waiting agent no longer repeats "Working" or "Waiting on you" (the rail colour and the story's headline say it, and screen readers still read it), every other state keeps its label, and on a narrow card the model drops out first, then the clock, while the name stays.
- A session transcript over 64 MB is now read from its newest end instead of being refused as too large: the last 64 MB, from a whole line, is analysed, and its row says "newest part only" beside the clock because its usage and time cover only that part. A long-finished oversized session reads as ended like any other, so it no longer keeps a card of its own.

## [0.4.19] - 2026-11-03

### Added

- A story at `doing`, `code-review` or `testing`, or with an agent working on it, shows a small pie beside its headline in the card, sticky and agent card types, labelled "n% complete". The figure is a coordinator's estimate where one is recorded, else the story's `progress` linetag, else its ticked task boxes; hovering names the source, and the pie sweeps to a new value unless reduced motion is on.

- A Claude Code session that launched subagents shows them as a tree in the agent card: each subagent is indented under its session on its own rail, with its model, state, run time, title and tokens, finished ones dim and the earlier ones fold behind a count. The session's row also shows its name.

- An agent registered in the thinkersync agent registry now shows on the board, whatever its vendor. A working coordinator appears on its story's card before it has written anything, an agent NoteThink has no reader for draws as a row with its name, vendor mark, state and story, and a `working` entry that nothing backs up reads Stale. NoteThink only reads the registry, and only for repositories in the open folder.

### Changed

- A coordinator's progress entry for a story counts as its latest activity when a board orders its groups newest first.
- The agent card lists a story's linetags, such as its status and time tags, under the headline, as the ordinary card does.
- An agent card for a session on no story is headed by the vendor's mark and the session's name, such as `CC my-session`, in the vendor's colour, instead of the vendor slug and project.

### Fixed

- A `progress` linetag with no `progress_max` or `progress_unit` beside it no longer breaks the card that shows it.
- An idle agent no longer moves its project's column on a board grouped by project, and an agent session that has ended no longer draws a card.

## [0.4.17] - 2026-10-31

### Fixed

- The published package no longer includes local `.env` files; the release stops if one would be packaged.

## [0.4.16] - 2026-10-30

### Added

- Opt-in audio capture: set **notethink.settings.audio.endpoint** (User settings only, so a workspace cannot redirect audio) and the viewer can record the microphone in 2 s chunks of 16 kHz mono PCM, which the extension sends to that endpoint. With the setting empty, the default, nothing is captured or sent. An optional bearer token is kept in secret storage through **NoteThink: Set Audio Endpoint Token**.
- A recording control in the viewer's header bar: a "Record audio" toggle, a red dot while recording (still under reduced motion), and "Microphone unavailable: {name}" when the microphone is refused. Capture runs only while a dot is showing.
- The control appears only where the viewer's frame can use the microphone. Desktop VS Code does not give webviews the microphone, so it shows no control there; the reason is written to the NoteThink output channel.
- Releases are also published to Open VSX, for VSCodium and other compatible editors.

## [0.2.2] - 2026-05-16

### Changed

- Renamed the custom-editor `viewType` (`notethink.notethink` → `notethink.viewer`) and the command id (`notethink.openview` → `notethink.openViewer`); the command's display label is now **NoteThink: Open Viewer** (all locales). Migration: a markdown file that was pinned open with the previous NoteThink custom editor reopens in the plain text editor once after updating - reopen it via "Open With… → NoteThink" or run **NoteThink: Open Viewer**. No user settings or files are affected.
- Refreshed the extension icon and wordmark (`media/icon.png`, `docstech/design/logos/`).

### Fixed

- README install instructions corrected for the published Marketplace listing: real "From Marketplace" steps (search / `code --install-extension NoteThink.notethink`) replacing the stale "Not yet published" note, version-agnostic `.vsix` filenames, and removal of the obsolete "single file view" / "placeholder icon" known-limitations bullets.

### Removed

- Deleted 20 stale in-place `tsc` artefacts (`client/extension/src/**/*.js` + `.js.map`) that were committed, no longer regenerated, and unused (webpack bundles from `.ts`); added a `.gitignore` rule so they don't return.

## [0.2.1] - 2026-05-15

### Security

- Hardened the webview→extension-host trust boundary: webview-supplied file paths are now validated against the workspace (containment + `.md` check) before any open/edit, `setIntegration` rejects out-of-workspace directories, `openExternal` is restricted to `http`/`https`/`mailto`, and Mermaid `securityLevel` is pinned to `strict`

### Fixed

- Build: added the missing `@types/debug` dev dependency so the extension type-checks in a clean install (CI lint no longer fails on `TS7016`)

### Changed

- `merge-main.sh` now auto-publishes to the VS Code Marketplace on merge to `main` (version-guarded)

## [0.1.60] - 2026-05-15

### Changed

- Marketplace publisher rebranded from `ZoomBuzz` to `NoteThink`; the extension ID is now `NoteThink.notethink`
- Custom editor viewType renamed `zoombuzz.notethink` → `notethink.notethink`
- Homepage now points to https://notethink.com

### Added

- Extension icon for the marketplace listing - final NoteThink logo (`media/icon.png`, 256×256; SVG source `docstech/design/logos/notethink-icon.svg`, drafts in `docstech/design/logos/variants/`)
- `publish:marketplace` npm script - non-interactive `vsce publish` via a puppet-provisioned PAT env var (no `vsce login`)

## [0.1.1] - 2026-02-24

### Fixed

- Second click on a focused note no longer blanks the webview - the view stays intact and the note becomes selected
- Dragging a kanban card no longer opens a duplicate text editor - edits are applied to the existing editor (or silently via WorkspaceEdit if no editor is visible)
- Dragging a kanban card to the "Untagged" column now removes the status tag entirely, instead of writing a literal `status=untagged` value (which caused a duplicated Untagged column)
- Notes starting at document offset 0 now correctly handle click selection (fixed falsy-zero bug with `||` operator)

### Added

- Error boundary component - if a view crashes due to malformed data, a fallback UI is shown with error details instead of a blank webview
- Kanban view: inline editing of linetag values via drag-and-drop now correctly removes tags when returning to default state

## [0.1.0] - 2026-02-18

### Added

- Custom markdown editor that renders `.md` files as structured, interactive note hierarchies
- MDAST-to-NoteProps transformer (`convertMdastToNoteHierarchy`) for converting parsed markdown into nested note structures
- Structured note rendering via `DocumentView` with `GenericNote`, `CodeNote`, and `MarkdownNote` components
- File watching with 250ms debounce for live updates when markdown files change
- GFM support (tables, strikethrough, task lists, footnotes) via `mdast-util-gfm`
- Frontmatter parsing via `mdast-util-frontmatter`
- "NoteThink: Open View" command and "Open With..." context menu integration
- Nonce-based CSP for webview security
- Debug logging via the `debug` library

### Known Limitations

- Read-only: no editing support yet
- No multi-document navigation (single file view only)
