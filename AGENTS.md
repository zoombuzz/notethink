# NoteThink Agent Guidelines

NoteThink is a VS Code extension that renders markdown files as interactive visualizations, with a React webview and a reusable component library (`notethink-views`). The repo, `zoombuzz/notethink`, is public and ships to the VS Code Marketplace.

Workspace-wide rules (story lifecycle, version bumps, commit policy, git workflow, the releaseable-state gate, dev-server lifecycle) live in [`../AGENTS.md`](../AGENTS.md). Read both: this file holds notethink's overrides and the public-repo rule.

## This repository is public: everything committed is published

`zoombuzz/notethink` is a public GitHub repository. Everything committed here is published the moment it is pushed, including `docstech/` story boards, reports and test fixtures. Removing it in a later commit does not unpublish it, because it stays in git history and on GitHub. **This is a hard rule: before writing anything into this repo, and again before committing, ask whether it is safe and insensitive to publish.** Never commit:

- **secrets, or where secrets are kept**: no tokens or keys, and no secret-store key names, `TF_VAR_*` names, or eyaml, puppet or hieradata paths. A build or publish script reads a credential from the environment by a generic name; where it is stored belongs in the private infrastructure repo.
- **anything about the operator's machines, accounts or sessions**: home or other absolute paths, usernames, hostnames, uids, session ids, transcript paths, or the names of internal tools and scripts.
- **commercial material**: notethink is a free VSCode extension, so there aren't any commercialisation plans, but promotion or marketing plans, audiences, channels, user or install counts beyond what the public Marketplace listing shows, analytics property or stream ids, and ad plans, are not stored here.
- **the operator's private words or internal process**: a quote from a conversation, who decided what without whom, or an agent's mistakes and retries. Record the decision and what was built, not how the conversation went.
- **links or paths into private repositories or tools** that a reader of this repo cannot open. The one exception is the agent instruction files (this file, `CLAUDE.md` and `CODING_STANDARDS.md`), which may point at the workspace's shared standards and at notegit by relative path, because that is how agents find them.

Write a story as a contributor would read it: the problem, the decision and what shipped. **Stories containing any of the excluded material listed above are filed on notegit's `todo.md`, not here**, even when part of the code change lands in this repo; so is any note that can only be written by naming one of the above. Before committing, read the diff of `docstech/`, `README.md`, `media/` and any fixture against this list, and leave out whatever fails it.

## Cruft that only makes sense on one machine

`zoombuzz/notethink` is public, so its next readers are contributors and users who have none of the tooling any given author happened to use. A reference that resolves only in one person's setup does not fail loudly for them: it reads as noise, or as a lead they follow and lose time on. This is about usefulness, not safety (the hard rule above covers that), and it is judgement, so nothing here wants sweeping. **The test is one question: would this line still mean something to someone who has just cloned the repo?**

- **Pointers nobody else can follow** - a link to a page only the author's account can open, a path under `~/.claude/`, a session scratchpad directory, a workstation hostname, an absolute path out of one person's home. **Say the thing rather than point at it**: where a design exploration or a scratch document produced a decision, the decision belongs in the story or the comment, written out in full.
- **Residue of how the work got done** - which tool ran what, where a copy was made to check something, how many attempts it took. Record what was decided and what it means; the method earns its place only when a future reader would have to repeat it.
- **Naming the tooling as a fact of the world is fine.** `DEFAULT_EXCLUDE_FILTER` in `client/extension/src/constants.ts` excludes `.claude` because agent worktrees mirror the repo tree and would otherwise duplicate every story in a folder view. That is product behaviour explained in terms of what the user sees; depending on the reader having the tool is the problem, not naming it.

Two things this deliberately does not cover: agent instruction files (this file, `CLAUDE.md`, `CODING_STANDARDS.md`), which exist to describe how the work gets done; and the sanitised absolute paths in the tests (`playwright/specs/breadcrumb.spec.ts` and `BreadcrumbTrail.test.tsx` use `/mnt/secure/home/dev/git/github.com/in_development`), which look like a real path without being anyone's.

## Where the other rules live

[`CODING_STANDARDS.md`](CODING_STANDARDS.md) owns naming, imports, logging and `debug`, testing and file layout. The workspace [`../AGENTS.md`](../AGENTS.md) owns comment style, the dash ban and the commit policy; notethink's one override is that a commit message matches the style of this repo's history (`git log --oneline`).

## Dev Server

notethink has no HTTP dev server, so there is no port to probe and no browser page to open. It is **not** exempt from the workspace dev-server start pattern: `/open-dev` launches its `webpack --watch` (`pnpm run watch`) with `systemd-run --user --scope --slice=devservers.slice`, logging to `test-results/dev.log`, and workspace `AGENTS.md` > Dev servers names zahara as its only exception. `/open-dev` previews the bundles in an ordinary VS Code window, not the Extension Development Host: VS Code loads the working copy through a hand-made `~/.vscode/extensions/notethink-dev` symlink, and **Developer: Reload Window** picks up a rebuild. The symlink is per machine and nothing provisions it, so check `ls ~/.vscode/extensions` first. The F5 Extension Development Host (`README.md` > Development) is the manual alternative.
