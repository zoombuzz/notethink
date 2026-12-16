# Todo [](?nt_view=kanban)


### Move the board folder to cleverlight [](?status=code-review&received_from=session:coord-fleet-shared)

A personal name reached readers of the public notethink repo through the old board folder under docstech/users/ and through two sample git identities in tests. The board now lives in docstech/users/cleverlight/ and the tree holds no personal name in a path or sample identity.

#### Tasks

+ [X] Move the old personal board folder under docstech/users/ to docstech/users/cleverlight/ with git mv, and fix every reference to it (AGENTS.md, CODING_STANDARDS.md, report links, test fixtures) until a grep for the old folder name over the tree finds none
  + `git mv` done; 21 path references in 10 test and source files now name cleverlight, 3 historical paths in done.md updated, final grep over the tree finds none
+ [X] Replace the sample identities at client/extension/src/lib/agentgitreflogops.test.ts:3 and client/extension/src/vscode/agentgitops.test.ts:134 with Sample Author <author@example.com>
  + both lines now read `Sample Author <author@example.com>`; no assertion depended on the old name or email

#### Background

+ lightenna-iac d44200a17 (on origin staging and main) makes every skill script and doc accept either folder, so the rename breaks no gate
+ part of fleet-shared's story Keep the operator's name out of the public repos
+ source: 20261215T175827Z-2ae732
+ sender task id: relay-notethink-rename-cleverlight-20261215


### Keep board cards through edits and accept later ticks [](?status=code-review)

Two faults on a folder board. Cards vanish on each edit of a board file: a folder-mode edit arrives text-only, `resolveFileIntegrationDeclaration` (`client/webview/src/lib/docops.ts`) falls back to `current_file` while `doc.content` is absent, and `useAutoIntegration` then posts `setIntegration current_file`, so the view flips between folder and current_file mode; it came in with release 0.4.5 (0.4.5). Later ticks on a board are refused as stale: `FolderTreeComposer`'s `postMessage` names the hash of the render whose handlers a kept-mounted card holds; it came in with release 0.4.49 (0.4.49).

#### Tasks

+ [X] hold the last integration declaration in `useAutoIntegration` while the opened doc awaits its parse, with Jest cases that fail before the fix and pass after
  + `useAutoIntegration.ts` holds the same doc's last reading while its parse is pending; `useAutoIntegration.test.ts` 'text-only edit' cases (2) fail on HEAD source, pass with the fix
+ [X] read docs through a ref in `FolderTreeComposer`'s `postMessage`, so a kept handler names the file's current hash, with a Jest case that fails before the fix and passes after
  + `FolderTreeComposer.tsx` reads `docs_ref`; `FolderTreeComposer.test.tsx` 'a handler a memoized card kept from an earlier render' fails on HEAD source, passes with the fix
+ [X] bump the patch version
  + 0.4.72 to 0.4.73 in the root `package.json`

#### Background

+ source: 20261215T151528Z-ff7405
+ the fix was prepared and traced outside this repo as a four-file patch (`useAutoIntegration.ts` and its test, `FolderTreeComposer.tsx` and its test) against an earlier commit; its `FolderTreeComposer.test.tsx` hunk needs fitting to the current test file


### Upgrade NPM packages for notethink (wave 1 minor/patch 2026-12-04) [](?status=code-review&received_from=skill:fleet-check-updates)

Package(s): . (repo root package).

#### Tasks

+ [X] run npm-check-updates (wave 1 minor/patch, --cooldown 24h, --configFilePath)
  + took 13 minor/patch updates incl. eslint 10.16.0, pnpm 12.26.0 (12.27.0 held by the cooldown), sass ^1.108.2; no reject list, nothing reverted
+ [X] revisit prior pins (trial-unpin transient holds recorded in the last upgrade story)
  + sass hold cleared (^1.107.1 to ^1.108.2); @types/vscode 1.146.0 taken with engines.vscode ^1.146.0 in the root and client/extension
+ [X] pnpm install, then regenerate the lockfile (double delete, non-empty diff, frozen install passes)
  + root lockfile diff 708 insertions, 687 deletions; manifest unchanged by the regeneration; frozen install passes; packageManagerDependencies survived at 12.26.0; deprecation warnings on transitive glob@10.5.0 and @secretlint/secretlint-rule-preset-recommend@10.2.2, neither a version this wave took directly
+ [X] verify lint passes
  + 0 errors, 6 warnings (the same six as the last close), 21 node-test checks pass
+ [X] verify jest tests pass
  + 4483 passed, 0 failed (1458 extension, 272 webview, 2753 notethink-views); 567 Playwright cases pass on Playwright 1.65.2
+ [X] bump the patch version and draft the commit message
  + 0.4.69 to 0.4.70
+ [X] rebuild the client dist bundles (notethink has no build:local or dev server; the standalone task is dropped)
  + `pnpm run build` compiled both bundles on webpack 5.113.0 with no errors, so notegit can copy a current `client/extension/dist` and `client/webview/dist`
+ [X] append the pins snapshot (every pin in effect after this wave, with category, reason and clear-condition, plus anything unpinned)
  + see the Background snapshot below

#### Background

+ source: 20261204T163503Z-43aadc
+ Wave 1 of the 2026-12-04 dependency run: minor and patch updates only, plus toolchain alignment; majors are deferred to a later wave and are not taken here.
+ Apply with ncu `--target minor -u --cwd <path> --configFilePath <path> --cooldown 24h`, so the .ncurc.json reject list binds and nothing under 24h old is taken.
+ Align `packageManager` to pnpm@12.26.0, which ncu offers.
+ Regenerate the lockfile by deleting it and node_modules, gating on a non-empty lockfile diff and a passing `pnpm install --frozen-lockfile --ignore-scripts`.
+ Structural pins carried forward, still blocked on 2026-12-04: TypeScript 7 (@typescript-eslint/parser 8.74.0 peers typescript <6.1.0 and ts-jest 29.4.15 peers <7).
+ notethink takes each new eslint release first, as the canary, and is never pinned back: eslint 10.16.0 is taken.
+ Trial the transient sass hold from the last story (it should clear).
+ Bump @types/vscode and engines.vscode together, as every wave does.
+ Majors deferred: @stylistic/eslint-plugin 6, typescript 7.
+ notegit copies notethink's built client bundles, so leave client/extension and client/webview dist rebuilt at the end.
+ Pins in effect after this wave (snapshot)
  + `typescript` ^6.0.3 - structural - @typescript-eslint/parser 8.74.0 peers `typescript <6.1.0` and ts-jest 29.4.15 peers `<7`; clears when both admit TS7 and the major is approved
  + `@stylistic/eslint-plugin` ^5.10.0 - structural - the 6.x major is deferred to a later wave; clears when the major is approved
  + `eslint` 10.16.0 exact - not a hold - notethink takes each eslint release first as the fleet canary and is never pinned back
  + `@eslint/js` 10.0.1 exact - not a hold - the latest published release; eslint itself moves on a faster cadence
  + `copy-webpack-plugin` 14.0.0 exact - not a hold - ncu offered nothing newer
  + `@types/vscode` 1.146.0 exact - paired with `engines.vscode` ^1.146.0 in the root and `client/extension`, which rise together every wave
  + `packageManager` pnpm@12.26.0 in the root - 12.27.0 is inside the 24h cooldown and clears on the next sweep; the three client sub-packages stay on 12.8.1, outside this wave
  + Unpinned this wave: `sass` (the transient 1.108.0 hold cleared; ^1.108.2 taken)
+ decision 2026-12-04 (operator): the uncommitted changes outside this upgrade (board lines in one gap drawn as one line naming each, and restore and panel sessions matching only the workspace copy of a file) go into the same commit, unreviewed, with a story to review them


### Review the gap line and workspace copy changes committed with 0.4.70 [](?status=code-review)

Two changes went into the 0.4.70 commit with the dependency upgrade, passing lint, Jest and Playwright but without a review of their own. This story reviews each diff and fixes what the review finds.

#### Tasks

+ [X] review the gap line change against `CODING_STANDARDS.md` and its tests, and fix what the review finds
  + reviewed: no standards breach or defect found (no dash glyphs, comments one line and lowercase, `markKey` removal leaves no dangling use, `AUTHORING_GUIDE.md` matches `gapFace`); added the missing case of two plain dividers in one gap (`BoardLines.top.test.tsx`, a grey rule naming both in file order)
  + every board line in one gap is drawn as a single line naming each, such as `batch & build target` (`gapFace` in `BoardLines.tsx`)
  + paths: `BoardLines.tsx`, `BoardLines.test.tsx`, `BoardLines.top.test.tsx`, `playwright/specs/board-dividers.spec.ts`, `AUTHORING_GUIDE.md`, and the design note in `done.md`
+ [X] review the workspace copy change against `CODING_STANDARDS.md` and its tests, and fix what the review finds
  + reviewed: no defect; the repeated inline `isWorkspaceResource(x, this.base_uri)` checks in `PanelSession.ts` are now one `isWorkspaceCopy` method, which `isWorkspaceDocumentAt` also uses
  + panel and window restore match only the workspace's own copy of a file, so a `git:` HEAD copy of the same path never stands in for it (`isWorkspaceResource` in `pathops.ts`, `isWorkspaceDocumentAt` in `PanelSession.ts`, the `in_workspace` check in `waitForRestorableMdUri`)
  + paths: `pathops.ts`, `pathops.test.ts`, `PanelSession.ts`, `extension.ts`
  + [X] added Jest cover: `notethinkEditor.test.ts` (a `git:` copy ignored by active-editor switching, document change and selection tracking) and `extension.test.ts` (serializer restore skips the `git:` copy, and takes any scheme with no folder open)
+ [X] bump the patch version
  + `package.json` 0.4.70 to 0.4.71

#### Background

+ source: found outside the upgrade batch at its close, and committed with it on the operator's decision


### Make the build target line easy to drag [](?status=code-review&tokens_estimated=8)

Dragging the build target line on a board goes wrong in several ways. Its label text can be selected. A press on it sometimes starts a text selection over the cards beneath, and the drag moves that selection instead of the line. It is a thin target with no hover feedback, unlike the gap between two groups. After a drop, a second spinner appears beside the line, a moved message is squeezed in beside it, and the line cannot be dragged again for a while, so moving it five or six stories down in a run of short drags is unreliable. And once, straight after two moves in one project's board file, that project's whole group vanished from a folder board grouped by project, with no error logged. Once done, the line's text cannot be selected, a press on it always drags the line, it thickens on hover like a group gap, it can be dragged again the moment it is drawn in its new place, the only spinner is the one at the top, a failed move is reported under Warnings, and moving the line never drops a group from the board.

#### Tasks

+ [X] stop every board line's label and rule being selectable as text
  + `.divider` in `BoardLines.module.scss` sets no `user-select`; `.dividerLabel` sets only `pointer-events: none`
  + applies to every line `LabelledRule` draws (`BoardLines.tsx:60`): written dividers, the ship line and the build target line
+ [X] stop a press on the line starting a text selection or a card drag
  + `handlePointerDown` in `buildlinehooks.ts:222` takes pointer capture but never calls `preventDefault()`; `GroupSeparator.tsx:74` does
  + a press anywhere in the line's grab band moves the line, never the card under it
+ [X] thicken the movable build target line on hover, focus and drag, matching the group gap
  + the group gap is `.groupSeparator` in `ViewRenderer.module.scss:1766`: `user-select: none`, filled with `--vscode-focusBorder` on hover, focus-visible and drag
  + only the movable line (`.draggable`) thickens; a line that cannot be moved stays as it is
  + in columns and in rows orientation
+ [X] make the line draggable the moment it is drawn in its new place, so drag after drag works
  + cause, inferred from the code: the line is drawn from the parsed file, but its drag slot comes from the host's activity snapshot (`boardlinehooks.ts:21-25`, `snapshot?.board_lines`), so after a drop the line is drawn as the plain, unmovable rule until the next snapshot arrives
  + confirm the cause first, then make the drawn line and its drag come from the same source
+ [X] remove the moved message shown beside the line after a drop
  + `MOVED_NOTICE_MS` and the moved message in `buildlinehooks.ts:22`, `:196`, the notice in `BoardLines.tsx:171`, and its l10n strings
+ [X] remove the spinner beside the line, and mark the move as pending work on the one spinner at the top
  + the extra spinner: `BoardLines.tsx:170` (`controls.moving`)
  + the top spinner: `BreadcrumbTrail.tsx:120`, driven by `markPending` / `clearPending` from `usePendingWorkContext`, as `useGroupBreadth.ts:21-30` uses it
  + keep the move's in-flight state for screen readers, through the line's `aria-valuetext`, with nothing drawn beside the line
+ [X] report a refused or lost move under Warnings, and flash the Warnings tab when one arrives
  + today a refusal or a move not arriving within `MOVE_ARRIVAL_TIMEOUT_MS` is told beside the line (`buildlinehooks.ts:21`, `BoardLines.tsx:171`); nothing is drawn beside the line any more
  + the Warnings tab today shows only for collisions and opens the Collisions drawer (`BreadcrumbTrail.tsx:27-29`, `:123`)
+ [X] add a `debug` log of the group keys built after each parse, so the next real occurrence of a vanished group leaves evidence
  + logged at the end of `mergeAggregateRoot` as `built N stories in groups key=count,...` (`describeStoryGroups`); covered by `mergeAggregateRoot.test.ts` "debug logs the project group keys built"
  + the reproduction itself is this story's manual check in Review
+ [X] forward uncaught webview errors and unhandled rejections to the extension log
  + today only a React render error reaches it, posted as `renderError` from `NoteRenderer.tsx:82`, so an error thrown in a pointer handler leaves no trace
+ [X] cover with Jest and Playwright
  + Jest: `BoardLines.test.tsx`, and a new `buildlinehooks.test.ts` beside the hook
  + Playwright, `board-lines-real-host.spec.ts`: press on the label and drag, the line moves, no text is selected and no card moves
  + Playwright, `board-lines-real-host.spec.ts`: six drags in a row, each confirmed straight after the line is redrawn, take the line six stories down
  + Playwright, `board-lines.spec.ts`: hover thickens the movable line in columns and rows; the only spinner during a move is the top one; a refused move flashes the Warnings tab and lists the failure
  + Playwright, `board-lines.spec.ts`: rewrite the cases that assert the spinner beside the line, the moved message and the refusal told beside the line (`:642`, `:742`)
+ [X] bump the patch version
+ [X] give every folder doc its workspace-relative path even when `asRelativePath` returns an absolute one
  + `buildDocFromUriAndText` (`PanelSession.ts:220`) is the only place `relative_path` is set, and it leaves it undefined whenever `asRelativePath` returns an absolute path
  + when the doc's path sits under the workspace folder's path, derive the relative path from the folder itself
+ [X] log a warning to the NoteThink log whenever that fallback is taken, naming the URI's scheme, authority and path and the workspace folder's, so the route that produced it identifies itself next time
+ [X] never let an update replace a folder doc's known `relative_path` with an empty one
  + in the host's folder doc map (`PanelSession.ts:321`, `sendDoc`) and in the webview's doc merge, so one bad send cannot move a project into Untagged
+ [X] send a board merge that builds a group with no project to the host log, as render errors already go
  + the group keys `debug` line from `mergeAggregateRoot` writes only to the webview's DevTools console, so it left no evidence of either occurrence
+ [X] cover with Jest
  + a doc whose URI `asRelativePath` does not place in the workspace still gets its relative path and logs the warning
  + an update with no `relative_path` keeps the doc's known one, on the host and in the webview
  + a doc outside the workspace folder still gets no relative path
+ [X] bump the patch version

#### Review

+ acceptance: pressing on the line's label and dragging moves the line and selects no text
+ acceptance: the line can be dragged again as soon as it is drawn in its new place, and six drags in a row move it six stories
+ acceptance: no spinner or message is drawn beside the line at any point in a move
+ acceptance: after any number of moves, every group the board showed before is still drawn
+ acceptance: a project's stories never fall into Untagged while their file is open in a text editor and an agent writes it
+ manual: drag the build target line five or six stories down on a large folder board grouped by project while other board files are changing on disk
+ manual: in an SSH remote window, with NoteThink running in the web worker extension host, keep one project's board file open in a text editor while an agent writes it, and check its group stays named on a board grouped by project

#### Background

+ builds on: [Drag the build target line written in the file](done.md?nt_ref=drag-the-build-target-line-written-in-the-file), `DraggableBuildTargetLine` in `BoardLines.tsx` and `useBuildLineControls` in `buildlinehooks.ts`; extend them, add no second drag path
+ builds on: the pending-work spinner (`usePendingWorkContext`) and the Warnings tab in `BreadcrumbTrail.tsx`; add no second spinner or warnings surface
+ follows PATTERNS.md > "Accessible drag and resize affordances": the line already has the separator role, a keyboard path and pointer capture; keep them
+ decision 2026-12-02 (operator): no board line's text is ever selectable
+ decision 2026-12-02 (operator): the line thickens on hover so it is easier to grab, consistent with the hover on the gap between groups
+ decision 2026-12-02 (operator): there is one spinner, at the top, so users always know where to look; no other element draws its own
+ decision 2026-12-02 (operator): no message is shown after a move; this reverses the moved message from [Say plainly where the build target line moved to](done.md?nt_ref=say-plainly-where-the-build-target-line-moved-to)
+ decision 2026-12-02 (operator): as soon as the line is drawn in its new place it can be dragged again, because a long move is made as several short drags in a row
+ decision 2026-12-02 (operator): a refused or lost move is shown in Warnings, and the Warnings tab flashes
+ decision 2026-12-02 (operator): the confirm on each drop stays
+ decision 2026-12-02 (agent's call, within the group gap's look): the line's grab band fills the gap between the two cards around it (20px in columns, 8px in rows, `--nt-group-gap` in `ViewRenderer.module.scss`), and on hover, focus and drag the rule becomes an 8px band in `--vscode-focusBorder`, the group gap's width, with the label kept readable on it and no card moved
+ decision 2026-12-02 (agent's call, within the Warnings tab): the tab shows while there is a collision or a failed move; its drawer lists the failed move above the collisions; the failure clears on the next move that lands; the flash is a short pulse, skipped under `prefers-reduced-motion`
+ decision 2026-12-02 (agent's call, within the pending-work spinner): a move marks the key `boardLineMove:<doc path>` when the confirmed move is posted, and clears it when the line is drawn at the confirmed gap (the arrival check at `buildlinehooks.ts:196`), on a refusal, or at `MOVE_ARRIVAL_TIMEOUT_MS`
+ decision 2026-12-02 (agent's call, within the existing board store): a failed move is held per board file in the module-level store `buildlinehooks.ts` already keeps for notices, read through a hook by the view's toolbar, so the one trail on the panel shows it; the drawer names the board file of each failure, since a folder board holds several
+ decision 2026-12-02 (agent's call, within the drag's two sources): the parsed file wins for where the line is, so the drag's slot comes from the divider in the notes; the activity snapshot still supplies the ship line and the in-flight floor, which the file cannot
+ decision 2026-12-02 (agent's call, within the existing message): uncaught errors and unhandled rejections are posted as `renderError` from listeners mounted once in the webview, and the host logs them as it logs a render error
+ evidence 2026-12-02: the extension's log shows both moves of the line, 14 seconds apart, each landing cleanly in the file, and no error
+ evidence 2026-12-02: the board still counted the file after its group vanished, and its story count suggests the file's stories were still merged, so the group was lost when the groups were built, not when the file was read (inferred, not reproduced)
+ evidence 2026-12-02: three `Uncaught Error: Invariant failed` render errors, the message `@hello-pangea/dnd` throws, were logged minutes later in the same window
+ cause confirmed 2026-12-02: with the drag's place taken from the host's snapshot, six pointer drags in a row on a real host failed at the second (no confirm modal, because the line was drawn as the plain rule), and passed six of six once the drag's place came from the parsed file
+ done 2026-12-02: the drag's slot, count and arrival come from the written divider in the notes (`writtenBuildLines` in `boardlineops.ts`); a move has arrived when the divider begins elsewhere in its file, which every group of a folder board sees alike, and a board with no divider in the file keeps the snapshot's count
+ decision 2026-12-04 (operator): confirmed the recommendation taken: a failed move is listed in the existing Warnings drawer (the collisions drawer) above the collisions, one entry per board file, and the tab pulses for 1.3s without reduced motion
+ finding 2026-12-02: uncaught errors and unhandled rejections are already posted as `renderError` by the webview page's own `window.onerror` and `window.onunhandledrejection` in `notethinkEditor.ts` (the `Uncaught Error: Invariant failed` entries in the evidence came through it), so no second listener is mounted; the host log path is now covered by two tests in `notethinkEditor.test.ts`
+ not reproduced 2026-12-02 (group vanishing): on a folder board grouped by project in the test harness, six moves of the line by key with the other board file re-posted and the activity snapshot alternating after each, both groups stayed drawn and no page error was raised; the likeliest cause is a press on the label falling through to the card beneath (the label took no pointer events) and starting a card drag, which this story ends but did not prove
+ not reproduced 2026-12-02 (group vanishing, real extension host): all four groups stayed drawn every time and no page error or `Invariant failed` was raised, so the label fall-through theory is not supported either
  + board: a folder board of four projects of eight stories each, grouped by project in the line view, the build target line in one project's file
  + moves: six by pointer in a row, each followed by an edit saved to a different project's file in the text editor, then every group counted
  + three ways: pressing on the line's label, pressing on the card just beneath the line, and holding a card drag while another file was edited and saved in a side editor
  + builds: each way on this build, and the first two also on a scratch build with the label taking no pointer events, no `preventDefault()` on the press and no `user-select` (the old label behaviour)
+ next measurement for the vanished group: the report was a large board over many projects; run the same moves on a workspace of 30 or more project files with several hundred stories while the files are saved in quick succession (the host re-parses each save), and log the group keys built after each save in `mergeAggregateRoot` to catch the group disappearing at build time; a disk write outside the editor is not seen by the web test host, so only a desktop host reproduces that part
+ decision 2026-12-04 (operator): log, then watch for it: add a `debug` log of the group keys built after each parse so the next real occurrence leaves evidence, and the reproduction moves to this story's manual check
+ ruled out, read from the code:
  + a delete event: the board still counted the file
  + a stuck optimistic projection: `useProjectedNotes.ts` clears it within 1.5s, and the group stayed gone
  + a slow or failed parse: `mergeAggregateRoot.ts:755` keeps a file's last stories until a new parse lands
  + a hidden group setting: the group was set to shown
+ evidence 2026-12-11 and 2026-12-15: the group recurred twice, and its stories had not vanished but moved into the Untagged group, drawn without project pills
  + both times the project's board file was open in a text editor while an agent wrote it, in an SSH remote window with NoteThink running in the web worker extension host
  + both times the build already carried the `git:` copy filter, so that filter does not cover this route
+ cause, measured 2026-12-15: the Files drawer listed that project's file by its absolute path and every other file by its relative path, and the webview's persisted doc for it had no `relative_path`, so the host sent the doc without one
+ not yet known: why `asRelativePath` returned an absolute path for that doc; the editor's stored URI had the same scheme and authority as the workspace folder, so the warning task above is there to name the route
+ decision 2026-12-15 (agent's call, within the relative path fallback): the fallback derives a relative path only from a workspace folder with the doc's own scheme, so a `git:` copy or another provider's document still gets none; the authority may differ, because a differing authority is one candidate for why `asRelativePath` declined, and the warning names both
+ decision 2026-12-15 (agent's call, within the existing message channel): the board's no-project group report rides one new `webviewLog` message, logged as a warning under the sender's source, rather than overloading `renderError`; it is sent once per distinct description and names the docs that carry no relative path


### Make merge-main refuse a working tree with uncommitted changes [](?status=code-review)

`sh/git/merge-main.sh` fast-forwards `main` to the local `staging` ref, then builds and publishes the extension from the working tree. A tree carrying uncommitted edits therefore publishes a package that matches no commit on `main`. Once done, the script refuses to run before `main` moves when the tree has any uncommitted change, and says which files.

#### Tasks

+ [X] refuse before the package check and the fetch when `git status --porcelain` reports anything, listing the paths
+ [X] cover the refusal and the clean-tree path in `scripts/merge-main.test.js` with the existing fakes
+ [X] bump the patch version

#### Background

+ measured 2026-12-02: the publish steps run `vsce publish` and `ovsx publish` from the working tree, which packages `README.md`, `CHANGELOG.md` and `package.json` as they stand on disk
+ decision 2026-12-02 (operator): go


### Make the build target line key move spec reliable [](?status=code-review)

A real-host Playwright case for moving the build target line from the keyboard failed its focus check twice and then passed twice, in a close whose diff touched only docs. Once done, the case passes every time in a full run, and any fault in the line's focus handling behind it is fixed.

#### Tasks

+ [X] reproduce the failure and find what the focus check races
+ [X] fix the cause, in the line's focus handling or in the spec, without loosening the assertion
+ [X] bump the patch version

#### Background

+ evidence 2026-12-02: `playwright/specs/board-lines-real-host.spec.ts:96`, the build target line key move, failed `toBeFocused` in a full run and again alone, then passed alone and in a second full run of 562
+ the close's diff held only docs, `.vscodeignore` and the version, and the spec builds its own workspace in a temp directory, so the diff did not reach it
+ cause: after the first move the line is drawn first as the plain rule (no tabindex) and then remounted as the movable one, so a `focus()` in between is a no-op; the spec now waits for `tabindex="0"` before each focus, reproduced 4 of 12 under 3 workers and 30 of 30 green after
+ decision 2026-12-02 (operator): go


### Make the coordinator send spec reliable under load [](?status=code-review&tokens_estimated=1)

A Playwright case for the coordinator panel failed once in a full run and passed on retry, because the send button was not found straight after the toggle was clicked. Once done, the case passes every time in a full run, and any fault in the panel behind it is fixed.

#### Tasks

+ [X] keep a half-typed message in the coordinator panel when a snapshot briefly lists no coordinator, so the open form and its text survive the row unmounting and remounting; send_open and text are held per agent in `CoordinatorPanel`, above the rows
+ [X] cover with Jest, and with a Playwright case that posts a coordinator-less snapshot while the form holds text, without loosening the existing case's assertion; two Jest cases in `CoordinatorPanel.test.tsx` and one case in `coordinator-views.spec.ts`, the existing case untouched
+ [X] bump the patch version; covered by the batch bump to 0.4.71

#### Background

+ evidence 2026-11-30: `playwright/specs/coordinator-views.spec.ts:171`, "writes nothing until Send is pressed, then posts one message naming the agent", failed once in a 551-case run and passed on retry; alone it passed 15 of 15
+ the cause is not known; the load explanation is inferred
+ not reproduced 2026-12-02: the case passed 12 of 12 at 3 workers, 84 of 84 of the file at 10 workers, 30 of 30 under 25x CPU throttle, and 150 of 150 of the send group at 12 workers under 8x throttle; one full run (576 cases, 10 workers) passed it
+ ruled out: no harness timer or host reply posts a second snapshot, and a repost with the same coordinator keeps the open form and its text; only a snapshot listing no coordinator unmounts the row and loses the form
+ not reproduced 2026-12-02 in 6 further full runs (561 cases, default workers) with the row's mount, unmount and snapshot count recorded and a trace kept on failure: the case passed every time and the row was never recorded failing; the likeliest cause is a coordinator-less snapshot or a docs change unmounting the row mid-click, unproven
+ decision 2026-12-02 (operator): go
+ decision 2026-12-04 (operator): keep the half-typed message: the panel keeps a half-typed message when a snapshot briefly lists no coordinator (the only known way to lose the form, unproven as the cause of the failure)
+ decision 2026-12-04 (agent's call, lifted state): the drafts live in `CoordinatorPanel`, which stays mounted while it draws nothing, following the lifted-state precedent of `AgentChildRows`; a module-level store was not needed, and closing the drawer still drops a draft


--- build target --- [](?nt_divider=build-target)


### Send envelopes between machines through a sync service

Story [[coordinator-views]] reaches agents on the same machine only. An agent on another machine is out of reach unless the operator opens a second window there. This story adds delivery between machines, through a sync service chosen in a setting.

+ background
  + the sync client and the per-instance process belong to thinkersync, a separate open-source project; this story only uses them
  + dependency: delivery between machines cannot be built until thinkersync's client library exists, so this story waits on it
  + measured 2026-11-12: thinkersync's client library is written but not released as a package, its per-instance process is still being built, and its sync service is not yet deployed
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
+ decision 2026-11-13: hold this story until thinkersync releases its client library and per-instance process; no build against a fake of their contract
+ blocked 2026-11-24: sent with the rest of the board, but thinkersync's client library is still not released as a package, so the hold above still applies; unblocked when the library and per-instance process are released
