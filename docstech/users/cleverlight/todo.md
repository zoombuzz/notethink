# Todo [](?nt_view=kanban)


### Upgrade NPM packages for notethink (wave 1 minor/patch, 2026-11-06) [](?id=notethink-upgrade-20261106&status=code-review)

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


### Chief-of-staff workflow pack [](?id=chief-of-staff-pack)

Someone running coding agents against stories in a `todo.md` has no ready-made way to ask an agent "what should be worked on next?" or "what do I need to do right now to keep the agents busy?", or to watch that work on a board. This story ships a workflow pack in `workflows/chief-of-staff/`: two agent skills, the story rules they rely on, and a board that opens in NoteThink, where each step links to the markdown that drives it.

+ approach
  + layout: `todo.md` (the board, `# Todo [](?nt_view=kanban)`), `AGENTS.md`, `CLAUDE.md`, `README.md`, `skills/what-next/SKILL.md`, `skills/me-now/SKILL.md`, and a script that moves a finished story to `done.md`
  + `AGENTS.md` holds the content, so every agent reads it; `CLAUDE.md` holds only `@AGENTS.md`
  + board stories: install the skills, run `/what-next`, run `/me-now`, let the agent keep the board; each links to the file it describes, so a click opens that markdown in the viewer
  + the skills are written for any repo: they find `todo.md` and `done.md` relative to the workspace, and name no user, path or project outside the pack
  + the board opens signed out in a browser through notethink.com's app route for public GitHub files, which needs [[single-file-kanban-auto-view]] fixed and notethink.com's default view set to auto
+ what `AGENTS.md` > How stories work carries, the subset of the rules these skills depend on
  + encoding: `###` stories under `# Todo` or `# Done`, a `[](?status=...&id=...)` heading linetag, `+ [ ]` and `+ [X]` tasks, exactly two blank lines around each story
  + priority is position: the top story is next, and a new story goes in at the top
  + states: untagged, `doing`, `code-review`, `testing`, done; set `doing` on starting, and tick each task the moment it is done
  + an advance is a claim: the work exists, every box is ticked with evidence, and nobody narrows a story to pass
  + the move to `done.md`: append at the end, strip `status=`, keep the other keys, refuse while any box is open
  + `[](?work=manual)` marks only what no agent can do, and `+ manual:` lines are checks, not tasks
  + content shape, decision lines, phases as separate stories, and `[[slug]]` references to a pinned `id=`
  + left out: rules that only make sense with tooling the pack does not ship, such as a coordinator, a review bus, multi-repo runs, time-taken tags, and machine or server setup
+ sanitise: everything in the pack is published, so it is checked before it is committed
  + a Jest scan over `workflows/` catches absolute home paths, emails, IP addresses and host:port pairs, analytics ids, secret-shaped strings, links that leave the pack, and em or en dash glyphs
  + the scan takes an optional terms file from outside the repo, for names that must not appear but cannot be listed publicly, and reports matches masked
  + quotes and process narrative are still a judgement, per `AGENTS.md` > This repository is public
+ [ ] write `AGENTS.md` with the How stories work section, and a `CLAUDE.md` holding only `@AGENTS.md`
+ [ ] write `what-next` and `me-now` as repo-local skills that point only at files in the pack
+ [ ] add the move-to-done script with Jest tests for the append, the `status=` strip, the open-box refusal and a dry run
+ [ ] write the board `todo.md` and `README.md`, each story linking to its file
+ [ ] add the sanitise scan as a Jest test over `workflows/`, with a test proving each pattern is caught and the terms file is masked
+ [ ] confirm in VS Code that each board link opens its markdown in the viewer
+ [ ] once pushed, open the board signed out through notethink.com's app route and confirm columns render and links open, in the same run
+ [ ] bump the patch version


### Evaluate AgentChevron as a duplicate expand control [](?id=agent-chevron-duplicate-eval)

Question: is `AgentChevron` (`client/webview/src/notethink-views/src/components/notes/agent/AgentChevron.tsx`) a duplicate of another expand or collapse control that is worth refactoring, to reduce technical debt and make the code more readable?

+ known: release 0.4.20 (agent tree) added `AgentChevron.tsx`
+ suspected: other expand or collapse controls in the webview may already do the same job under another name; nothing has searched for them yet
+ [ ] Search the webview for existing chevron, caret, disclosure or expand controls and compare each with `AgentChevron` (`git log` on each)
+ [ ] Record a verdict with `file:line` evidence: a duplicate worth refactoring, or different enough to keep, and why
+ [ ] If it is worth refactoring, file the refactor as its own story at the top of this board, with a `builds on` line naming the component to keep


### Coordinators beside boards in folder and project views [](?id=coordinator-views)

The `agent` card shows which sessions are editing a story, but not the long-lived coordinator that owns a repo's board. With many repos open under one folder, the operator cannot see which repos have a coordinator, what state each is in, or message one without leaving the board.

+ background
  + a coordinator is the long-lived agent session that owns one repo's board and working tree on one machine
  + each coordinator registers itself on its machine with one `agent.json` (repo path, machine, agent kind, mailbox, state, binary version, open convoys)
  + the registry, the mailbox and the envelope are public interfaces defined by thinkersync, a separate open-source project whose stories live in its own repo
  + this story extends the Agent activity section of `README.md`, which reads vendor session files; the registry is a second, separate source
  + order: this follows the coordinator rollout, which creates the registry entries and mailboxes this story reads
+ approach
  + folder view: NoteThink open on a folder lists every registered agent whose repo path is inside that folder, beside that repo's board
  + project view: NoteThink open on one repo lists the one agent whose repo path is that repo
  + show only: NoteThink never starts, stops or restarts an agent, and a repo with no registered agent shows none
  + each agent row shows its state, current story, binary version and open convoys, read from the registry
  + sending writes an envelope into the agent's mailbox on the same machine, from the board or from a card
  + the `[](?coord=<host>)` target marker renders as a line on the board that can be dragged
  + dragging the line moves the marker between story headings; a keyboard path does the same (PATTERNS.md > Accessible drag and resize affordances)
  + open convoys and their operator steps show on the story they belong to
  + over Remote-SSH the web-worker extension host runs locally but reads the remote machine's files through the workspace file system, so it reads that machine's registry
  + desktop only, like the `agent` card, because a browser host has no file access
+ [ ] add a registry reader that lists `agent.json` entries and filters by repo path inside the open folder
+ [ ] add a list of registered agents with their state to the folder view and the project view
+ [ ] add a "send to agent" action on the board and on a card that writes an envelope to the agent's mailbox
+ [ ] render the `[](?coord=<host>)` marker as a draggable line, rewriting the linetag on drop
+ [ ] add a keyboard path that moves the target line without dragging
+ [ ] show open convoys and operator steps on their stories
+ [ ] cover the registry filter, the envelope write and the marker move with Jest tests
+ [ ] cover the folder view, the project view and the draggable line with Playwright tests
+ [ ] extend the Agent activity section of `README.md` with the registry source and the show-only rule
+ [ ] bump the patch version


### Send envelopes between machines through a sync service [](?id=coordinator-sync-client)

Story [[coordinator-views]] reaches agents on the same machine only. An agent on another machine is out of reach unless the operator opens a second window there. This story adds delivery between machines, through a sync service chosen in a setting.

+ background
  + the sync client and the per-instance process belong to thinkersync, a separate open-source project; this story only uses them
  + dependency: delivery between machines cannot be built until thinkersync's client library exists, so this story waits on it
  + an instance is one NoteThink instance: a VS Code window on a folder, or the browser workbench
  + each instance runs its own thinkersync client and process, and stays independent of other instances on the same machine
+ approach
  + a VS Code setting names the sync service, defaulting to notethink.com
  + the extension starts and stops one client process per instance, and the views from [[coordinator-views]] list agents from other machines the same way as local ones
  + an envelope for an agent on another machine goes through the chosen service; one for a local agent still goes straight to its mailbox
  + the view shows whether the chosen service reports that it holds nothing for this instance
  + a service that is unreachable leaves local sending working and says so beside the remote agents
+ [ ] add the sync service setting with notethink.com as its default, and document it in `README.md`
+ [ ] start and stop one thinkersync client process per instance
+ [ ] route envelopes for agents on other machines through the chosen service
+ [ ] show remote agents beside local ones, marked by machine
+ [ ] show whether the service holds nothing for this instance
+ [ ] state the network use in the Agent activity section of `README.md`, which today says NoteThink reads no network endpoint for agent activity
+ [ ] cover the setting, the process lifecycle and the routing choice with Jest tests
+ [ ] bump the patch version


### Watcher applies dependency and config changes [](?id=watch-restarts-on-config)

`pnpm run watch` recompiles on source changes, including those a `git pull` lands. A pull that changes a `package.json`, a `pnpm-lock.yaml`, `webpack.config.js` or a `tsconfig*.json` is not applied: the bundles keep building against stale config or modules until someone restarts the watcher by hand.

+ background
  + `watch` is `SELFINSPECT_ENV=dev webpack --watch` (`package.json` scripts); it logs to `test-results/dev.log`
  + inferred, untested: webpack watches only its module graph, so it never re-reads `webpack.config.js` or ts-loader's `tsconfig`
  + there are four lockfiles: root, `client/extension`, `client/webview` and `client/webview/src/notethink-views`, the last three installed by the root `postinstall`
  + no PATTERNS.md entry for a self-restarting watcher; new pattern
+ approach
  + a `scripts/watch.mjs` supervisor runs webpack in watch mode as a child and watches the config and dependency files itself
  + a lockfile or `package.json` change stops webpack, runs `pnpm install --frozen-lockfile`, then restarts webpack
  + a `webpack.config.js` or `tsconfig*.json` change restarts webpack only
  + changes are debounced, so a pull touching many files causes one restart
  + a failed install is logged loudly and webpack is not restarted against half-installed modules
  + SIGTERM and SIGINT are forwarded to the child, so stopping the watcher by PID stops everything
+ [ ] add `scripts/watch.mjs` and point the `watch` script at it, keeping `SELFINSPECT_ENV=dev`
+ [ ] keep the child's command line matching `webpack --watch` with the repo root as cwd, which is how a running watcher is found
+ [ ] cover the decision logic with tests: which changed path means install and restart, restart only, or nothing
+ [ ] verify against a running watcher: rewrite `webpack.config.js` unchanged, touch a lockfile, and read each restart and the new compile in `test-results/dev.log`
+ [ ] bump the patch version


### Single-file kanban falls back to document view [](?id=single-file-kanban-auto-view)

Opening a file tagged `[](?nt_view=kanban)` through NoteThink: Open Viewer draws a flat document instead of a board whenever the workspace holds other files. View settings resolve to "Auto (Document)" and no columns render.

+ background
  + measured in vscode-test-web, 2026-09-25: the file alone in its workspace resolves "Auto (Kanban)" with 2 columns and 7 cards; the same file among four sibling files resolves "Auto (Document)" with none
  + identical at 18668c3 and on the current tree, so it predates the performance work
  + the Playwright specs miss it because they inject `selectionChanged` directly instead of going through the real open-viewer path
  + inferred, untested: the default "Watch unopened files in viewer" setting may let sibling files outvote the active file's own `nt_view` during auto-resolution
+ [ ] find where auto-resolution picks the view type in current-file mode and why sibling files change it
+ [ ] make a current-file open honour the active file's `nt_view`
+ [ ] add a spec that opens a file through the real open-viewer path in a multi-file workspace and asserts kanban columns render


### Spike a WASM markdown parser in the parse worker [](?id=wasm-parser-spike)

Decide go or no-go on replacing `mdast-util-from-markdown` in `ParseWorker.ts` with markdown-rs compiled to WASM (via @vscode/wasm). The worker pool from [[extension-parse-offload]] already keeps parsing off the host thread, so this spike is only about raw parse speed. The hot-path survey ([[hot-path-survey]]) leans no-go: the mdast tree has to be rebuilt as JS objects on the way back, which may eat the gain.

+ go/no-go criteria, all three must hold
  + position compatibility: `position.start` / `position.end` line, column and offset on every node type `convertMdastToNoteHierarchy` and origin tracking read, on the parseops fixture corpus
  + payload parity: 400KB and 800KB done.md-shaped fixtures render identically through both parsers, with no dropped linetags or stable_ids
  + speedup of at least 3x in wall-clock parse time, worker to worker, including rebuilding the JS mdast
+ scope
  + a throwaway `ParseWorker.ts` variant or a `scripts/perf/` script, never wired into the shipped extension before the decision
+ [ ] build the WASM parse path and measure all three criteria on the same fixtures
+ [ ] record the numbers and the go or no-go decision here, before any implementation task is filed


### Latest folder scan wins [](?id=latest-folder-scan-wins)

Typing a new Include filter can leave the board and the Files drawer showing the result of an older, partial pattern. On 2026-09-25, in a workspace of about 2200 markdown files, `**/{todo,done}.md` showed `(0 in 0 files)` while 22 files on disk match it.

+ background
  + measured: NoteThink.log 11:07:42, first scan with built-in `**/*.md` found 2235 and loaded 200
  + measured: the workspace `.vscode/settings.json` born 11:08:10; its VS Code local history copy holds the three Files-drawer keys with Include `**/{todo,done}.md`
  + measured: a python walk with the same excludes finds 22 `todo.md` / `done.md` files
  + measured in code: each debounced drawer edit posts `setIntegration` (useViewHandlers.ts `handle_apply_filters`)
  + measured in code: `onDidReceiveMessage` does not await `handleMessage`, so two `enterFolderMode` runs overlap (PanelSession.ts)
  + measured in code: `discoverFolderDocs` sets `integration_total_discovered`, then an un-awaited `allSettled` republishes and clears pending
  + measured in code: `loadFolderDoc` rejects only a different folder, never an older scan of the same folder
  + measured in code: `globMatch.ts` already expands `{a,b}`, so the host-side filter is not the fault
  + inferred: a partial-pattern scan finished last and overwrote the full one; the production build does not log enough to confirm
  + `(0 in 0 files)` also renders when discovered equals loaded at zero (BreadcrumbTrail.tsx count label), so the label alone does not prove scan order
+ follows PATTERNS.md > "Empty states": fix the error path before the presentation, so this lands before [[files-drawer-change-defaults]] and any first-run copy
+ [ ] stamp each folder discovery with a generation number in PanelSession
+ [ ] drop a stale scan's findFiles result, its per-file loads, its aggregate payload and its `pending=false`
+ [ ] add an extension test: two deferred `findFiles`, the older resolves last, the board keeps the newer set and discovered count
  + assert payload fields, not the breadcrumb string
  + include one `**/{todo,done}.md` case on the same path
  + do not use `**/{todo` as the only fixture
+ [ ] keep `(X in Y of M files)` when the winning scan is truncated (PATTERNS.md > "Bounded lists say they are bounded")
+ [ ] verify in that workspace: reload the window with Include `**/{todo,done}.md` and confirm stories from 22 files
+ out of scope
  + cancelling in-flight parses from the parse-offload work; a stale scan's results are ignored, not aborted


### Files drawer defaults under Change defaults [](?id=files-drawer-change-defaults)

The Files drawer shows Make user default, Reset to user default and Reset to built-in default all the time, while View settings keeps its default actions in a closed Change defaults disclosure. Every drawer that offers default actions should use that one disclosure.

+ background
  + measured: FilesDrawer.tsx renders `SettingsCascadeButtons` unconditionally in its `drawerMeta` aside
  + measured: `SettingsCascadeButtons.tsx` always enables "Make user default", which applies every NoteThink setting
  + measured: `ChangeDefaultsDisclosure` (SettingsViewDrawer.tsx) is a closed `<details>` with a diverged tally, and disables save when nothing diverged
  + measured: SettingsCardDrawer.tsx has no cascade buttons by design; the default actions cover every setting
  + design: the disclosure sits in the drawer's side column under its File settings title, closed, with the same tally text as View settings
+ [ ] extract `ChangeDefaultsDisclosure` into one shared component, keeping its tally and disabled rules
  + the caller passes the count; the component never computes it
+ [ ] render it in the Files drawer in place of `SettingsCascadeButtons`, closed by default
+ [ ] count the Files tally over the three NODE_FILES keys: includeFilter, excludeFilter, maxNotesPerFile
  + measured: View's count covers only its own rows (SettingsViewDrawer.tsx `diverged_count`), and those rows leave out the NODE_FILES keys (settingRows.ts header)
  + disable save only when none of the three diverged
  + both buttons still write every NoteThink setting; only the tally is scoped
  + do not pass View's count into Files
+ [ ] keep the built-in restore button on the Files drawer only, where a wiped filter must be recoverable
+ [ ] align the Files labels with View settings (Save as user default, Revert to user default)
+ [ ] retire `SettingsCascadeButtons` once nothing renders it, moving its tests to the shared component
+ [ ] extend FilesDrawer.test.tsx and a playwright spec to open the disclosure before clicking a default action
  + include a files-only divergence: Include changed, no view setting changed, save enabled and tally at 1
+ out of scope
  + cascade buttons on the card drawer
  + narrowing the whole-cascade message to file filters only


### Split view: two panes on the view registry [](?id=split-view) [post-v1]

Two views visible at once, such as a document pane beside a kanban pane. The view hierarchy and per-view state this story once asked for already exist; the gap is mounting a second view.

+ goal
  + two views mounted side by side, each scrolling independently and addressed by its own view id
  + a drag handle between the panes resizes the split, persisted like other view settings
+ background
  + the view hierarchy is data already: [[view-registry]] (`viewregistryops.ts`)
  + per-view state exists: `setViewManagedState` / `deleteViewFromManagedState` / `revertAllViewsToDefaultState` (ViewProps.ts) and the `viewStates` map; a second pane is a second entry, not a new state system
  + `parent_view` / `child_views` on ViewProps are declared and read (`useViewContext.ts`) but never written
  + mermaid renders inline as a card type, so "document + mermaid" is no longer a split-view case
+ ordering
  + lands after [[kanban-virtualized-columns]], [[webview-state-persistence-diet]], [[folder-wire-payload-diet]] and [[extension-parse-offload]], since a second pane doubles the costs they bound
+ scope
  + each pane is an ordinary `GenericView` reading its own `viewStates` entry; no parallel render path
  + two panes only; two different view types or two different scopes (current file beside a folder)
+ out of scope
  + more than two panes
+ acceptance criteria
  + both panes render with their own toolbar, breadcrumb and drawers
  + the split ratio and both panes survive a reload
  + closing a pane leaves no stranded `viewStates` entry
  + `pnpm run check` green
+ [ ] build the pane container: a CSS split with a drag handle around two `GenericView` mounts
+ [ ] route add-pane and close-pane through the existing view-state handlers
+ [ ] populate `parent_view` / `child_views` for the pane relationship, or delete them as dead code
+ [ ] persist the split ratio and each pane's view id across reload
+ [ ] add jest: each pane resolves its own view state; closing a pane removes exactly its entry
+ [ ] add playwright: open a second pane, resize, reload, both panes and the ratio survive
