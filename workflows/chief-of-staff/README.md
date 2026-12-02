# Chief of staff workflow pack

A small, self-contained pack for people who run coding agents against a `todo.md`. It gives you two agent skills, the story rules they rely on, a script that retires finished stories, and a board you can open in NoteThink.

## What is in the pack

[AGENTS.md](AGENTS.md) holds the story rules every agent follows (start there), and `CLAUDE.md` imports it for agents that read that name. The skills [what-next](skills/what-next/SKILL.md) and [me-now](skills/me-now/SKILL.md) build on it, `scripts/move-to-done.mjs` retires finished stories, and [todo.md](todo.md) and [done.md](done.md) are a worked example board you can open in the viewer.

## Use it

1. Install the NoteThink extension for VS Code, and open `todo.md` with **NoteThink: Open Viewer**. The first line, `# Todo [](?nt_view=kanban)`, asks for a kanban board, so each `###` story shows as a card and each card links to the file that explains it.
2. Make the skills available to your agent: copy the two skill folders into its skills folder, or point it at them here. Keep `AGENTS.md` in the repo root.
3. Run `/what-next` to get a plan for the next story, and `/me-now` to see what is waiting on you.
4. When a story ships, move it:

   ```
   node scripts/move-to-done.mjs <story-id> --dry-run
   node scripts/move-to-done.mjs <story-id>
   ```

   The script takes the story's title slug, its title or an `id=` value, appends the story to the end of `done.md`, removes its `status` key and keeps its other keys. It refuses while a task is still open. Pass `--dir <folder>` when your board is not in the current folder, or `--todo` and `--done` for explicit paths.

## Using the board in your own repo

Copy `AGENTS.md`, the `skills` folder and `scripts` into your repo, and start `todo.md` with `# Todo [](?nt_view=kanban)`. Keep two blank lines around every story, and put new stories at the top.
