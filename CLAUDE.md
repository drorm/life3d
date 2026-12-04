# Life3D

An interactive 3D browser demo, maybe later a game, for understanding biological processes across levels of organisation. Start with `README.md`, then `METHODOLOGY.md`: follow that method for any new level or process.

## Layout

- `hello3d/`: minimal Three.js + Vite setup; its README explains the headless WebGL fix.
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
