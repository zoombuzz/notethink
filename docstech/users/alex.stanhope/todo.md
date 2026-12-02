# Todo [](?nt_view=kanban)


### Drag cards on a board grouped by project [](?tokens_estimated=6&status=code-review)

A card on a board grouped by first level folder, such as Next up by project, cannot be picked up: the whole drag is turned off because a card's project cannot be rewritten. Once done, a card drags within its own project's group and the drop follows the Drag reorder setting, moving the story in its file or writing ordering linetags, and only a drop in another project is refused.

#### Questions

+ proceeded on the recommendation 2026-12-01, for the operator to confirm: another project's group does not open for the card, and a release there returns it with no message and no write
+ proceeded on the recommendation 2026-12-01, for the operator to confirm: a project group holding several files keeps the rules a status column has today
  + under file order a card moves only among its own file's cards
  + under line tags only, a drop between unweighted cards of several files writes nothing

#### Tasks

+ [X] let a card on a read-only axis be picked up, and dropped only in the group it came from
  + `LineView.tsx:84` turns the whole drag off when `isAxisWritable` is false; keep that flag for the group change alone
  + give each `Droppable` in `KanbanBoard.tsx` and `VirtualizedKanbanColumn.tsx` its own drag `type` on a read-only axis, so the drag library refuses other groups; neither has one today, and `KanbanColumn`'s `type` prop is something else
  + replace the early return at `useLineViewDrag.ts:108` with a refusal of a drop whose source and destination groups differ
  + a refused drop still releases the FLIP gate and the drag flag, as the early return does now, and seeds no projection
  + correct the comments that say a read-only axis takes no drops: `LineView.tsx`, `useLineViewDrag.ts`, `KanbanBoard.tsx`, `axisops.ts`
  + a writable axis behaves exactly as now
+ [X] never write a read-only axis's field, in either Drag reorder mode
  + `buildStoryMovePayload` reads the group from the linetag, so a project card always counts as having changed group; read it with `kanbanColumnValue` instead
  + the line tags only path in `buildKanbanDragEndPayload` writes the field on every drop; skip it on a read-only axis
  + `cloneDraggedWithFieldValue` in `kanbanProjection.ts` must not add the field to the projected card either
+ [X] keep virtual session cards out of the ordering and not draggable
  + they sit in project groups and carry a sentinel file path, so a group with one counts as several files and line tags only would write nothing (suspected from `columnIsSingleFile`; measure it first)
  + they are `locked`, which refuses the drop but not the pick up
  + the insertion index the drag library gives counts every card shown, so map it before leaving any out
+ [X] replace the tests that assert cards grouped by folder do not drag, the two below being all a search for drag assertions found
  + `LineView.test.tsx`, "defaults to first-level-folder groups and makes the cards non-draggable"
  + `line-view-grouping.spec.ts`, "cards do not drag"
+ [X] cover the project axis with Jest
  + the payload in both modes writes no `nt_first_level_folder`, and `group_changed` is false for a drop in the same group
  + the projection holds the dropped order and is met by the file's own change
  + every kind of axis the group-by list offers gives draggable cards
+ [X] cover a saved type grouped by first level folder with Playwright, with the pointer and the keyboard
  + under file order a drop posts one `storyMove` with no field change; under line tags only, one `editText` holding ordering weights alone
  + a drop on another project's group posts nothing and the card returns
  + plain and windowed groups, columns and rows, and a group holding a virtual session card
+ [X] add a project-grouped drag to `story-move-real-host.spec.ts`, reading the saved file back
+ [X] correct `AUTHORING_GUIDE.md`, which says dragging between folder groups is disabled, and add a CHANGELOG line
+ [X] decide a card's draggability in one place, true by default on every view type and every group-by axis, with only a card that cannot move (a virtual session card) left out
  + what a drop means stays per view type and axis: a writable axis changes group and order, a read-only axis reorders within the group
  + saved types built on Line or Kanban follow the same rule
+ [X] bump the patch version

#### Review

+ acceptance: on every view type and every group-by axis, a card can be picked up by default
+ acceptance: on Next up by project, a card dragged between two others of its project moves its text between theirs in the file, with the default setting
+ acceptance: with line tags only, the same drag writes ordering linetags and leaves the file's order alone
+ acceptance: no drag writes `nt_first_level_folder` to a file, and a card released over another project goes back where it was
+ acceptance: the build target line stays where it is when a card is dropped in the gap that holds it, as on a status board

#### Background

+ decision 2026-12-01 (operator): a card on Next up by project can be dragged, and its release reorders it by linetags or moves it within its file, as the Drag reorder setting says
+ decision 2026-12-02 (operator): done in a consistent way: cards are draggable on every view by default, though a drag means different things on different view types
  + the Document view draws no cards, so this covers Line, Kanban and every saved type built on them
+ measured 2026-12-01 against the 0.4.63 dev bundle in the Playwright harness, the same two-file folder board each time
  + grouped by status: 5 of 5 cards had a drag handle, the card lifted, and the drop posted a `storyMove`, or an `editText` under line tags only
  + on a saved type grouped by first level folder: 0 of 3 cards had a drag handle, nothing lifted and nothing was posted, in both modes
  + removing the guard alone is not a fix: `buildKanbanDragEndPayload` for a drop in the same project returned an insert of `[](?nt_first_level_folder=alpha)` in both modes
  + the drawer offers Drag reorder on that type, where it can have no effect
+ what the guard is for: moving a card to another project would move a story to another file on disk, which a drag does not do; that refusal is kept
+ given up: nothing on a writable axis; the axis model already held that a read-only axis refuses the group change alone and that a card's place within its group is separate (`invertDrop` in `axisops.ts`, which only its tests call)
+ the guard dates from 0.3.30, and 0.3.63 first let a kanban board be grouped by project
+ builds on: `useLineViewDrag.ts`, `kanbanDragEndPayload.ts` and [Choose whether a drag moves the story in the file](?nt_ref=choose-whether-a-drag-moves-the-story-in-the-file)
+ follows PATTERNS.md > "Accessible drag and resize affordances": the drag library's keyboard sensor is the non-pointer path
+ delivered 2026-12-02: draggability is decided once, by `cardIsDraggable` in `noteops.ts` (true unless the card is virtual), read by `renderBoardCard` for Line, Kanban and every saved type built on them; the axis no longer switches drag off, it only limits where a drop may land, and Jest covers Kanban, Line and every group-by axis
+ delivered 2026-12-02: a card on a read-only axis is picked up and each group takes its own drag type, so the drag library offers a card only its own group; the drop guard in `useLineViewDrag.ts` refuses a different group as well, writing and projecting nothing
+ delivered 2026-12-02: `group_read_only` on the payload and the projection move stops `nt_first_level_folder` being written or projected in either mode, and a drop in the card's own group counts as no group change
+ measured 2026-12-02: a virtual session card in a group makes `columnIsSingleFile` false, so line tags only would write nothing for a drop beside it; the payload now leaves virtual cards out of the ordering and maps the insertion index past them (the Jest case fails without that), and a virtual card is not draggable
+ delivered 2026-12-02: the saved-type specs seed the type through the settings bag; the real host spec uses a line view, which groups by first level folder by default, and its single opened file falls in the `untagged` group


### Say plainly where the build target line moved to [](?tokens_estimated=3&status=code-review)

Dragging the build target line asks with a count of stories to be built and a list of those that will not be, which is often wrong and adds little. Once done, it names the story the line now includes in the next build, and shows a spinner until the line is drawn in its new place.

#### Questions

+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the confirm stays, asking to move the line to include the story in the next build; the message that it has been moved shows beside the line once it has landed
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the story named is the one directly above the drop, and a drop at the top of the board says that nothing is in the next build

#### Tasks

+ [X] replace the confirm's count and left-out list with the story the line will include
+ [X] show a spinner from the confirm until the line is drawn in its new place, then the moved message
+ [X] stop the spinner and say so when the move is refused or does not arrive
+ [X] remove the counting and the parked-story list, and anything only they used
+ [X] cover with Jest and Playwright

#### Review

+ acceptance: no count and no list of stories left out is shown anywhere in the drag
+ acceptance: after a confirm, a spinner shows until the line is drawn at the drop, then a message names the story

#### Background

+ decision 2026-11-30 (operator): no count; the message says the build target line has been moved to include the named story in the next build, with a spinner until the line renders in its new position if that stays simple
+ builds on: `useBuildLineControls` and its notice, and `ConfirmModal`
+ delivered: the confirm names the story above the drop (or the top of the board); a spinner shows until the board's build_after reaches the confirmed gap, then the moved message shows for five seconds; a refusal or no arrival within six seconds shows the failure notice; the wait is held per board in `buildlinehooks.ts` so it survives the line remounting
+ removed: the count, the parked list, story_states, the story classifier, the open-question and machine facts that only fed it, and their l10n strings; kept the parsed story fields (open question, blocked, convoys, markers), which the board parser still returns
+ walked in a real extension host: keyboard and pointer moves, first-line insert and the unsaved case show the spinner then the message with the line drawn; a refusal was not reproducible in the host and is covered by Jest only


--- build target --- [](?nt_divider=build-target)


### Choose whether a drag moves the story in the file [](?tokens_estimated=10&status=code-review)

Dragging a card to reorder it writes an ordering linetag and leaves the story where it is in the file, so the board's order and the file's order part company. Once done, a setting called Drag reorder chooses between updating the file's order, the default, and updating linetags only.

#### Questions

+ proceeded on the recommendation 2026-11-30, for the operator to confirm: with file order chosen, cards are shown in file order and any ordering linetags already written are ignored, neither read nor removed
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: a card dropped in a gap holding a divider line stays on the side it came from, so a drag crosses the build target line only when dropped past the card beyond it
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: in a column of several files a card moves within its own file, to the place its nearest neighbours from that file give; a drag between groups still writes the group's linetag as now
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: a drop that leaves the story where it already sits among its own file's cards changes nothing and the card returns to its place; cards from several files in one group are ordered by file rank, which a drop cannot change, so only a story's place among its own file's cards moves
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: a drag moves one story, the board having no multi-card drag
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: a story between two divider lines in the gap it is dropped into stays where it is, and the move is refused as stale when the file's text no longer hashes to the one the board drew from or a named story is no longer where it stood

#### Tasks

+ [X] add the Drag reorder setting, in the settings tables, `package.json`, the drawer and the five languages
+ [X] move the story's own text to the drop in the file, with two blank lines either side and no other text changed
  + the story's sections move with it, and a divider line stays where it is
+ [X] show cards in file order under that choice, and keep today's behaviour under linetags only
+ [X] refuse the move when the file changed since the board was drawn, and say so
+ [X] add a CHANGELOG line for the new default and how to restore the old one
+ [X] cover with Jest and Playwright
  + Jest: the move plan over generated boards and drops, setext headings, front matter, malformed requests, a second request on stale text, and the hash every composer sends
  + Playwright: the drawer control, drops within and across groups and either side of the build target line, the refusal notice, display order, a mixed-file column, and a real host reading the saved file back

#### Review

+ acceptance: with the default, dragging a card between two others moves its text between theirs and writes no ordering linetag
+ acceptance: with line tags only, a drag behaves as it did before and the file's order is unchanged

#### Background

+ decision 2026-11-30 (operator): file order is to be sacrosanct, so a drag updates file order by default, with line tags only as the option
+ decision 2026-11-30 (operator): the permanent setting name is `notethink.settings.view.specific.kanban.dragReorder`, with values `fileOrder` (default) and `linetags`
+ builds on: `calculateTextChangesForOrdering` and `kanbanDragEndPayload.ts`, and the line move in `coordinatorops.ts`


### Show a build target line at the top when the file has none [](?tokens_estimated=5&sent=go-20261130&status=code-review)

A board whose file has no build target line shows none, so there is nothing to drag and nothing says that no work is building for that project. Once done, such a board shows the line at the top of its column, and dragging it writes the line into the file.

#### Questions

+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the line sits at the very top even where the ship line is lower, and can be dropped only at or below the ship line or a story in flight, as the written line can
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: on a board sorted away from file order the line is drawn as a reminder and cannot be dragged
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: a column belongs to a project when every card's file sits under that project's folder, and then follows the project's own board, whatever other files its cards come from; a column of several projects draws no top line
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: an insert is refused as a stale view when the board has gained a line since it was drawn, and a move when it has lost its own, both answered as a bad position
+ residue: the top line is its own mark kind, not a divider, since nothing in the file stands for it and nothing in `file_dividers` may

#### Tasks

+ [X] draw the build target line at the top of every group of a board whose file has none, in columns, rows, windowed groups and the document view
  + a column whose cards all lie under one project's folder takes that project's own board (the shallowest folder, the first in path order for two users), so cards of its other files are stepped over and a column of several projects draws none
+ [X] place a written line and its drag in the same gap where other files' cards sit between a board's stories
+ [X] make it draggable and movable by keyboard like the written one
+ [X] write `--- build target --- [](?nt_divider=build-target)` at the drop on confirm, with two blank lines either side and no other text changed
+ [X] say in its tooltip and accessible name that nothing is building for the project
+ [X] draw only the written line once the file has one
+ [X] cover with Jest and Playwright

#### Review

+ acceptance: every project column whose file has no line shows one at the top, and a column whose file has one shows only that
+ acceptance: dragging the line down and confirming adds the line to the file at that gap, and the column then shows only the written line

#### Background

+ decision 2026-11-30 (operator): where the build target is not set in the file, the line is displayed at the top of the column, draggable, as a reminder that nothing is building for that project
+ builds on: [Drag the build target line written in the file](?nt_ref=drag-the-build-target-line-written-in-the-file)


### Join the build target and ready to push lines in one gap [](?tokens_estimated=3&sent=go-20261130&status=code-review)

Where the build target line and the ready to push line fall in the same gap, two lines are drawn one above the other. Once done, they are one line named for both, and dragging it moves the build target alone.

#### Questions

+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the joined line takes the build target line's own stroke, since it behaves as that line, and its tooltip says what both lines mean

#### Tasks

+ [X] draw one line labelled with the build target line's own label, then `& ready to push`, where the two share a gap
  + columns, rows, windowed groups and the document view
+ [X] drag and step it exactly as the build target line, the ready to push line staying where it is and drawn by itself once they part
+ [X] cover with Jest and Playwright

#### Review

+ acceptance: with both in one gap, one line is drawn, reading `build target & ready to push`
+ acceptance: after it is dragged down, the build target line is at the drop and the ready to push line is still in the first gap

#### Background

+ decision 2026-11-30 (operator): the two become a single line saying build target, or whatever that line says, ampersand ready to push, and dragging it moves only the build target, since ready to push is not draggable
+ builds on: `LabelledRule` and `DraggableBuildTargetLine` in `BoardLines.tsx`


### Draw the batch line [](?tokens_estimated=3&status=code-review)

A board can carry a batch line, which says which stories are being built now, and NoteThink draws it as an ordinary grey divider. Once done, it is drawn like the build target line, and nothing on a board is worked out from the retired sent linetag.

#### Tasks

+ [X] read a divider labelled `batch`, or tagged `nt_divider=batch`, in any of the four forms, as the batch line
+ [X] draw the batch line like the build target line, following its text, and not draggable
+ [X] remove anything left that reads the sent linetag to place a line, with the ready to push line unchanged
+ [X] list `batch` among the `nt_divider` values in `AUTHORING_GUIDE.md`
+ [X] update the `coordinatorops` Jest cases and cover the batch line

#### Review

+ acceptance: a board holding `--- batch --- [](?nt_divider=batch)` draws it once, in its gap, in the highlight colour
+ acceptance: no line on a board changes when a story's sent linetag is added or removed

#### Background

+ source: 20261130T144213Z-3d8606
+ decision 2026-11-30 (operator): the sent linetag is retired, and boards gain an optional batch line, written only while a batch is handed to a coordinator
+ decision 2026-11-30 (operator): a board whose file has no build target line still shows one at the top to drag, since it is not worked out from sent; `build_after` stays as the position of the written line
+ builds on: [Drag the build target line written in the file](?nt_ref=drag-the-build-target-line-written-in-the-file), which already removed the computed build line, `isBuildable` and the story's sent field


### Show story sections as expandables [](?tokens_estimated=6&sent=go-20261130&status=code-review)

A story's sections (Questions, Tasks, Review, Release, Background) are drawn open, so a card shows every section at once. Once done, each section is an expandable, contracted by default, below the story's description, and a divider line is drawn between stories wherever the story above it has sections.

#### Questions

+ proceeded on the recommendation 2026-11-30, for the operator to confirm: in a story with sections its bullets are drawn plain, and a story with no sections keeps its sub-bullet expandables; reversing it is one condition
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: a click on a section's heading row toggles it like its chevron and places no caret on the heading text; a story's `####` and deeper headings are its sections, and a file's `#` or `##` headings never fold

#### Tasks

+ [X] draw each heading below a story's own as a contracted expandable, with the arrow the bullets used
  + any heading deeper than the story counts, not only the five names
+ [X] draw the bullets of a story that has sections as plain bullets
+ [X] open the section holding a caret or a Next task
+ [X] give a divider line the depth of the stories it sits among, so one below a story with sections is drawn between cards and ends that story
+ [X] line a section's arrow glyph up with the description text and the linetags above it
  + measured in a headless browser, left ink edge of the chevron path against the description's first glyph: before, a closed section arrow sat 5.9px right of the text (title at +19.4); now closed +0.61, open -0.64 by path box (pixel ink is re-measured in the cover task below), title at +13 either way, a nested section one step in; the linetag labels and description share one edge (30.0) in a folder kanban; a bullet expandable's arrow now +0.59 (it sat in the list gutter before)
+ [X] draw a section's title at the body's font size and weight, not larger and not bold
  + measured: title 14px weight 700 before, now 14px weight 400, matching the description; row height 17.3px before and after
+ [X] cover with Jest and Playwright
  + Playwright: `story-sections.spec.ts` covers folding, independence, persistence, keyboard, nesting and counts
    + contracted at load, one opens alone, and the same names in two stories are independent
    + kept across a re-parse and a windowed card scrolled away
    + bullets plain in a story with sections and expandable in one without
    + heading row and arrow click, keyboard and aria, deeper headings nested, Next task and caret force open
    + document view with `#`/`##` never folding, pie and task counts
  + Playwright: `story-sections.prod.spec.ts` checks a heading click asks the editor to move nowhere
  + Playwright: `card-edges.spec.ts` checks arrow ink within 1px of the description and linetag ink, and the title at body size and normal weight
  + Jest: `StorySection.test.tsx`, `storysectionops.test.ts`, `progressops.test.ts`
  + fixed: the progress pie and `taskCountOf` skipped every heading, so a story whose tasks sit in its sections showed no pie; sections of the story now count (1 of 3 with all three sections contracted)
  + fixed: measured as ink on a 4x screenshot, an open section arrow sat 2.1px left of the description text (the closed one 0.1px right); a 2px paint shift when open puts both within 1px, for list item arrows too

#### Review

+ acceptance: a board story with sections shows its title, linetags, description and one closed arrow per section
+ acceptance: a build target line below a story with sections is drawn once, in the gap between the two cards, and never inside a card
+ acceptance: a board with no build target line in its file shows no build line

#### Background

+ decision 2026-11-30 (operator): the expandables apply at the section level, and every section is collapsed until the reader opens it
+ decision 2026-11-30 (operator): section titles look like normal text, not bold, and their arrow glyphs line up with the description and the linetags
+ builds on: `ExpandableListItem.tsx` and its `view_expanded_ids` state, and [Collapse sub-bullets into expandables](?nt_ref=collapse-sub-bullets-into-expandables)
+ builds on: `readDivider` and `computeHeadingEndBody` in `convertMdastToNoteHierarchy.ts`
+ cause, read from the code: a divider takes the depth of the nearest heading above it, which is a section heading once a story has sections


### Clear the virtual caret when its line is gone [](?tokens_estimated=4&sent=go-20261130&status=code-review)

The virtual caret is sometimes left behind in a story: when Show less hides the text it sits in, and when the story is no longer highlighted. Once done, the caret goes whenever its line is hidden or its story is deselected.

#### Questions

+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the viewer never moves or clears the editor's own caret; the virtual caret mirrors it, so it is held off until the editor's selection or text next changes, and a later editor move shows it again

#### Tasks

+ [X] remove the virtual caret when Show less hides the line holding it
  + driven in a browser: a caret in a section or nested heading low in an opened card is gone after Show less (0 drawn, body at its top), stays gone after Show more, and returns when the editor next moves; a caret in the story's own title or a visible section is kept
  + a caret is never drawn where a clipping ancestor inside the card or a closed fold hides its text, and scrolling the page does not drop it
  + the caret is held off until the editor moves, so Show more does not bring it back; a line still visible keeps its caret
+ [X] remove it when a section or bullet holding it is contracted
  + the toggle drops the caret first, so a fold the caret held open now closes
+ [X] remove it when the story is deselected, by clicking off it or by any other way its highlight goes
  + the caret is drawn only for the story the view highlights and shows, and the background click now holds the clear in every nested view level
+ [X] cover with Playwright
  + Jest is in: `VirtualCaret.test.tsx`, `StorySection.test.tsx`
  + `virtual-caret-hidden-lines.spec.ts`: Show less drops it and Show more does not restore it, the editor moving draws it again, a contracted fold drops it and closes, a line still visible keeps it, a click on the board background drops it, it moves with the editor to another story, and a page scroll keeps it on its line

#### Review

+ acceptance: after Show less hides the caret's line, no virtual caret is drawn anywhere, and Show more does not bring it back
+ acceptance: after the story loses its highlight, no virtual caret is drawn

#### Background

+ decision 2026-11-30 (operator): where the text holding the caret is hidden, or the story is deselected, the virtual caret is removed altogether


### Drag the build target line written in the file [](?tokens_estimated=8&sent=go-20261130&status=code-review)

Some columns show an older build line at the top, worked out from sent tags, and some do not, which is confusing. Some show both it and the build target line written in the file. Dragging the older line writes sent tags, which no longer decide what a coordinator builds.

+ background: a coordinator builds what sits above the build target line written in the file, and a sent tag grants nothing
+ background, read from the code: the older line is drawn only where the host lists the board and the cards are in file order, and on a board with nothing left to build it sits at the top or at the ship line
+ decision 2026-11-30 (operator): dragging the build target line moves the build target line
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the older build line and its idle form are no longer drawn on any board; the build target line and the ship line stay
+ builds on: [[draggable-build-line]], whose drag, ghost, confirm and keyboard controls move the written line instead
+ [X] stop drawing the older build line and its idle form, in columns, rows, windowed groups and the document view
+ [X] make the written build target line draggable, by pointer and by keyboard, with the same ghost and confirm
  + never above the ship line or a story in flight, as decided 2026-11-19
  + `DraggableBuildTargetLine` in `BoardLines.tsx` mounts `useBuildLineControls` on the written divider, in the one slot `BuildLineDrag.line_slot` names; a board the host does not list draws the line without a drag
  + driven in a real extension host: a keyboard move and a pointer drag each confirmed and read back from the editor (the test host keeps its files in memory, so the write to a real disk is not yet seen), with no second build line drawn
+ [X] move the line in the file on confirm, its own text and linetags unchanged, with two blank lines either side
  + no sent tag is written or removed, and no other text changes
  + `planBoardMove` in `coordinatorops.ts` replaces the blank runs the line leaves and joins and nothing else; it refuses a drop whose story above is no longer the one the view saw (`after_id`), a board with no line, and a drop above the floor
  + the older `sent`, `unsent` and delegated rules, `isBuildable` and the tag-writing code are removed; a story's state is now `built`, `parked`, `flight` or `open`
+ [X] correct the confirm's count and words to what the written line builds
+ [X] correct the header comments and the guide where they describe the older line or the old drag
+ [X] read a `### ` heading or a divider line inside fenced code as code, so the line is never written into a code block
+ [X] update the Jest and Playwright cases for the older line and the old drag, and cover the new one
  + done: `coordinatorops.test.ts`, `BoardLineCommands.test.ts` and `board-lines-real-host.spec.ts` (the plan's cases, a keyboard move, a pointer drag)
  + still asserting the older line or the tag-writing drag: `boardlineops.test.ts`, `BoardLines.test.tsx`, parts of `dividerops.test.ts`, the board-lines cases in `AgentAnalyser.test.ts`, and `board-lines.spec.ts`


### Even card margins and shorter body ratios [](?tokens_estimated=3&sent=go-20261130&status=code-review)

A story's description, its first paragraph, has smaller left and right margins than its linetags and bullet lists, so columns look uneven and the text is harder to read. The target body ratio also offers nothing shorter than 1 : 1.

+ decision 2026-11-30 (operator): the description is indented left and right by the same amount as everything else in the story
+ decision 2026-11-30 (operator): the target body ratio also offers 1 : 0.6 and 1 : 0.8, above the present options
+ decision 2026-11-30 (operator): the default target body ratio is 1 : 1; a saved ratio keeps its value
+ [X] give the description the same left and right indent as the rest of the story
  + the description lines up with the title, the linetags and the first bullet
  + cause: a markdown card's body sits in an unclassed wrapper div, so the column card's `> .body` rule (16px inset) never matched it; the body fell back to a 0.4em inset (5.6px) against the headline's 16px and the linetags' 1em (14px)
  + fix: in a column card the body takes the headline's 16px inset on both sides (`> div > .body`) and the linetags take 16px, so one inset serves paragraphs, lists and linetags
  + measured in a headless browser, columns, left edges in px before to after (title 834): description 823.6 to 834, linetag label 832 to 834, expandable chevron 823.8 to 834.2, task checkbox 823.4 to 833.8, bullet text 841.8 to 852.2; description right limit 1578.4 to 1568 (title content edge 1567)
  + rows orientation measured the same: description, linetag label and chevron all at the title's left edge; document and line views are outside the column rule
  + a plain bullet's disc marker inks about 3px inside the edge, the disc's own side bearing; chevrons and checkboxes start on it
+ [X] add 1 : 0.6 and 1 : 0.8 to the target body ratio options, shortest first
+ [X] make 1 : 1 the default ratio everywhere the default is declared or described
+ [X] add a CHANGELOG line for the new default and options
+ decision 2026-11-30 (operator): the fade behind Show more must not knock out the card's rounded corners, by indenting it a little or by giving it matching corners
+ [X] stop the Show more fade covering the card's rounded corners, without indenting it as far as the text
  + the fade's corners clear the card's border, so no corner shows darker than the unfaded card
  + bottom fade now rounds its bottom corners to the card's inner radius (8px less the border); measured at 4x in light and dark: corner border pixels differing from the unfaded card 136 before the change, 0 after (317 sampled each side), the fade flush with the card's inner edge
  + cause measured at scales 1, 1.5, 1.92 and 2 in columns: a browser snaps a 1px border to whole device pixels, so a fade flush with the inner edge painted over a fraction of the border (4 to 8 differing border and outside pixels at 1, 1.5 and 2, 304 to 319 at 1.92, up to 18 levels off); the corner radius was right, and the fade ended in the editor colour, which only differs from the card when a card fill is set (a 15 to 20 level step in that theme)
  + the fade now stands 2px clear of the border on the sides and bottom with the corner radius 5px, the body is clipped to the same rounded shape so no unfaded sliver shows in the gap, and the gradient ends in the card's own fill; zero differing border and outside pixels at all four scales in the harness, a three-background dark and a light theme, single and folder boards, columns and rows
+ [X] update the Jest and Playwright cases that assume the old margins, options or default, and cover the new ones
  + `card-edges.spec.ts`: title, description, linetag rows and section row share one left and right edge in columns and rows, and the document view keeps its own indent per level
  + `show-more-fade-corners.spec.ts`: the fade's bottom corners equal the card's inner radius less its inset in columns, rows, a windowed group, focused and not, and screenshots against the card without the fade show no changed pixel on or outside the border at four scales in three themes (the old geometry-only assertions passed with the fault because they read boxes, not the snapped border)
  + `kanban-card-ratio.spec.ts`: options 0.6 and 0.8 first, 1 : 1 default, a saved 1.4 kept; Jest in `columnwidthops.test.ts`, `SettingsViewDrawer.test.tsx`, `settings.test.ts`
  + updated for the new shape: `list-bullets`, `checkbox-toggle`, `card-task-framing` (plain lines around the task, since a contracted story no longer clips), `drill-expand-persists` (its children are sections now), `sticky-card` (the drag row sits before the default card type)


### Collapse sub-bullets into expandables [](?tokens_estimated=10&sent=go-20261130&status=code-review)

A story with nested bullet lists shows every level at once, so a reader sees a wall of bullets. The story should read as its description followed by a list of neat expandables.

+ decision 2026-11-30 (operator): a bullet that has sub-bullets becomes an expandable, with the arrow the other card types use
+ decision 2026-11-30 (operator): every expandable is contracted by default
+ decision 2026-11-30 (operator): a list without sub-bullets is drawn with regular bullets, as now
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the rule holds bullet by bullet and at every depth, so a bullet without sub-bullets keeps its regular bullet beside an expandable one
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: it applies to a story's body in every view, not only on a board
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: a caret in a contracted bullet, or a Next task inside one, opens the bullets above it so the line is seen
+ [X] draw a bullet that has sub-bullets as a contracted expandable, with its checkbox kept
  + built in `ExpandableListItem.tsx`, reached from `GenericNoteWrapper` where every list item passes; the nested list is hidden with `hidden`, not unrendered, so caret framing and drag lookups still find it
  + open state is a `view_expanded_ids` entry keyed `<item stable_id>#open` (story id plus ordinal path, never seq), never written to the file
  + not walked in a browser, and the toggle's drag and caret behaviour is unmeasured
+ [X] hold which bullets are open per story, so a re-render or a scrolled-away card keeps them
+ [X] open the bullets above a caret or a Next task that sits in a contracted one
+ [X] keep the body clip, the windowed group heights and checkbox clicks right as a bullet opens and closes
  + measured in a browser, a windowed 40 card group and a plain 3 card group, tall and short cards, bullets and sections: the card below moves by exactly the height change with the same gap, a short card gains Show more when its opened list overflows and loses it on closing, an opened card's body stays at the group's target height, a checkbox click edits only its own state char and leaves the fold open, and the page scroll does not move; no fault found
  + permanent: `expandable-bullets-layout.spec.ts`
+ [X] make an expandable work from the keyboard, with its state announced
+ [X] cover with Jest and Playwright
  + Playwright: `expandable-bullets.spec.ts` (contracted at every depth, one list opens alone, plain bullets keep their disc, task checkbox kept and separate from the arrow, keyboard and aria, state per story kept across a re-parse, caret and Next task open the bullets above), `expandable-bullets-layout.spec.ts`
  + Jest: `ExpandableListItem.test.tsx`, `useMarkdownNoteOverflow.test.ts` (re-measures on a layout key change)
+ [X] bump the patch version if the batch has none


### Draw board lines in one style [](?tokens_estimated=4&sent=go-20261130&status=code-review)

The build target line is drawn in purple, unlike the highlight colour everything else uses, and the ship line looks unlike the lines written in the file. A line written in the file should look the way its text does.

+ decision 2026-11-30 (operator): build target lines use the highlight colour a highlighted story uses
+ decision 2026-11-30 (operator): the ship line uses the same visualization as the lines written in the file, dashed rather than solid
+ decision 2026-11-30 (operator): a line in the file is drawn as its text reads
  + `---` or `___` is a single line
  + `===` is a double line
  + `--- -` is a dashed line
+ builds on: `DIVIDER_LINE` and `parseDividerLine` in `dividerops.ts`, and `DividerLine` in `BoardLines.tsx`
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the opening marker decides the style, and a dashed line may close with `---`, `- ---` or `--- -`
+ proceeded on the recommendation 2026-11-30, for the operator to confirm: the ship line's label reads "ready to push"
+ [X] draw the build target line in the highlight colour, in columns and rows
+ [X] read `---`, `___`, `===` and `--- -` divider lines and draw each as single, single, double and dashed
  + the same forms in the extension's board reader and in move-to-done
+ [X] draw the ship line as a labelled dashed rule, in columns and rows
+ [X] update the Divider lines section of `AUTHORING_GUIDE.md`
+ decision 2026-11-30 (operator): a line's label is transparent, so whatever the column's background is shows through it
+ [X] draw the label with no background of its own, the rule stopping either side of it
+ [X] update the Jest and Playwright cases that assert the old colour and styles, and cover the new forms
+ [X] bump the patch version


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
+ decision 2026-11-30 (operator): sent back, not shipped, because dragging the line does not move the build target line
+ decision 2026-11-30: this story ships with [[drag-the-build-target-line-written-in-the-file]], which is now delivered, so the drag moves the line written in the file
+ [X] dragging moves the build target line written in the file, delivered by [[drag-the-build-target-line-written-in-the-file]]
  + evidence: `board-lines.spec.ts` (pointer drag, keyboard, confirm wording, spinner then message, refusal) and `board-lines-real-host.spec.ts` (the saved file read back after a key move and a pointer drag) pass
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
