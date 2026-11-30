# Todo [](?nt_view=kanban)


### Standard card body height and a body display setting [](?tokens_estimated=14&sent=20261130T105916Z-40171f&status=code-review)

On a board of cards every clipped card is cut to one standard height, which makes a regular grid but hides the wrong thing. A story with a long title and a long block of linetags spends that height before its body starts, so its card shows almost none of the story. Cards also open at the next incomplete task, which is a good idea but not what every user wants to see. The standard height should be the body's, so a card with a long title or long linetags simply stands taller, and the card should open at the top of the story unless the user asks for the next task.

+ goal: the standard height applies to the card body, not the whole card
+ goal: a card with a long title or long linetags is taller than one with a short title or few linetags, and shows as much body
+ goal: a card setting called "Body display" chooses what a clipped body opens at, "Top" by default, with "Next task" keeping today's behaviour
+ decision 2026-11-30 (operator): the setting is homed on the Card type only, as `notethink.settings.card.specific.card.bodyDisplay`
  + values `top` (default) and `nextTask`, labelled "Body display" with options "Top" and "Next task"
  + this is the permanent name sign-off; stickies and agent cards draw no story body, so they have no such row
+ decision 2026-11-30 (operator): in columns the body's standard height is the card's drawn width times the ratio
  + every clipped card grows by its own title and linetag rows, so fewer cards fit per screen
  + saved ratios keep their value and the `cardRatio` key is unchanged
  + the settings row is relabelled "Target body ratio"
+ decision 2026-11-30 (operator): columns only; rows keep today's whole-card height and the solved card widths
+ decision 2026-11-30 (agent's call, within the operator's default of Top): Top frames the body's first line whatever it is
  + a story with no opening paragraph opens at its first bullet; nothing is hidden or reordered
+ decision 2026-11-30 (agent's call, within the operator's default of Top): the caret framing is unchanged under both values
  + a focused card whose caret sits in a hidden body line still reveals it; Body display is the fallback when there is none
+ decision 2026-11-30 (agent's call, within the operator's columns-only answer): other views keep their 1 : 1 body clip
  + with no target the body already clips at its own width (`useMarkdownNoteOverflow.ts:42`), so it is a body rule there already
  + Body display applies in every view, because the framing hook is the card's own
+ builds on: `bodyClipHeight`, `client/webview/src/notethink-views/src/components/notes/markdown/useMarkdownNoteOverflow.ts`
  + both `useMarkdownNoteOverflow` and `useSyncedBodyClip` call it, and they must keep giving one answer
+ builds on: `useMarkdownNoteBodyScroll` in the same directory, whose last branch is the task framing
+ builds on: `clockMode`, the one existing select-style card setting homed below All cards; add `bodyDisplay` beside it, with no new mechanism
+ no PATTERNS.md entry covers card clipping or webview settings
+ background: what the defaults being changed are for
  + next task, from `done.md` (Height-based abridging): "when a clipped story has task lists, show the first incomplete task rather than the top"
    + given up by default: a part-done story no longer shows where it has got to; "Next task" gives it back
  + whole-card height, from the header of `useMarkdownNoteOverflow`: "the two still finish the same height"
    + given up in columns: an even grid; kept in rows, where a row is one card tall
+ background: verified in the code 2026-11-30
  + `bodyClipHeight` takes the card's chrome off `card_target_height`, floored at 48px (`useMarkdownNoteOverflow.ts:41-44`)
  + `useColumnWidth.ts` already solves columns as `targetCardHeight(card, ratio)`, where `card` is the drawn width less the group padding
  + the windowed groups measure each card's height (`useCardHeightCache.ts`) and use the solved height only as an estimate
  + `card` is a leaf of the card tree, as `agent` is, so `offersNewCardType` stays unreachable and no offer is wired
  + `areMarkdownNotePropsEqual` (`MarkdownNote.tsx`) lists each card setting it compares, and `cardregistryops.ts` lists them in `CARD_TREE_KEYS`
+ the height the board hands a card says which box it is for
  + keep `card_target_height` for rows
  + add an optional `body_target_height` display option beside it for columns, compared in `areMarkdownNotePropsEqual` and `genericNoteEquality.ts` as its sibling is
  + columns pass `body_target_height` alone, rows pass `card_target_height` alone
  + a body clipped to `body_target_height` still allows for its own padding through `bodyBoxExtraHeight`, so the body's border box lands on it
  + the windowed group's row estimate keeps reading the solved height
+ out of scope: any change to how linetags or titles wrap, or to Show more and Show less
+ out of scope: new views, or Body display on stickies and agent cards
+ [X] give columns a standard body height through `body_target_height`
  + carry it from `useBoardColumnStyle` through `KanbanBoard.tsx`, `VirtualizedKanbanColumn.tsx` and `renderKanbanCard.tsx`
  + pass it to both `useMarkdownNoteOverflow` and `useSyncedBodyClip` in `MarkdownNote.tsx`
+ [X] keep rows on `card_target_height`, with the existing rows specs passing unchanged
  + a new rows case in `kanban-card-ratio.spec.ts` asserts a plain and a long-titled card stand at one whole-card height; the existing rows probe case passes unchanged
+ [X] add `bodyDisplay` to the extension settings: default, home, node keys and schema in `client/extension/src/lib/settings.ts`
  + in `CARD_NODE_KEYS` it joins the three keys `card` already lists, and no other node
+ [X] declare `notethink.settings.card.specific.card.bodyDisplay` in `package.json`, described in `package.nls.json` and its de, es, fr and it files
  + follow the shape of `notethink.settings.card.specific.agent.clockMode`; a drift test compares it with the settings tables
+ [X] add `bodyDisplay` to the webview: `SettingsCascadeKey` and `ResolvedSettingsCascade` in `Messages.ts`, `NoteProps.ts`, `SETTING_HOMES`, `CARD_TREE_KEYS`
  + compare it in `areMarkdownNotePropsEqual`, or a changed setting never re-frames a card on screen
  + check whether the default settings in `useViewContext.ts` need it
+ [X] add it to the `CASCADE_KEY_DEFAULTS` mirror in `playwright/harness/index.html`
+ [X] add the "Body display" row to `CARD_SETTING_ROWS` and a select in `SettingsCardDrawer.tsx`, following `ClockModeControl`
  + a new `bodyDisplay` member of `SettingControlKind` and a case in `CardRowControl`
+ [X] frame the first incomplete task only under "Next task", and the top under "Top", in `useMarkdownNoteBodyScroll`
  + a change of the setting re-frames cards already on screen
+ [X] relabel the ratio row "Target body ratio" and reword the `cardRatio` description in every `package.nls` file
+ [X] update `l10n/bundle.l10n.json` and its de, es, fr and it files for the new and changed labels
+ [X] update the header comments that state the old rules
  + `useMarkdownNoteOverflow.ts`, `useMarkdownNoteBodyScroll.ts`, `columnwidthops.ts`, `useColumnWidth.ts`, `settingRows.ts`, `cardregistryops.ts`, `SettingsCardDrawer.tsx`
+ [X] cover with Jest: the body clip in columns and rows, the framing under each value, the settings row, and the settings default and schema
  + update the row counts, homes and checkbox loop in `settingRows.test.ts` and `SettingsCardDrawer.test.tsx`
+ [X] update `kanban-card-ratio.spec.ts`: in columns the clipped body, not the card, stands at the ratio
  + the card-measuring `ratioError` helper is replaced by `bodyRatioError`, which measures the clipped body against the card's width
+ [X] add a Playwright case: two clipped cards, one with a long title and many linetags, have equal body heights and unequal card heights
+ [X] update `card-task-framing.spec.ts` to select "Next task", and add cases that the default opens at the top and that a focused caret still frames its own line
+ [X] check every other spec that reads a clipped card's height or body scroll, and fix those that assumed the old defaults
+ [X] add a CHANGELOG entry naming the new default, how to restore the old one, and the taller cards
+ [X] bump the patch version
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the German, Spanish, French and Italian wording of Body display, Top, Next task and Target body ratio is written without a translator
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: `BODY_DISPLAYS` and its default sit in `lib/noteops.ts` beside the framing helper, and the select's labels in `settingRows.ts`, the one import cycle-free home both `viewregistryops` and the drawer can reach
+ measured 2026-11-30 in a 520px column board at ratio 1.4: both clipped cards' bodies are 691.6px tall at a 494px card width (ratio 1.400), the plain card stands 753.6px and the long-titled card with eight linetags 885.6px
+ manual: on a real board, check the taller cards read well and the default of Top shows what you want to see


### Read board divider lines and title-slug story ids [](?tokens_estimated=8&sent=20261127T125900Z-7c35fe&status=code-review)

A board can mark how far a coordinator builds with one plain Markdown line between two stories. NoteThink folds that line into the body of the story above it, and its authoring guide still tells authors to pin explicit ids.

+ the line is exactly `--- build target --- [](?nt_divider=build-target)`
  + it is a CommonMark paragraph, not a thematic break or setext underline, because text follows the opening dashes
  + a line matching `^---[ \t]+(\S.*?)[ \t]+---[ \t]*(\[\]\(\?[^)]*\))?[ \t]*$` is a divider, and ends the story above it
  + a coordinator builds every story above the build target line and nothing below it
+ a story's id is its title slug, as `storyStableIdSlug` derives it
  + lowercase, every run of characters outside a-z and 0-9 becomes one dash, ends trimmed
  + an explicit `id=` linetag is written only to tell apart two stories in one file whose titles give the same slug
+ builds on: `storyStableIdSlug`, the note tree in the renderer-neutral core, and `workflows/chief-of-staff/scripts/move-to-done.mjs`
+ [X] parse divider lines so each ends the story above and is not folded into its body
  + a divider ends only the heading nearest above it, so one after the last story ends that story and leaves the file's H1 and an epic as they were
  + a divider with no story above it, or directly after another, is kept out of every body too; every note of a file lists the file's dividers as `file_dividers`
+ [X] draw a divider on the board as a labelled rule between cards, with the build target line visibly distinct
  + each divider is laid among the cards of its own file and heading depth by file position, in every group that holds cards from both sides of it, wherever the story above it sits
  + a group whose cards all sit below it draws it first, and one whose cards all sit above it draws it last, the convention the build line uses; a group sorted away from file order draws none
  + a divider with no story above it is drawn before the first card, and consecutive dividers each in the one gap
  + the build target line is a double purple rule, the build and ship lines stay the highlight colour
+ [X] check a kanban drag treats a divider as a fixed point
  + a drag writes ordering weights and statuses into headlines and never moves story text, so the divider stays where it is; Jest cases in `dividerops.test.ts` apply the edits and re-read the board
  + proceeded on the recommendation 2026-11-30, for the operator to confirm: a card dropped into the gap a divider is drawn in is shown on the side its place in the file gives it, since a drop sets a list position and the divider follows file position
+ [X] parse linetags on a divider line
+ [X] document the `nt_divider` key in `AUTHORING_GUIDE.md`, with `build-target` as its one value
+ [X] rewrite the `AUTHORING_GUIDE.md` guidance that tells authors to pin explicit ids, to the title-slug rule
+ [X] make move-to-done leave a divider line where it is when it moves the story above it to `done.md`
+ [X] cover each with Jest tests
+ [X] bump the patch version


--- build target --- [](?nt_divider=build-target)


### fix notethink's `useWorkerParsedDocs` so a doc whose text returns to an earli... [](?id=delegated-notegit-video-core-take-1&received_from=coordinator:notegit&sent=20261126T091014Z-94a3e7&status=code-review)

Asked for by notegit, which embeds the notethink webview and needs this fix before its own story can run.

+ decision 2026-11-26: released by the operator; build as filed and reply to notegit with the release commit
+ fixed in 0.4.60: `resolved` was a set of every (id, hash) ever parsed, so returning to an earlier hash was skipped; it now holds the latest hash per id, with a Jest case for text A, B, A
+ tasks
  + [X] fix notethink's `useWorkerParsedDocs` so a doc whose text returns to an earlier hash after `releaseFolderDocContent` is parsed again (text A, then B, then A gives content), with a Jest case, and release it
  + [X] reply to notegit naming where the fix is live and how that was seen, or the step still needed to make it live
    + replied 2026-11-26 with the 0.4.60 release commit; it goes live once pushed to staging


### Scroll the viewer only in answer to a user action [](?id=scroll-only-on-user-action&tokens_estimated=8&sent=go-20261124&status=code-review)

With no text editor open and no story highlighted, the viewer sometimes scrolls itself back to the top a while after the user has scrolled down. Nothing the user did asked for that scroll. Moving someone's view is a trusted act: the viewer must scroll only when a user action calls for it, and we must be able to show which action caused each scroll.

+ goal: every programmatic scroll of the viewer traces to one named user action
+ goal: background activity never moves the viewer
  + background: a board file changing on disk, a folder rescan, a pending-work tick, the agent clock, settings arriving, a windowed group re-measuring
+ goal: the rule is written down once, enforced in code, and covered by tests that fail if a background update scrolls
+ decision 2026-11-19: the viewer scrolls only in answer to a user action it is interpreting; a re-render or a data refresh is never a reason to scroll
+ builds on: `useScrollToCaret` and `frameFocusedStoryIntoView` in `client/webview/src/notethink-views/src/lib/viewhooks.ts`
+ builds on: CODING_STANDARDS.md > Focused-note scroll framing, which says how a focused note is framed but not when a scroll is allowed
+ no PATTERNS.md entry covers when a view may scroll itself; this is a new pattern if the scroll gate below proves out
+ suspected cause, read from the code but not yet reproduced:
  + with no editor caret and no view focus, `resolveFocusedNote` returns nothing and focus falls back to the scope note (`useViewContext.ts:173`)
  + that fallback makes `focused_seqs` non-empty while nothing is highlighted (`useViewContext.ts:175-176`)
  + `focused_notes` is a fresh array on every render (`concat` at `useViewContext.ts:175`), and it is in the scroll effect's deps (`viewhooks.ts:224`)
  + so every re-render of the view runs `frameFocusedStoryIntoView` on the scope note, which sits at the top of the view
  + when the scope note is taller than the viewport, `frameDelta` anchors its top edge (`viewhooks.ts:70`), which scrolls to the top
  + `useViewHandlers` reads the pending-work context, and the agent scan re-marks pending work every 5 s (`activityhooks.ts:216`), which could explain the regular timing
  + not measured: whether the scope note renders an element with the `v{view}-n{seq}` id in folder and board views; without one, this path cannot scroll and the cause is elsewhere
+ other ways the viewer can move, to rule in or out:
  + the drawer observer re-frames the "focused" note on every drawer open or close (`viewhooks.ts:228`), which also fires for the fallback focus
  + `scrollVirtualGroupToNoteId` scrolls a windowed group to the focused card (`virtualScrollRegistry.ts:50`)
  + a refresh that briefly empties or shortens the view clamps the page's scroll position without any scroll call
  + a windowed group re-measuring rows above the viewport shifts content under the user
  + inside a card body, `useMarkdownNoteBodyScroll` scrolls only that card's clipped body, never the page
+ the user actions that may scroll the viewer:
  + the caret or selection moving in the active editor, with `scrollNoteIntoView` on
  + the user focusing a card in the viewer by click, keyboard navigation, breadcrumb or the jump drawer
  + the user opening or closing a drawer over a card they focused
  + the user dragging a card or a board line near an edge (drag autoscroll)
  + the user changing scope (drill in or out, folder drill), which may reset to the top of the new scope
+ [X] reproduce the jump in a Playwright spec before changing any code: no editor, scroll down, then trigger each background update, and record which one moves the page
  + cover a document view, a kanban board and a folder board; record the measured cause as a line in this story
  + `playwright/specs/scroll-hold.spec.ts` failed before the fix: the document view threw the reader 1904px back up, and the folder board lost its place
+ measured cause 2026-11-23: every background update (an activity snapshot, a pending-work tick, settings arriving, a board file rewritten) ran `frameFocusedStoryIntoView` on the scope-note fallback, scrolling the page up 600 to 1500px towards the board's H1; every scroll write was hooked in the browser to name the caller
+ [X] scroll only when focus comes from a user: never frame the scope-note fallback, and never frame a note no user action put in focus
  + `useViewContext` stamps `focus_source` (editor or view) only for a focus a user set; the fallback leaves it unset and the gate refuses it
  + the host marks a selection it resends after a document update `follows_document`, so a caret an agent's edit shifted frames nothing
+ [X] fire the focus-framing effect on a change of the focused note's `stable_id` or the editor caret, not on a new `focused_notes` array
  + key the effect on identity, per CODING_STANDARDS.md > A `seq` is valid only within the render pass that derived it
  + one effect is keyed on the editor caret head, one on the view's focused id and virtual caret; the latest focus is read through a ref when the frame runs
+ [X] limit the drawer re-frame to a note the user focused
+ [X] route every scroll write that moves the page through one gate that takes a named cause from the list above, logging the cause under a `debug` namespace
  + the gate refuses a scroll with no cause, so a new call site cannot scroll silently
  + `scrollForCause` in `lib/scrollops.ts`, namespace `nodejs:notethink-views:scrollops`; the causes are `editor-caret`, `view-focus` and `drawer-toggle`, and drag autoscroll stays inside the drag library
+ [X] keep the user's place across a refresh: a data update that rebuilds or shortens the view leaves the visible card where it was
  + measure first whether browser scroll anchoring already does this; add an explicit anchor only where it does not
  + measured 2026-11-23: anchoring holds the document view, plain groups and a folder board; a windowed group shifted the reader 109px when a story was filed above, so `VirtualizedKanbanColumn` matches the change with a `hold-place` scroll (`anchorShift` in `virtualCardSizingOps.ts`)
  + groups side by side share one scroller, so only the reader's group holds: the board's only group, or the one under the pointer; without the pointer the side-by-side case shifts 113px, with it the reader holds
  + a board that shortens beneath a reader scrolled to its very end still clamps, as any page does
+ [X] add Jest cases: a re-render with an unchanged focus scrolls nothing; the fallback focus scrolls nothing; a caret move or a focus change scrolls once
  + `viewhooks.test.ts` > scrolls only in answer to a user action, and `scrollops.test.ts`
+ [X] add a Playwright spec that scrolls down with no editor open, triggers every background update on the list, and asserts the page offset is unchanged
  + include a board file rewritten on disk while the board is shown, and a soak of at least two agent-scan cycles
  + `scroll-hold.spec.ts`: document, kanban, folder, windowed and pointer-group boards, a clicked card, and an edit above the editor caret; 105 of 105 over 15 repeats
+ [X] keep the existing scroll specs green (`virtual-caret`, `card-task-framing`, `kanban-autoscroll-direction`, `drawer-overlay`, `keyboard-navigation`)
  + full suite 413 passed, none flaky
+ [X] rewrite CODING_STANDARDS.md > Focused-note scroll framing as the scroll contract: the allowed causes, the gate, and that a refresh never scrolls
  + new section "The scroll contract: the viewer moves only for the user" above Focused-note scroll framing, which now frames only for a user action
+ [X] bump the patch version
  + 0.4.58
+ [X] nudge the board lines to meet a highlighted story's dashed ring: the ship line 1px lower, the build line 1px higher, turned to run along a row in the rows orientation
  + `BoardLines.module.scss`; asserted in `board-lines.spec.ts` > the ship line sits a pixel low and the build line a pixel high
+ in a document view of a single-H1 board the H1 is the only ringed card, so a caret move frames the H1 rather than the story; not changed here


### Drag the build line to set what gets built [](?id=draggable-build-line&sent=go-20261119&status=code-review)

On a board with ready stories at the top, the dashed ship line sits below them but the solid build line still sits at the top of the column, which reads as though the ready stories were never built. Setting what a coordinator builds next also means editing the board by hand.

+ goal: the build line never sits above the ship line, because work above the ship line is already built
+ goal: the operator sets how far a coordinator builds by dragging the build line, and confirms how many stories that builds
+ builds on: `boardLinePositions` in `client/extension/src/lib/coordinatorops.ts`
+ builds on: `boardLineSlots` in `client/webview/src/notethink-views/src/lib/boardlineops.ts`
+ builds on: the drag and confirm of the target line control removed in 0.4.54 (`git show 6c3d7f2^:client/webview/src/notethink-views/src/components/views/coordinators/CoordinatorTargetLine.tsx`)
+ evidence 2026-11-19: calfam shows two ready stories above its ship line while its build line sits at the top of the column
+ decision 2026-11-19: with nothing left to build, the build line sits directly under the ship line, not at the top of the column
+ decision 2026-11-19: the build line can be dragged up and down its column, into any gap between two stories, never above the ship line
+ decision 2026-11-19: neither line pads the stories either side of it; each overlays the gap it sits in, so no card moves
+ decision 2026-11-19: releasing a drag opens a modal that names how many stories will be built, counting only stories below the ship line
+ proceeded on the recommendation 2026-11-19, for the operator to confirm: confirming tags each unsent story between the ship line and the drop point `sent=go-<UTC date>`, the same tag an operator's go adds
+ proceeded on the recommendation 2026-11-19, for the operator to confirm: dragging up removes the `sent=` tag from stories below the drop point, except a story in flight, which the line cannot move above
+ proceeded on the recommendation 2026-11-19, for the operator to confirm: the count leaves out stories at `code-review` or `testing` and parked stories, and the modal names the parked ones it will not build
+ proceeded on the recommendation 2026-11-19, for the operator to confirm: where both lines share a gap, both are drawn in it, distinguishable, without moving a card
+ decision 2026-11-19: a pointer drag works where the cards can be measured (every kanban group, and the mounted rows of a windowed group); the document view moves the line by keyboard
+ decision 2026-11-19: a parked story between the ship line and the drop is named in the confirmation and left untagged
+ decision 2026-11-19: a move only untags stories the line passes, between the drop and the old build line; stories at or below the old line keep their sent tags
+ [X] place the build line no higher than the ship line, with Jest cases
  + `boardLinePositions` clamps the build line to the ship line; the webview draws ship first so the build line sits under it in a shared gap
+ [X] overlay both lines in their gaps at every position, not only the top, in normal and windowed groups and both orientations
  + a zero-size anchor with a negative margin of the group's own gap (`--nt-group-gap`) holds each middle and last gap's lines, so no card moves; measured in columns, rows and a windowed group: every card box unchanged to 0.5px
+ [X] make the build line draggable within its column, snapping to gaps and stopping at the ship line and any story in flight
  + the line is a focusable separator moved by pointer drag or by arrow keys, Home and End; a dotted ghost shows the target gap; the host snapshot carries the floor (`floor_after`) the line cannot go above
+ [X] open a confirm modal on release that names the number of stories to be built and any parked story left out
  + reuses the webview's confirm dialog; the count and the parked titles come from per-story states in the board snapshot, so the modal needs no round trip
+ [X] write the `sent=` tags on confirm, and remove them on a drag up, as targeted edits that leave the rest of the file unchanged
  + the host re-reads the board and the coordinator facts when it receives the move, and edits only the `sent` param of the headings through the panel's own edit path; a parked story is not tagged
+ [X] check that a running coordinator picks up a confirmed drag, and record what wakes it
  + measured 2026-11-19: a story with a `sent=` tag is runnable at the coordinator's next board read, and the board is read fresh before every dispatch, so a coordinator already working picks a confirmed drag up when it next dispatches
  + measured 2026-11-19: nothing wakes an idle coordinator for it: the wake watcher reacts to unread mail and to `coord=` tag changes only, and diffing a board before and after a `sent=` edit shows no change to either
  + residue: an idle coordinator starts the dragged stories only once something else wakes it (mail, or the operator typing to it); the watcher lives outside this repo and is left as it is
+ [X] cover the drag, the modal count and the board edit in Playwright, and measure in a rendered page that no card moves
  + `board-lines.spec.ts` drags the line, reads the modal count and the posted move, and measures every card box before and after the lines arrive (columns, rows, windowed): none moves by 0.5px
  + `board-lines-real-host.spec.ts` moves the line on a real extension host and reads the saved board before and after, in both directions
+ [X] bump the patch version
  + 0.4.57
+ manual: drag the build line on a project board in VS Code and confirm the coordinator starts the stories


### Stop two specs timing out on web server start [](?id=playwright-webserver-start-timeouts&tokens_estimated=3&sent=go-20261124&status=code-review)

Two specs failed a full Playwright run by waiting 60 seconds for their web server, then passed alone and in the next full run.

+ evidence 2026-11-18: `folder-latest-scan-real-host.spec.ts` and `open-viewer-single-file-kanban.spec.ts` failed once, and each passed alone in 13 seconds
+ suspected, not measured: load on the machine during the full run
+ [X] measure what delays the web server start when the full suite runs
  + measured: with a warm cache the real-host server is ready in about 1 s, even with 40 busy loops on 20 cores
  + measured: with a cold cache (the first-run download of the VS Code web build) four simultaneous starts took 3 to 5 s on an idle machine, but 25 to 38 s or more under that CPU saturation, against the specs' 60 s wait
  + cause: four real-host specs each start their own server on a possibly cold cache at the same moment in a full run, and contend for the download and the CPU; no timeout change needed
+ [X] fix the cause so both specs start reliably in a full run
  + a Playwright global setup (`playwright/harness/warm-real-host-cache.ts`) starts the server once before any spec to warm the cache
  + evidence: full run from a cold cache, 414 passed, both specs among them
+ [X] bump the patch version
  + 0.4.59


### Send envelopes between machines through a sync service [](?id=coordinator-sync-client&sent=go-20261124)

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
