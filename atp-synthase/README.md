# atp-synthase

Proof of concept, single level: ATP synthase in the inner mitochondrial membrane. Background and prior art are in `../bio-prior-art.md`; how it was built, and the build loop to reuse, is in `../METHODOLOGY.md`.

```sh
pnpm install
pnpm dev                                             # 127.0.0.1:5173, view through the ssh tunnel
pnpm shot out.png [url] [waitMs]                     # headless screenshot (see ../hello3d/README.md)
pnpm shot:clean out.png camX camY camZ targetY [w h] # 3D view only, for comparisons
pnpm check [seconds]                                 # run the simulation headless, print counters and errors
pnpm extract                                         # rebuild src/data/5ara.json from data/5ara.cif, 5arh.cif, 5fik.cif
```

The structure is PDB [5ARA](https://www.rcsb.org/structure/5ARA), bovine mitochondrial ATP synthase by cryo-EM (Zhou et al. 2015, eLife). The β hinge motion also uses [5ARH](https://www.rcsb.org/structure/5ARH) and [5FIK](https://www.rcsb.org/structure/5FIK) from the same paper: states 1a, 2a and 3a, with γ turned a third of a turn further in each. Get them with `for id in 5ARA 5ARH 5FIK; do curl -sSf https://files.rcsb.org/download/$id.cif.gz | gunzip > data/${id,,}.cif; done`. (5ARE, state 1b, is a sub-state of 5ARA with γ in the same place, so it adds no hinge motion.) The extractor keeps one point per amino acid (the Cα atom, 4,638 in all), converts to nm, aligns the rotor axis with +y (head up, membrane centre at y = 0, subunit a on +x) and prints each part's extent.

For the hinge, the extractor superposes 5ARH and 5FIK onto 5ARA on the crown (residues 1–84 of α and β, which stay put; 1.2–1.3 Å RMS) and measures how far γ has turned in each (+112° and −96°, so one state per third of a turn). In each state the open β is the one whose C-terminal domain (residues 364–474) swings furthest from the axis; the next shape in the synthesis direction is called loose, and the one after that tight. Each chain then has one pose per state, and the same state matches across chains to within 1.2 Å. Naming the states by order avoids relying on the crystallographers' βDP/βTP labels, whose mapping to loose/tight is debated. Entity 11 is labelled "subunit beta" in the file, but its size and position (in the membrane beside the c-ring) show it is subunit a.

## What it shows

- A textbook cutaway: the front half of the membrane is removed so the c-ring rotor is visible.
- Proteins use the real atom positions: one sphere per amino acid, large enough to fuse into a surface, in the style of Goodsell's illustrations. Crevices are shaded darker (ambient occlusion baked into vertex colours) and triangles buried inside neighbours are dropped. The rotor is the c-ring plus γ, δ and ε; the stator is subunit a, the peripheral stalk (b, d, F6) and OSCP. The membrane is individual lipids (head plus two tails), left out wherever protein crosses it. Lipids and the head subunits jiggle continuously, standing in for thermal motion. The simulation's geometry (ring radius, subunit a position, head size, β binding sites) is read off the structure.
- Protons (red) jitter at random in the intermembrane space below. One is captured through the a subunit's entry half-channel, binds a c subunit, and the ring steps by 1/8 turn. It rides a full turn and leaves through the exit half-channel into the matrix above.
- The γ stalk turns with the ring inside the fixed α₃β₃ head. Every 1/3 turn each β site moves on a state (binding-change mechanism): **open** releases ATP, **loose** binds ADP + phosphate from the matrix, **tight** joins them into ATP.
- The slider sets the proton gradient. Proton capture is a random (Poisson) process whose rate scales with the gradient, so the rotor steps irregularly and stops at 0%.
- Stats: ATP made, ATP/s, protons through, H⁺ per ATP (tends to 8/3 ≈ 2.67 for the mammalian c₈ ring), rotor turns.

## Simplifications (deliberate)

- One sphere per amino acid (Cα only), not every atom. Subunits e, f, g, A6L and 8 are not in 5ARA, so the membrane part is smaller than in life.
- Only the β hinge moves between states. The α subunits, γ's bend and the slight swivel of the head on the peripheral stalk also differ between 5ARA, 5ARH and 5FIK, but the demo keeps them from 5ARA.
- The β hinge is a straight blend (morph) between the three real poses, taking about half a second. The real path between them is not in the structures. Shading (ambient occlusion) is baked for the 5ARA pose and does not change as a β moves.
- Nucleotide binding sites are placed roughly, just outside each β.
- Speed is about 100× slower than the real enzyme (≈1 turn/s at full gradient).
- Rate is linear in the gradient; the real enzyme needs a threshold proton-motive force and also responds to membrane voltage.
- The electron transport chain that builds the gradient is not shown; the slider stands in for it.
- Released ATP is "spent" after 5 s and returns as ADP + phosphate.
- Synthesis direction only; no reverse (ATP hydrolysis) mode.

## Budget

About 14 draw calls and 240k triangles. Each protein part is one merged mesh, and triangles buried inside neighbouring spheres are dropped (about half). Lipids, protons, nucleotides and phosphates are instanced; lipid jiggle runs in the vertex shader. Each β mesh has three morph targets (one per pose), blended on the GPU; a moving β only drops triangles buried in its own chain in all three poses, so no holes open as it hinges.
