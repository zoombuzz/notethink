# Todo [](?nt_view=kanban)


### A restored panel reopens in a remote window [](?status=code-review&received_from=session:ask-e05661cd)

In a Remote-SSH window the NoteThink panel did not come back on reload. The serializer saves only a bare path, waits 3s for a matching open editor, then fell back to `vscode.Uri.file(path)`, which in a remote window names the local disk, so `openTextDocument` failed and the panel was disposed. When this is done, the saved path is rebuilt on the workspace folder's own scheme and authority, and a panel whose file no longer opens still restores in folder mode.

#### Tasks

+ [X] Add `workspaceUriForPath` to `client/extension/src/lib/pathops.ts`, rebuilding the path on the scheme and authority of the workspace folder containing it (else the first folder), with `Uri.file` only when no folder is open
+ [X] Restore the panel docless in folder mode, as Open Viewer does, when the saved file no longer opens and a folder is open; a `myWebviewPanel` failure is still logged and disposes
+ [X] Cover `workspaceUriForPath` and the serializer fallback with Jest cases in `pathops.test.ts` and `extension.test.ts`
+ [X] Use a neutral, made-up remote host name in the new test URIs
+ [X] Bump the patch version
+ [X] Run the Playwright suite over the change

#### Review

+ manual: in a real Remote-SSH window, open the NoteThink panel on a file, reload the window and check the panel comes back on that file

#### Background

+ source: 20261218T111632Z-84b541
+ built in a side session before filing: four `workspaceUriForPath` cases and four serializer fallback cases on fake timers; full Jest green (4523) and lint clean at handoff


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
