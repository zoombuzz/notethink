# Todo [](?nt_view=kanban)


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


### Stop two specs timing out on web server start [](?id=playwright-webserver-start-timeouts&tokens_estimated=3)

Two specs failed a full Playwright run by waiting 60 seconds for their web server, then passed alone and in the next full run.

+ evidence 2026-11-18: `folder-latest-scan-real-host.spec.ts` and `open-viewer-single-file-kanban.spec.ts` failed once, and each passed alone in 13 seconds
+ suspected, not measured: load on the machine during the full run
+ [ ] measure what delays the web server start when the full suite runs
+ [ ] fix the cause so both specs start reliably in a full run


### Send envelopes between machines through a sync service [](?id=coordinator-sync-client)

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
