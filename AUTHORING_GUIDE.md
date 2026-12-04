# NoteThink Authoring Guide

How to structure your markdown files so NoteThink renders them well - as
documents, as Kanban boards, and (in Folder mode) as cross-file aggregate
views.

This guide covers the conventions you need to follow as a **document author**.
For coding standards (TypeScript, React, file naming), see
[CODING_STANDARDS.md](./CODING_STANDARDS.md). For agent-facing project
guidance, see [AGENTS.md](./AGENTS.md).

**This guide is versioned. Current version: `1.5.0`.** See
[Versioning](#versioning) for what patch / minor / major changes mean and how a
file can pin itself to an older version.

---

## Versioning

The grammar this guide describes is versioned with [semantic
versioning](https://semver.org/) - `MAJOR.MINOR.PATCH`. The current version is
**`1.5.0`**. `1.5.0` added the `nt_divider=batch` value, the `___`, `===` and
`--- -` divider markers that set a line's stroke, and the folded drawing of a
story's sections (backward-compatible - files that don't use them are
unaffected); `1.4.0` added [divider lines](#divider-lines) and their optional
`nt_divider` linetag, and settled that a story's id is the slug of its title
(backward-compatible - files that don't use them are unaffected);
`1.3.0` added the optional `nt_card` card-type linetag
(backward-compatible - files that don't use it are unaffected);
`1.2.0` added the optional `nt_view=line`, `nt_group_by`, and
`nt_group_order` view-configuration linetags (backward-compatible - files that
don't use them are unaffected); `1.1.0` added the optional `nt_integration_mode`
and `nt_breadcrumb_last` view-configuration linetags (backward-compatible - files
that don't use them are unaffected); `1.0.0` was the first formally versioned
baseline of the existing grammar.

What each kind of change means for your files:

| Bump | What changes | Effect on existing files |
|---|---|---|
| **patch** (`1.0.x`) | Editorial fixes, clarifications, examples - the grammar itself is unchanged | None. Every file renders exactly as before |
| **minor** (`1.x.0`) | New, backward-compatible features (a new optional linetag, key, or behaviour) | None. Files that don't use the new feature render exactly as before |
| **major** (`x.0.0`) | Changes that could alter or remove how an existing construct is interpreted | A file written for an older major version *may* render differently - see locking below |

### The default: latest

Every file is interpreted against the **latest** version of this guide. Files
do **not** need to record which version they were written for, and most never
will. (We may revisit this once a second major version exists.)

### Locking to an older version

When a future **major** version introduces a breaking change, an author can
keep a file on the old behaviour by pinning it on the file root (`#`):

```markdown
# Todo [](?nt_view=kanban&nt_authoring_version=1)
```

`nt_authoring_version` accepts `MAJOR` or `MAJOR.MINOR` (e.g. `1` or `1.2`).
It is **reserved and documented now for forward-compatibility** - only versions
`1.0.0`, `1.1.0`, `1.2.0`, `1.3.0`, `1.4.0`, and `1.5.0` exist today (no major bump yet), so the flag
currently has no effect. It exists so that files authored today keep working unchanged the day
a `2.0.0` ships.

Mixed-version workspaces are supported: in Folder mode, different files may pin
different versions and each is interpreted independently.

---

## TL;DR

```markdown
# Todo [](?nt_view=kanban)


## New Relic integration [](?id=nr)

### Add APM agent [](?status=doing&epic=nr)

Description of the story goes here.

+ [ ] task one
+ [X] task two


### Add synthetic monitor [](?status=todo&epic=nr)

Another story.
```

- One `#` per file (the title).
- `##` is an **epic** (an optional grouping above stories). Add `[](?id=...)` to give a long epic name a short reference.
- `###` is a **story** (a Kanban card).
- Two blank lines before and after each story.
- Linetags use `key=value&key2=value2`. Spaces in values become `+`.

That's enough to get going. The rest of this document explains the rules in detail.

---

## File structure

### Heading levels are reserved

| Level | Meaning | Example |
|---|---|---|
| `#` | File title - exactly one per file | `# Todo`, `# Done` |
| `##` | Epic - an optional grouping above stories | `## New Relic integration` |
| `###` | Story - the unit that becomes a Kanban card | `### Add APM agent` |
| `####`+ | Sub-sections inside a story, drawn folded under the story's description | `#### Manual steps` |

You may skip `##` entirely - most projects don't use epics.

You may **not** use `##` for anything other than an epic. NoteThink's aggregate
view treats every `##` heading as an epic and every `###` heading as a story,
regardless of what you intended. Mixing meanings will produce a garbled Kanban.

### Spacing

- **No blank line** at the top of the file above the file's title.
- **Exactly two blank lines** before and after each story (`###`).
- **One blank line** between an epic heading and the first story under it.

The two-blank-line rule is what distinguishes a story break from a section
break inside a story. Tools that update `todo.md` / `done.md` rely on it.

### `todo.md` and `done.md`

Each developer keeps their work in two files at
`docstech/users/<username>/todo.md` and `docstech/users/<username>/done.md`.

- Stories in `todo.md` are read **top-to-bottom** - the next story to work on
  is always the one at the top.
- When all tasks in a story are checked off, move the whole story from
  `todo.md` to the **end** of `done.md` (preserve the two-blank-line spacing).

---

## Linetags

A **linetag** is an empty markdown link with a query-string body, written at
the end of a heading or paragraph. It carries metadata that NoteThink reads
but humans (and GitHub) treat as invisible.

```markdown
### Add APM agent [](?status=doing&epic=nr)
```

That `[](?status=doing&epic=nr)` is a linetag with two keys: `status=doing`
and `epic=nr`.

### Why the `[]` is empty

A markdown link with empty link text and no visible characters renders as
nothing on github.com. NoteThink's parser ignores the empty `[]` but reads the
URL. So linetags carry data without polluting the rendered prose.

You can also write linetags with link text - `[Done](?status=done)` - in which
case GitHub renders "Done" as a clickable link and NoteThink uses the same
metadata. Most authors use the empty form.

### Anatomy

```
[link-text](?key1=value1&key2=value2&key3=value3)
^         ^ ^                                   ^
|         | |                                   |
|         | |                                   end of linetag
|         | start of linetag (the leading ?)
|         |
|         link destination begins
|
optional visible link text
```

### Multiple keys

Separate keys with `&`, just like a URL query string:

```markdown
### Some story [](?status=doing&epic=phase3&time_estimated=180)
```

Order is irrelevant. Keys are unique within a single linetag - if you write
the same key twice, the last value wins.

### Multiple linetags on one line

You can stack linetags side by side. NoteThink merges them as if they were a
single linetag:

```markdown
### Some story [](?status=doing) [](?epic=nr)
```

Equivalent to:

```markdown
### Some story [](?status=doing&epic=nr)
```

The merged form is preferred unless you have a reason to split (e.g. one
linetag is auto-generated and another is hand-written).

### Encoding rules - what to type when your value contains a special character

NoteThink linetag values are URL-form-encoded. The full set of rules:

| Character in your value | Type instead | Why |
|---|---|---|
| space | `+` | CommonMark forbids spaces in unbracketed link destinations; `+` is the form-encoding standard for space and decodes back automatically |
| literal `+` | `%2B` | because `+` now means space |
| literal `&` | `%26` | because `&` separates linetag keys |
| literal `)` | avoid | it terminates the link destination - pick another character |
| literal `=` | (no escape needed) | NoteThink uses the *first* `=` as the key/value separator, so subsequent `=` characters pass through unchanged |
| every other character | as-is | including `.`, `:`, `-`, `_`, `/`, accented letters, emoji |

In practice you'll only ever hit the `+`-for-space rule. The others exist for
edge cases.

#### Example

You want to set the epic to `Phase 3 - New Relic & APM`.

Wrong:

```markdown
### Some story [](?epic=Phase 3 - New Relic & APM)
```

This breaks GitHub rendering (spaces aren't allowed in CommonMark link
destinations) and also splits at the `&` into two keys (`epic=Phase 3 - New
Relic ` and `APM=`).

Right:

```markdown
### Some story [](?epic=Phase+3+-+New+Relic+%26+APM)
```

Or - better - use a stable id (see [Epic references](#epic-references) below):

```markdown
## Phase 3 - New Relic & APM [](?id=phase3)

### Some story [](?epic=phase3)
```

### Why not `%20` for spaces?

You can use `%20` and NoteThink will decode it correctly, but `+` is shorter
and is the standard for form-encoded URLs. Stick with `+`.

### Why not just allow spaces?

NoteThink's own parser would accept literal spaces. The reason we don't allow
them is that the same `todo.md` files are also viewed on github.com and other
markdown renderers, which strictly follow CommonMark. CommonMark requires that
link destinations contain no spaces, so `[](?epic=Phase 3)` would render as
visible markdown source on GitHub instead of an invisible empty link. Using
`+` keeps the file rendering cleanly in every viewer.

---

## Reserved linetag keys

These keys have special meaning in NoteThink. Avoid using them for your own
metadata.

### Linetag prefixes (`nt_` and `ng_`)

NoteThink's internal/directive keys carry a namespace prefix so they stay
distinct from your content attributes:

- **`nt_`** is the canonical prefix (short for **n**ote**t**hink). It is what
  NoteThink **writes** going forward, and the form you should author -
  `nt_view`, `nt_card`, `nt_level`, `nt_child_status`, `nt_kanban_ordering_weight`.
- **`ng_`** is the legacy prefix inherited from the predecessor project. It is
  still **accepted on read** as an equal synonym for the directive keys
  (`ng_view` ≡ `nt_view`, `ng_level` ≡ `nt_level`, …) so older files keep
  working. When both forms are present on the same heading, `nt_` wins.
- **Content attributes are unprefixed** - `status`, `epic`, `id`, `order`,
  `time_estimated`, `time_taken`. They describe your content and render as
  visible chips; they take no prefix.

**One exception:** the child-attribute *inheritance* directives are `nt_` only
- `nt_child_<key>`, `nt_child2y_<key>`, `nt_childall_<key>`. Legacy
`ng_child_*` is **not** inherited; author inheritance with the `nt_` form.

### View configuration

Set on the file root (`#`) or any heading to override how that subtree
renders.

| Key | Effect |
|---|---|
| `nt_view` | View type for this subtree: `auto`, `document`, `kanban`, `line`. Legacy `ng_view` is still accepted on read. See [The Line view and grouping](#the-line-view-and-grouping) |
| `nt_card` | How each note is drawn, independently of the view: `auto`, `card` (the full card - pill, title, attributes, body) or `sticky` (a sticky in its project's colour - pill and title only). Set on the file root (`#`). In Folder mode it is majority-voted across files, same as `nt_view`. Legacy `ng_card` is accepted on read. See [Card types](#card-types) |
| `nt_group_by` | The attribute the **Line** view groups by: an attribute key present on your stories (e.g. `assignee`) or the implicit key `nt_first_level_folder` (each file's first path segment / project folder). Defaults to `nt_first_level_folder` when unset. Set on the file root (`#`). In Folder mode it is majority-voted across files, same as `nt_view`. See [The Line view and grouping](#the-line-view-and-grouping) |
| `nt_group_order` | The order the groups appear in on the Line view's grouped axis (optional). Set on the file root (`#`) - the same idea as Kanban's column order |
| `nt_integration_mode` | The integration mode this file opens into while the view is in **auto**: `current_file` or `folder`. In auto the view follows it; changing the mode or navigating away from the file's intent pins your own choice. Set on the file root (`#`). `nt_`-only - no `ng_` form |
| `nt_breadcrumb_last` | The breadcrumb segment this file opens scoped to while in **auto** - a folder name (narrows folder-mode aggregation to that subfolder, implying folder mode) or an epic/story headline (scopes the note hierarchy). Seeds the initial position; navigate away freely. Set on the file root (`#`). `nt_`-only |
| `nt_level` | Render level (advanced; usually leave unset). Legacy `ng_level` is still accepted on read |
| `order` | Which end of the file holds the **newest** stories: `newest-at-top` (default) or `newest-at-bottom`. Read off the file root (`#`) only. Tells Folder mode which end to keep when the per-file note cap truncates the file - see [Per-file note cap](#per-file-note-cap-and-the-order-linetag) |
| `nt_authoring_version` | Pin this file to an older Authoring Guide version (`MAJOR` or `MAJOR.MINOR`, e.g. `1` or `1.2`) instead of the latest. Set on the file root (`#`). Reserved for forward-compatibility - only `1.0.0`, `1.1.0`, `1.2.0`, `1.3.0`, `1.4.0`, and `1.5.0` exist today (no major bump), so it has no effect yet. See [Versioning](#versioning) |

#### The Line view and grouping

`nt_view=line` selects the **Line** view - the single-axis card-group view. Like
Kanban it lays stories out as cards in groups, but *you* choose which attribute
the groups are grouped by. Kanban is simply Line preset to group by `status`, so
`nt_view=kanban` is unchanged and still means "groups by status".

Set the view on the file root (`#`):

```markdown
# Todo [](?nt_view=line)
```

In Folder mode the view type is majority-voted across the files' top-level
`nt_view` linetags, exactly as today.

**Choosing the group axis with `nt_group_by`.** On a Line board, `nt_group_by`
names the attribute whose values become the groups. Its value is either:

- an **attribute key present on your stories** - e.g. `nt_group_by=assignee`
  gives each `assignee` value its own group; or
- the implicit key **`nt_first_level_folder`** - one group per file's first path
  segment (its project folder).

When unset it defaults to `nt_first_level_folder`. Set it on the file root next
to the view:

```markdown
# Board [](?nt_view=line&nt_group_by=assignee)
```

In Folder mode `nt_group_by` is majority-voted across files (the same auto
semantics as `nt_view`), and the Line board labels the resolved key as
"Auto (Assignee)".

**Drag depends on what you grouped by.** Grouping by an authored attribute lets
you **drag a card between groups to rewrite that attribute** - drop a card in the
`bob` group and its `assignee` becomes `bob`. Grouping by `nt_first_level_folder`
is **read-only** for a group change: a card drags within its own project and the
drop reorders it as the Drag reorder setting says, but a card released over another
project's group goes back and nothing is written, because moving it would mean
moving the file on disk. The drop never writes `nt_first_level_folder`.

**What a drop writes: the Drag reorder setting.** By default (`Updates file order`,
`notethink.settings.view.specific.kanban.dragReorder` set to `fileOrder`) a drop
moves the story's own text in its file, and a card dropped into another group also
has that group's linetag written, in one edit, so one undo puts both back. A
story is its `###` heading to the next `###`, `##` or `#` heading or divider line,
`####` sections and fenced code included, and its text moves byte for byte with
exactly two blank lines where it leaves and where it joins. The story goes right
after the nearest card of its own file above the drop, else right before the
nearest below it; a story may move into another epic's `##` section, and a drop
that leaves a story where it already sits among its own file's cards changes
nothing. Cards show in file order, and any `nt_kanban_ordering_weight` already in
the file is neither read nor removed. A dividing line in the gap keeps a card that
stays in its group on the side it came from, so it crosses the line only when
dropped past the card beyond it. The move is refused, with a notice and no change,
when the file changed since the board was drawn. Set the choice to `linetags`
(`Updates line tags only`) to keep the file's order alone and write an
`nt_kanban_ordering_weight` linetag instead.

**Ordering the groups with `nt_group_order`.** `nt_group_order` (optional) sets
the order the groups appear in on the grouped axis, following the same idea as
Kanban's column order. Set it on the file root.

#### Card types

`nt_view` chooses how notes are **laid out**; `nt_card` chooses how each one is
**drawn**. The two axes are independent, so any card type works in any view.

The one note it does not reach is the view's own container - the note a Document
view opens at, whose body is where every note below it appears. That always
renders as the full card, whatever you pick, because drawing it compact would
take the whole document with it. The cards inside it are the ones the choice is
about.

| Value | What you get |
|---|---|
| `card` | The full card: origin pill, title, attribute chips, body |
| `sticky` | A sticky: origin pill and title only, on paper with its bottom-right corner curled, tilted a little and casting a shadow, as if stuck on a board. The paper takes the colour of the note's project pill, or yellow when the note has no project |
| `auto` | Resolve it rather than pin it (the default) |

Set it on the file root (`#`), alongside the view if you want both:

```markdown
# Board [](?nt_view=kanban&nt_card=sticky)
```

In Folder mode the card type is majority-voted across the files' top-level
`nt_card` linetags, exactly as `nt_view` is, and one vote is counted per file.
When the vote ties, or no file declares a card type, the view's own default card
applies. That is the full `card` unless the view's settings choose another: Kanban
has a **Default card type** setting in its view settings, so a Kanban board can
default to `sticky` while every other view stays on `card`.

`auto` is the default, so a file that says nothing about cards renders exactly as
it always has. Use `sticky` when a board is for scanning titles rather than
reading detail; the notes are unchanged on disk, only their rendering differs.

### Story status

Set on a story (`###`) heading.

| Key | Effect |
|---|---|
| `status` | Story status: `todo`, `doing`, `blocked`, `done`, etc. Maps to Kanban columns |
| `time_estimated` | Forward-looking forecast in minutes (forecast only - never put actual time here) |
| `time_taken` | **Actual** time worked, in minutes. Non-zero by definition. Never write an estimate here - these values may feed billing |
| `epic` | Reference to a parent epic - see below |

### Inherited attributes

Set on an `##` epic, `###` story, or any subtree root to propagate a value
down to descendants.

| Key | Inherits to |
|---|---|
| `nt_child_<key>` | direct children only |
| `nt_child2y_<key>` | grandchildren only |
| `nt_childall_<key>` | all descendants |

For example, `[](?nt_child_status=done)` on a `# Done [](?nt_child_status=done)`
heading marks every direct child story as `status=done` without each story
having to repeat the linetag.

A child's own real linetag always wins over an inherited value.

### Reserved structural keys (set by NoteThink, not by you)

You should never write these by hand. NoteThink computes them.

| Key | Purpose |
|---|---|
| `id` | Optional short identifier for an epic (`##` heading), or a tie-breaker between two stories in one file whose titles give the same slug - see [Stable ids](#stable-ids-the-title-slug) |
| `nt_kanban_ordering_weight` | Per-card position weight written by the Kanban view when you drag cards to reorder them under the `Updates line tags only` Drag reorder setting; the default moves the story's text instead and ignores the weight. Internal - never write it by hand |

`id` is the one exception: you set it on a `##` epic heading to give it a short
reference, or on a story only to tell it apart from a same-titled story in the
same file.

### Divider line key

| Key | Effect |
|---|---|
| `nt_divider` | Marks a [divider line](#divider-lines) as a special one, and may be set on any divider. `build-target` is the line a coordinator reads as the end of what it builds, and `batch` is the line that says which stories are being built now |

### Divider lines

A **divider line** is one plain Markdown line between two stories, written
`--- label ---`, `___ label ___`, `=== label ===` or `--- - label ---`,
optionally followed by a linetag block:

```markdown
### First story

+ [ ] a task


--- build target --- [](?nt_divider=build-target)


### Second story
```

- It is an ordinary CommonMark paragraph, not a thematic break, because text
  follows the opening dashes. Keep it on a line of its own, with a blank line
  either side.
- It **ends the story above it**: the divider is never folded into any story's
  body, and it stays where it is when the story moves (for example to `done.md`).
  It may sit directly under the file title, with no story above it (once every
  story above it has shipped), and several may follow one another.
- It is drawn on the board as a **labelled rule** between the cards either side
  of it, by their place in the file. A board grouped by status or another key
  draws it in every group that holds cards from both sides of it, wherever the
  story above it sits. A group whose cards all sit below it draws it first, and
  one whose cards all sit above it draws it last, as the ship line does.
  A group sorted away from file order draws none.
- The **opening marker sets the stroke**: `---` and `___` draw a single line,
  `===` a double line, and `--- -` a dashed line, which closes with `---`,
  `- ---` or `--- -`. The label never includes the marker's characters.
- Ordinary dividers are grey. The **build target line**, the **batch line** and
  the ship line (the dashed `ready to push` rule above the stories ready to
  push) take the highlight colour a highlighted story is drawn in.
- Dragging a card never moves a divider: a drag moves the story's own text (or
  writes ordering weights, under `Updates line tags only`) and changes statuses,
  never the divider line (only the build target line's own drag moves its text). A card dropped into the gap a divider
  is drawn in is shown on whichever side of it the card's place in the file puts it.
- Any label is a divider. `build target` (in any case), or the linetag
  `nt_divider=build-target`, makes it the build target line, which means a
  coordinator builds every story above it and nothing below it (the lowest
  one counts when a board has several).
- The build target line is the one divider the viewer moves: drag it, or use
  the arrow keys, Home and End, and confirm; the confirmation names the story the
  line will include in the next build, and a spinner shows until the line is drawn
  in its new place. The move rewrites only the line's
  own text, to just below the story above the drop with two blank lines
  either side, and tags no story.
- The **top line**: a board whose file has no build target line draws one,
  labelled `build target`, before its first story in each group that shows only
  that board's stories, as a reminder that nothing is building for the project.
  It is not in the file. Drag it, or use the keys, to a gap and confirm, and
  `--- build target --- [](?nt_divider=build-target)` is written there with two
  blank lines either side; from then on only the written line is drawn. A board
  sorted away from file order draws the top line but cannot move it.
- A gap has room for one line, so where several lines fall in the same gap
  they are drawn as **one line** naming each in file order with ready to push
  last, joined by `&`: `batch & build target`, or
  `build target & ready to push`. It takes the stroke of the build target line
  (written or top) where one is in the gap, else of the batch line, else of the
  first divider. It moves as the build target line alone: the other lines stay
  where they were and are drawn by themselves once they part.
- The **batch line**, `--- batch --- [](?nt_divider=batch)` (the label `batch` in
  any case works too), is written only while a batch is handed to a coordinator.
  The stories above it are the batch being built now. It is drawn in the
  highlight colour in its own stroke, and is not draggable.
- Linetags on the line parse as they do on a heading.

---

## Front matter (document scope)

A YAML or TOML **front matter** block at the very top of a file - fenced by
`---` (YAML) or `+++` (TOML) - is lifted into the file's **document root**, and
each `key: value` pair becomes a linetag on that root, treated *identically* to a
linetag authored on a heading. Front matter is therefore the **broadest,
document-scoped layer** of the linetag model, not a separate metadata channel.

```
---
nt_view: kanban
status: active
nt_childall_owner: alex
---

# Project board

### First story [](?status=doing)
```

- **Same keys, same meaning.** Author the keys you already know - `nt_view`,
  `order`, `status`, `nt_child_<key>`, etc. A front-matter `nt_view: kanban`
  behaves exactly as if it were written on the file's `#` H1.
- **Precedence - most-specific wins.** Front matter sets document-wide defaults
  that anything below can override: an H1 linetag beats a front-matter value, an
  H2 beats the H1, and a story's own linetag beats everything inherited. This is
  the same "a child's own real linetag wins" rule from
  [Inherited attributes](#inherited-attributes) - front matter is simply the top
  of that chain.
- **Only inheritance directives propagate.** As on a heading, just the
  `nt_child_<key>` / `nt_child2y_<key>` / `nt_childall_<key>` forms flow down to
  descendants - front-matter `nt_childall_owner: alex` reaches every note, while a
  bare `status: active` stays on the document root and does **not** leak to
  children.
- **Display.** In Current-file mode the unprefixed front-matter keys render as a
  document-level chip strip at the top of the view (prefixed directive keys such
  as `nt_view` stay invisible, exactly like on a heading). Folder mode aggregates
  many files, so there is no single document scope and the strip is suppressed -
  but each file's front-matter inheritance is still resolved per file before the
  merge, so `nt_childall_*` and friends keep working in both modes.

### Document-level `order` vs H1 `order`

`order` is scope-sensitive. On the `#` H1 it governs where new stories are
inserted *under the H1*. In **front matter** it governs insertion relative to the
*whole document* - so `newest-at-top` at document scope can place a new note
**above** the H1, whereas at H1 scope the new note lands below it. Document-level
`order` is read off the root independently; an H1 `order` overrides it for the
per-file cap (see
[Per-file note cap](#per-file-note-cap-and-the-order-linetag)).

---

## Epics and stories

### Epics are optional

If your file has no `##` headings, every `###` is a story directly under the
file title. That's the common case.

If your file uses `##` epics, NoteThink groups stories under their parent
epic. In a Kanban view, epic membership shows as a small badge on each card.

### Epic references

A story can declare which epic it belongs to in three ways. NoteThink
evaluates them **most-specific first** and stops at the first hit:

1. **Direct linetag on the story** - `[](?epic=X)`
2. **Inherited linetag from an ancestor** - `[](?nt_child_epic=X)` on a parent
3. **Structural** - the story sits under a `##` heading; that heading is the
   epic

For methods 1 and 2, the value `X` is resolved against all loaded epics:

- if some epic has `[](?id=X)`, that's the match
- else if some epic's stripped headline equals `X`, that's the match
- else the literal value is rendered as the badge label, with no link

**References are exact-match. Regex and globs are not supported** for
references. (View-level filters that *query* across stories may use regex in
future, but that's a separate feature.)

### Stable IDs for long epic names

Epic headlines tend to be long (`## New Relic APM & Synthetic Monitoring`). A
story that tags `epic=New+Relic+APM+%26+Synthetic+Monitoring` is hard to type
and brittle if you rename the epic.

Add a short stable id to the epic and reference by that id:

```markdown
## New Relic APM & Synthetic Monitoring [](?id=nr)

### Add APM agent [](?epic=nr)
### Add synthetic monitor [](?epic=nr)
### Wire alerts [](?epic=nr)
```

If you later rename the epic from `## New Relic APM & Synthetic Monitoring` to
`## New Relic monitoring`, the references still resolve because the `id=nr`
stays put.

### When to use IDs vs exact names

- **Use IDs** when you have more than two or three stories per epic, or when
  the epic name is long, or when the epic name might change.
- **Use exact names** for one-off references where adding an id feels like
  ceremony.

Both work. You can mix them.

### Stable ids: the title slug

Every note carries a `stable_id` at runtime. A story's id is **the slug of its
title**, derived the same way everywhere: lowercase, every run of characters
outside `a-z` and `0-9` becomes one dash, and the ends are trimmed. `### Fix the
login redirect [](?status=doing)` is `fix-the-login-redirect`. The linetags on
the heading are not part of the title, so changing a status never changes the
id.

You do not write an id to reference a story. Refer to it by its slug, and a
tool that moves it (to `done.md`, for example) finds it the same way. Renaming a story
changes its slug.

An explicit `[](?id=slug)` linetag overrides the slug. **Write one only to tell
apart two stories in the same file whose titles give the same slug**, or to give
a long epic name a short reference (the `id=nr` pattern above). An explicit id
is frozen once written, so it survives later title edits; that is its purpose,
not a reason to pin every story.

**Leave it implicit (write nothing) for:**

- Drag keying or Kanban column projection, which are in-session operations.
- Holding the selected note across a re-parse.
- Ordering, sorting, or any intra-session matching.

#### Duplicate headlines

Two stories with identical titles in one file give the same slug. This is fine for transient use (React keys, in-session selection). If you need to reference one of them, author a distinct `id=` on it to tell them apart.

```markdown
## Authentication [](?id=auth-phase1)

## Authentication [](?id=auth-phase2)

### Wire login [](?epic=auth-phase1)
```

### Cross-project epic references

In Folder mode (and the upcoming cross-project Kanban), an epic id is
resolved against all loaded epics. If two projects each have an epic with
`[](?id=auth)`, a story in either project that says `epic=auth` will resolve
to the epic from its own file (each project resolves independently). If you
genuinely need to reference an epic in a *different* project, use a
namespaced id: `[](?id=zoombuzz/auth)` and `[](?epic=zoombuzz/auth)`.

---

## Folder mode

NoteThink has two integration modes, selected from the toolbar at the top of
the view.

| Mode | What it shows |
|---|---|
| **Current file** | The file open in the active editor |
| **Folder** | Every `*.md` file under the active file's folder, merged into one view |

In Folder mode, NoteThink:

1. Loads every `*.md` file under the folder. The include and exclude filters
   in the **Files drawer** narrow that set (to `**/{todo,done}.md` for the
   story files described above, say). When none of the loaded files holds a
   story, the board shows its columns with a note linking to the Files drawer.
2. Walks each file's tree:
   - depth-3 (`###`) headings become stories on the merged board
   - depth-2 (`##`) headings become epics; their depth-3 children become stories
     stamped with the epic
3. Merges all stories into one synthetic root.
4. Picks one view type (`auto`, `document`, `kanban`, `line`) by majority vote
   across the files' top-level `nt_view` linetags (legacy `ng_view` still
   counts). For a `line` view it likewise majority-votes `nt_group_by` to pick
   the shared group axis.
5. Renders one view, one toolbar, one breadcrumb.

Each story shows a small **origin pill** with the source file (and epic, if
any). Clicking it opens the source file at the story's location.

Editing a checkbox or status in Folder mode writes to the correct origin
file - the merged view is just a presentation layer.

### Breadcrumb in Folder mode

The breadcrumb's path segments represent the **aggregated folder**, not
any single file. Clicking a path segment narrows the aggregation to that
subfolder.

The note-hierarchy segments after the path operate on the merged tree -
clicking an epic name in the breadcrumb scopes the view to that epic's
stories.

### Per-file note cap and the `order` linetag

Folder mode caps how many top-level stories it takes **from each source
file** (default **10**, adjustable in the Files drawer - see below). Without
this, a long `done.md` with hundreds of completed stories would swamp the
merged view with mostly-irrelevant history.

Which end of the file the kept stories come from depends on the file root's
`order` linetag:

| `order` value | Meaning | Cap keeps |
|---|---|---|
| `newest-at-top` *(default - also used when `order` is absent or unrecognised)* | The newest stories are written at the **top** of the file (e.g. `todo.md`: the next thing to do is first) | the **first** N stories |
| `newest-at-bottom` | The newest stories are appended at the **bottom** of the file (e.g. `done.md`: the most recently completed work is last) | the **last** N stories |

```markdown
# Done [](?nt_view=kanban&nt_child_status=done&order=newest-at-bottom)
```

Notes:

- The cap and `order` apply **only in Folder mode**. Current-file mode always
  shows the whole file.
- The kept stories are always presented **newest-first** so every file reads
  consistently in the merged view (newest at the top of its column). For
  `newest-at-top` files that is just document order; for `newest-at-bottom`
  files the kept slice is reversed (the document-bottom story sorts first).
- The cap counts the stories a file contributes (depth-3 `###` headings,
  including those nested under `##` epics), in document order.
- Adjust the cap (or set it to a large number to effectively disable it) per
  view from the **Files drawer**; the value persists with the view like the
  include/exclude globs.

### Best practices for files that will be aggregated

- **Stick to the heading levels** - `#` for the title, `##` for an optional
  epic, `###` for stories. Don't use `##` for sub-sections inside a story.
- **Give long-named epics an `id`** to keep references readable.
- **Keep status linetags on stories**, not on the file root - the file root's
  status would propagate to every story via inheritance and override your
  per-story values.
- **Don't repeat epic linetags** that you can inherit. If every story under a
  `##` heading has the same status, set `nt_child_status=...` on the heading
  once instead.

---

## Validating your file

Before pushing changes to a `todo.md` / `done.md`:

1. Open the file in NoteThink (Current file mode). Does the document view
   show what you expect? Does the Kanban view group stories correctly?
2. Switch to Folder mode. Are there any stacked headers, frozen
   breadcrumbs, or stories that show up in the wrong column? If yes, you
   likely have a heading-level mismatch (e.g. a `##` where you meant `###`).
3. Open the file on github.com. The empty linetags should be invisible. If
   you see `[](?...)` text leaking into the rendered output, you've used a
   character that needs encoding (most often a literal space - replace with
   `+`).

---

## Quick reference card

```markdown
# File title [](?nt_view=kanban)


## Epic name [](?id=epic-id)

### Story title [](?status=doing&epic=epic-id&time_estimated=180)

Story description.

+ [ ] task one
+ [X] task two

#### Sub-section inside the story

More content.


### Another story [](?status=todo)
```

Encoding cheat-sheet:

| You want | You write |
|---|---|
| space | `+` |
| literal `+` | `%2B` |
| literal `&` | `%26` |
| literal `)` | avoid |

That's the whole grammar.
