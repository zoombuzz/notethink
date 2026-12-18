# Todo [](?nt_view=kanban)


### Show an untitled file inside the workspace folder on the board [](?status=code-review&received_from=session:coord-notegit)

Since 0.4.70 and 0.4.71 the restore and panel sessions match only the workspace copy of a file, so an `untitled:` buffer anchored inside the workspace folder never reaches the board. An embedder whose File > New File opens exactly such a buffer (NoteGit does) finds the new file missing from the board's count. When this is done, an `untitled:` editor whose path lies under a workspace folder counts as a workspace copy, and the `git:` HEAD document is still excluded.

#### Tasks

+ [X] Let `isWorkspaceResource` (`client/extension/src/lib/pathops.ts`) accept `untitled` as well as the workspace folder's scheme, when the authority matches and the path lies under a workspace folder
+ [X] Give `PanelSession.isWorkspaceCopy` (`client/extension/src/vscode/PanelSession.ts`) the same folder check, so `onDidChangeActiveTextEditor`, `onDidChangeTextDocument`, the active-editor lookups and `onSelectionChange` take the in-folder untitled buffer
+ [X] Keep the `git:` exclusion that 0.4.70 introduced, with its test
+ [X] Add Jest cases for an in-folder `untitled:` URI, an out-of-folder `untitled:` URI and a `git:` URI in `pathops.test.ts` and the `PanelSession` / `notethinkEditor` tests

#### Background

+ source: 20261218T102122Z-feceec
+ measured 2026-12-17: NoteGit's File > New File end-to-end test fails on every run against `8ba12e6`, with the board count unchanged while the explorer and open editors show the new file
+ measured 2026-12-17: changing only the built `extension.js` so `isWorkspaceResource` also accepts `uri.scheme === 'untitled'` made that test pass
+ introduced in `d28b2e3..8ba12e6`: `isWorkspaceCopy` in 0.4.71 (`446f295`) and the workspace-copy-only matching in 0.4.70 (`0b26e9b`); 0.4.72's relative-path change is ruled out, since the untitled change alone fixes the test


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
