# LLM-built 3D worlds and games: stacks and approaches

*Research notes, 2026-12-03*

## The original five examples

| Project | Renderer | Build | Geometry | Art / textures | Notes |
|---|---|---|---|---|---|
| [Zork: Underground Empire](https://github.com/emollick/zork-underground-empire) (Mollick) | Three.js 0.180 | TypeScript + Vite | Built in code | Poly Haven CC0 textures, AI-generated foliage and cover art | Synthesized audio, custom physics, Node tests, Netlify |
| [Battle Drones](https://github.com/simonw/battledrones) (Willison) | Three.js 0.185 (started 2D, ported later) | TypeScript + Vite + Vitest, PWA | Built in code (`models.ts`, `terrain.ts`) | gpt-image terrain painted over a heightfield; key art and icons | Lockstep sim, WebSocket relay, Playwright screenshots, GitHub Pages |
| [Raccoon Heist](https://simonwillison.net/2026/Aug/5/raccoon-heist/) (Willison) | Three.js 0.170, bundled locally | Plain ES modules, no build step | Built in code (spheres, cylinders, tori) | gpt-image-2 textures and title art, generated at build time | WebAudio audio, custom collision. One prompt to Fable 5 in Claude Code for web |
| [Baron](https://baron.by.dai.studio/) (DAI Studio) | Three.js (found in the minified bundle) | Vite, PWA | No glTF models; world comes from a seed, so likely code-built | Not verified | Generated from a `.dai` spec (BPMN XML) given to an agent |
| [Small SF](https://smallsf.com/) | **OpenSeadragon** (2D deep-zoom viewer) | — | Google Photorealistic 3D Tiles, rendered offline | Each tile redrawn by an image model (Higgsfield, GPT Image 2, a custom-trained style model) | One 79k × 78k px illustration. Live layers: OSM streets, DataSF buildings, Muni/BART/AIS/ADS-B, weather |

**Conclusion:** two approaches.
- **Code-built worlds (4 of 5):** an agent writes Three.js code that builds the geometry in code. An image model supplies flat textures and promo art. No engine, no physics library, no audio files. Static hosting, with Playwright screenshots used to check the work.
- **Small SF:** real 3D data is rendered once, an image model turns the renders into art, and the browser pans a static picture. OpenStreetMap is a minor input; the main source is Google's 3D Tiles.

## More examples

From real-world data:
- [San Francisco – The Game](https://sf.thijs.gg/): SF built from Apple Maps data, multiplayer (Codex, Three.js)
- [Halcyon](https://halcyon.billpwchan.art): real lidar, scanned plants, FFT ocean. The same author made Neon Zenith, Sakura Fantasy and Utsuroi
- [OpenAero DFW](https://mutaafaziz.com/openaero/): flight sim over satellite imagery with live METAR weather
- [Grand Theft Tractor](https://redneck.hertzmc.com/): AI-generated 3D meshes (Hunyuan3D)

Other notable ones:
- [Three.js Quake](https://mrdoob.github.io/three-quake/): mrdoob, with Claude
- [Concordia](https://concordia.davidveksler.com/explore/): a rotating space city
- [Moonlight & Mayhem](https://simonwillison.net/2026/Aug/7/moonlight-mayhem/): Codex given the Raccoon Heist prompt
- Willison's [Emberwick](https://simonw.github.io/emberwick/v11/emberwick.html), Tree Appreciator, [Pumpkin Farmer](https://simonw.github.io/pumpkin-farmer/)
- [fly.pieter.com](https://fly.pieter.com/); Vibe Jam 2026 entries ([Capybaras](https://capybara-vibejam26.leocoout.dev/), [Tiny Skies](https://tinyskies.vercel.app/), [Null Range](https://nullrange.com/))
- [Formula Minus One](https://fm1.moises.cloud/): Three.js using the WebGPU renderer

Exceptions: Rapier ([Rose & Blade](https://danielv8.itch.io/rose-and-blade), Turbo Rumble) and cannon-es (Kart Rush) for physics. Godot, LÖVE and Unity appear only in a few smaller non-3D games.

Directory: [awesome-ai-built-games](https://github.com/lappemic/awesome-ai-built-games). The 3D entries are mostly Three.js; the rest are Canvas, PixiJS or Phaser.

## Why agents skip game engines

Agents do use a library: Three.js handles rendering. What they skip is the engine (editor, asset pipeline, scene files, physics, entity framework).

1. **An engine's value sits in a GUI.** Unity and Unreal depend on editor work and binary or editor-managed files. Agents work through text files and a shell. Godot, whose scene files are text, is the engine that does appear.
2. **The browser lets the agent check its work.** It can write code, run headless Chromium with Playwright, screenshot and fix. Engine builds are heavy to drive headless.
3. **Training data.** There are over ten years of Three.js examples and the API has been fairly stable. Engine knowledge is split across versions and lives in videos and screenshots.
4. **Agents can't make meshes.** Engines are built around imported assets. Agents build geometry in code and call image models for flat textures, so most engine features go unused. When 3D generators like Hunyuan3D or Tripo supply meshes, asset pipelines come back.
5. **Code is nearly free for the agent, and custom code has no hidden behavior.** A custom collision system costs seconds and the agent can debug every line. Small games need custom systems anyway, such as Battle Drones' deterministic lockstep simulation.
6. **Distribution.** A static link works on phones with no install, which suits viral demos and Vibe Jam's rules. Sandboxes favor few dependencies (Raccoon Heist bundled its own Three.js).
7. **Defaults reinforce themselves.** Users ask for Three.js, the showcased examples use it, and later prompts copy them.

**Where this breaks down:** complex physics, character animation, large content-heavy worlds, and performance on weak GPUs. Agent-first engines built on Three.js are starting to appear ([ThreeDog.js](https://discourse.threejs.org/t/threedog-js-an-open-source-three-js-game-engine-built-for-ai-coding-agents/96718)). That suggests the gap is in how engines are designed, not that agents refuse to use them.

## Sources
- https://github.com/lappemic/awesome-ai-built-games
- https://simonwillison.net/2026/oct/28/vibe-game-development
- https://simonwillison.net/2026/Aug/7/moonlight-mayhem/
- https://dev.to/buluo/i-tested-the-viral-ai-3d-web-games-on-x-here-is-the-stack-gpu-reality-and-what-prompts-still-4j4i
- https://smallsf.com/about
- https://discourse.threejs.org/t/threedog-js-an-open-source-three-js-game-engine-built-for-ai-coding-agents/96718

## Where to develop: terminal vs. web (decision)

- **claude.ai chat with artifacts:** instant live preview, no setup. Good for throwaway prototypes of a mechanic. Limited to a single page with no repo, tests or asset pipeline.
- **Claude Code on the web:** runs unattended in a cloud sandbox and can be started from a phone. Supports parallel experiments, broad permissions without risk to your machine, and shareable transcripts. Needs GitHub. Its browser renders on the CPU (SwiftShader), so frame rates there are meaningless.
- **Claude Code in the terminal (chosen):** local tools and keys, a Vite dev server with live reload viewed through an SSH tunnel, and builds shared as artifacts. On this GPU-less server, rendering is CPU-only too, so the laptop (integrated GPU) is the real performance check. That's also the target: the game should run without a dedicated GPU. Setup and the headless WebGL fix are in `atp-synthase/README.md`.

## Next: biology demo

The research above led to **Life3D**, a biology demo whose first level is ATP synthase built from real atom positions (`atp-synthase/`). Prior art is in `bio-prior-art.md`, and the method used, including the screenshot and comparison loop, is in `METHODOLOGY.md`.
