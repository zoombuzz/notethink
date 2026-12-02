# Todo [](?nt_view=kanban)


### Trim the guidance docs to what a reader needs [](?status=code-review)

The agent and contributor docs have grown long, and a long rules doc gets skimmed and stops working. Once done, each holds only the rules, the reasons that stop a revert and pointers, with nothing an agent can read for itself from the tree and nothing that repeats a rule held elsewhere.

#### Tasks

+ [X] trim `AGENTS.md`, `CLAUDE.md` and `CODING_STANDARDS.md` to the shared rules-doc standard
  + remove what the tree shows: file layouts, entry points, script lists, settings tables, counts and line numbers
  + remove a rule restated from the workspace standards and point at its home instead
  + remove dated notes and history that stops no revert
  + keep every operator decision and the public-repo rule as written
+ [X] trim `workflows/chief-of-staff/AGENTS.md` and its `README.md` the same way
+ [X] trim the contributor half of `README.md`, the Development section onwards, to what a contributor needs and cannot see from the tree
  + leave the user-facing half, the Marketplace listing, as it is
+ [X] delete `vsc-extension-quickstart.md`, the stock scaffold, which names files this repo does not have
+ [X] keep every link and section reference into these docs working, from this repo and its sibling repos
+ [X] bump the patch version

#### Review

+ acceptance: no rule is lost; each removed rule-like line is either still held elsewhere or readable from the code
+ acceptance: no doc restates what an agent can see for itself in the tree

#### Background

+ decision 2026-12-02 (operator): no wasted or peripheral information in the agent docs; anything an agent can easily see for itself is not duplicated there, so the docs stay short enough to work
+ decision 2026-12-02 (operator): the README's architecture diagram stays; it is restored unchanged above the data-flow paragraph
+ proceeded on the recommendation 2026-12-02, for the operator to confirm: `AUTHORING_GUIDE.md` and `CHANGELOG.md` are user documentation and are left out of this trim
+ delivered: `AGENTS.md`, `CODING_STANDARDS.md` and the README contributor half trimmed to rules, reasons that stop a revert and pointers; the chief-of-staff pack README's file table folded into a sentence and its `AGENTS.md` left whole, since the pack must stand alone for its readers
+ proceeded on the recommendation 2026-12-02, for the operator to confirm: `vsc-extension-quickstart.md` is deleted rather than rewritten, since `README.md` already covers setup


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
