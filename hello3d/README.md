# hello3d

Minimal Three.js + Vite demo, used to test the development setup for agent-built browser 3D games on a GPU-less server.

## Running it

```sh
pnpm install
pnpm dev          # Vite on 127.0.0.1:5173 (localhost only)
```

To view it from a laptop, tunnel the port over SSH and open http://localhost:5173/. Live reload works through the tunnel.

```sh
ssh -L 5173:localhost:5173 <server>
```

## What the demo shows

A torus knot, 400 instanced cubes, one shadow-casting light, and fog. The HUD reports fps, draw calls, triangles, pixel ratio, and the GPU string.

The defaults are chosen for low-end hardware:
- Pixel ratio capped at 1.5
- A single shadow map
- `InstancedMesh` for repeated objects

Measured on the user's laptop (integrated GPU, Firefox): **60 fps, 5 draw calls, 22,448 triangles.** Firefox reports a masked GPU name ("Radeon R9 200 series or similar"), not the real hardware.

## Screenshots on the server

```sh
pnpm shot out.png [url] [waitMs]
```

This runs `tools/shot.mjs`: it launches the system Chrome with Playwright, loads the page, prints the HUD text, saves a screenshot, and exits non-zero if the page logged errors.

### Why it needs special handling

The server is an **Incus container**. It has no `/dev/dri` and no X server, but the shell has a stale `DISPLAY=:0`.

- **Symptom:** every headless browser failed to create a WebGL context, so the page showed an empty canvas.
  - Chrome logged `xcb_connect() failed` and `Exiting GPU process due to errors during initialization`, and the page logged `THREE.WebGLRenderer: Error creating WebGL context`.
  - Playwright's Chromium headless shell failed the same way.
  - Playwright's Firefox failed too, first with `AllowWebgl2:false`, then with `Exhausted GL driver options` even with `webgl.force-enabled`.
- **Cause:** because `DISPLAY` is set, Chrome's GPU process (through its ANGLE layer) tries to reach an X server, which fails. The GPU process exits and WebGL becomes unavailable. `--ozone-platform=headless` alone did not fix it.
- **Fix:** launch Chrome with `DISPLAY` and `WAYLAND_DISPLAY` removed from its environment, plus `--use-angle=swiftshader --enable-unsafe-swiftshader`. WebGL then runs on SwiftShader, a CPU implementation of Vulkan. The HUD shows `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)...))`.

The same fix as a one-off CLI command:

```sh
env -u DISPLAY google-chrome --headless=new --no-sandbox --ozone-platform=headless \
  --use-angle=swiftshader --enable-unsafe-swiftshader \
  --virtual-time-budget=8000 --window-size=1000,650 --screenshot=out.png http://127.0.0.1:5173/
```

### Reading server results

- Server frame rates (about 12 fps on SwiftShader) say nothing about real performance.
- Use counts that don't depend on hardware as the budget: draw calls and triangles from `renderer.info`.
- Check feel and frame rate on the laptop.
- `window.__hello.renderer` is exposed so automated checks can read `renderer.info` directly.
