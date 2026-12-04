# Methodology: how the ATP synthase demo was built

*Written 2026-12-04. Covers the work from the first research question to the ATP synthase demo that uses real atom positions.*

The aim is a demo, and maybe later a game, that helps people understand biological processes across levels of organisation. Development is agent-led: Claude Code writes the code in a terminal on a server, and a person reviews the results on a laptop.

## Files

| File | What it holds |
|---|---|
| `llm-3d-worlds-summary.md` | Research: how other agent-built 3D worlds are made, and why they skip game engines |
| `hello3d/` | Minimal Three.js + Vite setup; README explains the headless WebGL fix |
| `bio-prior-art.md` | Levels of biological organisation, choice of process, prior art and the gap |
| `atp-synthase/` | The demo. README covers what it shows, its simplifications and its budget |
| `atp-compare/` | The comparison page (real images beside our render), published as a claude.ai artifact |

## 1. Research before building

- **Study how others did it.** Five agent-built 3D demos shared one recipe: Three.js, geometry built in code, generated textures, no engine, static hosting and a screenshot loop. We adopted that stack (`llm-3d-worlds-summary.md`).
- **Choose where to work.** Claude Code in the terminal, with Claude artifacts for sharing results.
- **Name the constraints early.** No GPU on the server, and the target is laptops without a dedicated GPU. That fixed the low-end defaults from the start: pixel ratio capped at 1.5, instancing, and budgets on draw calls and triangles.

## 2. Make the environment observable

- **Hello world first** (`hello3d/`). The dev server runs on the server and is viewed on the laptop through `ssh -L 5173:localhost:5173`. The person confirmed it worked before anything else was built.
- **Let the agent see its own output.** Headless Chrome failed to create WebGL in the Incus container because of a stale `DISPLAY`. With that unset and SwiftShader enabled, the agent can screenshot every change. The fix is in `hello3d/README.md`.
- **Split the measurements.** The server measures what doesn't depend on hardware: draw calls, triangles, errors and simulation counters. The laptop measures frame rate and feel. Server fps means nothing.

## 3. Choose the subject deliberately

1. List the levels of organisation with sizes and time scales (`bio-prior-art.md`).
2. Prefer **one process that crosses several levels** to a zoom through all of them: it gives the demo a story and a cause and effect.
3. Pick the **easiest** candidate for the proof of concept. ATP synthase beat protein synthesis because it is one machine with one motion, real structures exist, and it is naturally interactive.
4. **Search for prior art before building.** We found videos (passive), molecule viewers (still structures), and cell explorers and VR games (shallow). Nothing let you change conditions and see the effect at the molecular level. That gap defines the demo.
5. **Start with a single level**: the machine in the membrane. Zooming to other levels comes later.

## 4. Build loop

Each change goes through the same loop:

1. The agent edits the code. The Vite dev server reloads, and the laptop shows the change at once.
2. `pnpm shot` captures the page with its panels; the agent looks at the image and fixes layout or rendering problems.
3. `pnpm check` runs the simulation headless and prints its counters (rotor steps, ATP made, H⁺ per ATP, errors). This checks the logic against a known answer: about 8/3 protons per ATP for the mammalian 8-subunit ring.
4. The person looks on the laptop and judges frame rate and how it looks.

Model the science first, then the look. The first version used plain spheres and cylinders but already had the correct mechanism: random proton capture, 8 steps per turn, and the open/loose/tight cycle of the β sites. Every later version changed only the appearance and the geometry.

## 5. Raise realism against real references

| Version | Geometry | What the review found |
|---|---|---|
| 1 | Primitives: cylinders, boxes, spheres | Mechanism right, but "looks like a man-made machine" (the person, after watching the reference videos) |
| 2 | Procedural pseudo-atoms: piles of spheres, baked ambient occlusion, individual lipids, thermal jiggle | Organic surface, but the proportions were invented |
| 3 | Real Cα positions from PDB 5ARA, one sphere per amino acid | Proportions match the real enzyme; what remains is listed in the comparison page |
| 4 | β hinge motion: each β blends between its real poses in 5ARA, 5ARH and 5FIK | The β change is now the real one rather than a slide in and out |

What moved each step forward:

- **Put the work beside real references.** `pnpm shot:clean` takes label-free renders from a chosen camera. The comparison page put them next to openly licensed images: the cryo-EM structure of the same enzyme (CC0), Goodsell's illustrations (CC BY 4.0) and an electron micrograph (public domain). Side by side, the proportion errors were obvious: the head too small and the stalk too long.
- **Prefer real data to invented geometry.** Loading the published structure fixed every proportion at once, at the same rendering cost. This is the Small SF pattern from the research: real 3D data drawn in a chosen style.
- **Verify the data, don't trust its labels.** The extractor (`pnpm extract`) prints every part's size and position. That exposed a chain labelled "subunit beta" that is really subunit a. The same habit caught a mistake in our own notes: 5ARE, listed as a second rotary state, is a sub-state of 5ARA with γ in the same place. The third state is 5FIK.
- **Derive labels from geometry and order, not names.** The β states were named by measurement (which β is most open) and by the direction γ turns between structures, and the extractor stops if the result is inconsistent (three different states at the start, the same shape across chains).
- **Keep the style honest.** At this scale nothing has a true colour, so the palette is a choice. The only real photograph is greyscale.

## 6. Rules followed throughout

- **Every simplification is written down.** `atp-synthase/README.md` lists them all, from the 100× slow-down to the missing membrane subunits.
- **Only openly licensed images, always credited.** No frames from YouTube videos.
- **Budget, then measure.** Each step reports draw calls and triangles (now 14 and about 240k). Buried triangles are culled and repeated things are instanced.
- **Share for review as an artifact.** The comparison page is a private claude.ai artifact; the live demo is reviewed through the tunnel.
- **Write findings down as you go.** Research notes, prior art, READMEs and this file. The agent's memory keeps the decisions for later sessions.

## Tools

| Command (in `atp-synthase/`) | Purpose |
|---|---|
| `pnpm dev` | Vite dev server on 127.0.0.1:5173 |
| `pnpm shot out.png [url] [waitMs]` | Headless screenshot of the page, panels included; fails on page errors |
| `pnpm shot:clean out.png camX camY camZ targetY [w h]` | 3D view only, from a set camera, for comparisons |
| `pnpm check [seconds]` | Run the simulation headless; print counters and errors |
| `pnpm extract` | Rebuild `src/data/5ara.json` from `data/5ara.cif`, `5arh.cif` and `5fik.cif` |

## Repeating this for the next level or process

1. Pick the process and level, and find the real structure or image data for it (PDB for molecules, cellPACK for crowded cells, electron microscopy for organelles).
2. Model the mechanism with placeholder shapes, and check it with `pnpm check` against a known number.
3. Swap in real data, drawn in the shared style: spheres, baked ambient occlusion, jiggle.
4. Build a comparison page against openly licensed references, and list what still differs.
5. Record the simplifications and the budget in the README.
