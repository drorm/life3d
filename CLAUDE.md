# Life3D

An interactive 3D browser demo, maybe later a game, for understanding biological processes across levels of organisation. Start with `README.md`, then `METHODOLOGY.md`: follow that method for any new level or process.

Rules for every project live in `~/.claude/CLAUDE.md` (from the llm-config repo).
This file holds the working style and everything specific to Life3D.

## Working style

- **Be brief**: Use a direct and brief style.
- **DRY everywhere**: a fact lives in one place: a doc, an issue, a
  milestone, a commit, a handoff. Anything else that needs it links to
  it, never restates it. Before writing a detail, ask where it already
  lives.
- **Simple over clever**: Prefer direct solutions. No over-engineering,
  abstractions, or enterprise patterns. No extra error handling, features,
  comments, types, or refactoring beyond the deliverable.
- **Answer questions literally**: "What does X mean?" → explain X, don't fix
  it. In conversation, present options and let the user decide.
- **Decide and report**: Inside an issue the agent decides routine choices
  and moves on: packages, file layout, internal APIs, test strategy, small
  fixes for bugs found along the way. Every such decision goes in the
  handoff.
- **Ask first**: when in doubt, stop and ask. Always ask for: departures
  from `METHODOLOGY.md`; choosing a new level or process; raising the
  draw-call or triangle budget; a simplification that departs from the
  real data rather than one written down in the demo's README; any image
  that is not openly licensed; product or UX choices with no stated
  default; irreversible actions; anything that costs money or needs an
  account. How to stop inside an issue: implement skill, Stopping.
- **Update docs**: when behavior changes, the docs for it change in the
  same commit: the demo's README, its simplifications and budget.
- **Issues**: always work one with `/implement <issue>` (bare `/implement`
  picks the next one from the current release); `/llm-review` reviews an
  approach or a diff (`--engine claude` for a second opinion). Agents
  without these skills (Codex, Gemini) follow the same steps by hand, from
  `~/.claude/skills/implement/SKILL.md`.

## Process

How work is done. The implement skill reads these.

- **Workflow**: discuss a deliverable; draft the issue (acceptance criteria
  as "you can do X"), `/llm-review` it, file it once the user approves;
  `/implement <issue>` runs unattended to a handoff; the user audits it. A
  new level or process is a parent issue whose sub-issues follow
  `METHODOLOGY.md`, Repeating this for the next level or process.
- **Integration branch**: `dev`, checked out in `~/dev-l3d`, where the
  dev server runs. The user works in `~/life3d` (branch `l3d1`) and
  `~/l3d2` (branch `l3d2`); an agent on an issue works on a branch of its
  own in a worktree of its own, made from dev (`git worktree add
  ../life3d-<name> -b <name> dev`). Nobody commits on `main` or `dev`. To
  land a branch: `git merge dev` in its worktree, then `git -C ~/dev-l3d
  merge <branch>`. A push to `main` deploys the public site, so promoting
  dev to main (`git push origin dev:main`) and pushing are the user's; an
  agent never pushes.
- **The check**: in `atp-synthase/` (`pnpm install` first in a new
  worktree): `pnpm build`; serve the build in the background with `pnpm
  exec vite preview --host 127.0.0.1 --port <P> --strictPort`, P a free
  port from 5180 up (5173 is the user's dev server); then `pnpm check 45
  http://127.0.0.1:<P>/` and `pnpm shot <scratchpad>/after.png
  http://127.0.0.1:<P>/`, which fail on page errors; stop the server.
  Look at the shot, and put in the handoff the H⁺ per ATP (about 2.67
  after warm-up) and the draw calls and triangles against the budget.
- **Releases**: milestones titled with a version number (`0.1`, `0.2`);
  the lowest open one is current.
- **Picking first**: none.
- **Looks**: candidates as the implement skill's default. A change to how
  something looks gets before and after shots from the same build, port,
  size and camera (`pnpm shot:clean` with fixed camera arguments, or
  `pnpm shot`), and the comparison page in `atp-compare/` is updated and
  republished when the change affects it.

## Layout

- `llm-3d-worlds-summary.md`: research on how agent-built 3D worlds are made.
- `bio-prior-art.md`, `METHODOLOGY.md`: prior art and the method.
- `atp-synthase/`: the current demo (level: machine in the membrane).
- `atp-compare/`: the comparison page against real images.

## Environment and constraints

- The server has no GPU, and the person views results on a laptop without a dedicated GPU (Firefox) through `ssh -L 5173:localhost:5173`. Keep low-end defaults: pixel ratio capped at 1.5, instancing, merged meshes, and a draw-call and triangle budget (now 14 draws, about 240k triangles).
- Headless Chrome needs `DISPLAY` and `WAYLAND_DISPLAY` unset and `--use-angle=swiftshader --enable-unsafe-swiftshader`; the `tools/*.mjs` scripts already do this. Server fps is meaningless: judge by draw calls, triangles, errors and sim counters.

## Commands (in `atp-synthase/`)

- `pnpm install`, then `pnpm dev` (Vite on 127.0.0.1:5173).
- `pnpm shot out.png`: screenshot with panels; fails on page errors.
- `pnpm shot:clean out.png camX camY camZ targetY [w h]`: 3D view only.
- `pnpm check [seconds]`: run the sim headless; H⁺ per ATP should approach 8/3.
- `pnpm extract`: rebuild `src/data/5ara.json` from the PDB files in `data/` (download commands in the README).

## Rules

- Model the science first, then the look. Check every change with `pnpm check` and a screenshot before asking the person to look.
- Prefer real data (PDB, EM) to invented geometry, and verify it: print sizes and positions, don't trust labels. Name states by measurement, not by file labels.
- Write every simplification down in the demo's README. Only openly licensed images, always credited.
- The comparison page is published as a private claude.ai artifact ("ATP synthase comparison"); republish it after changing `atp-compare/`.
