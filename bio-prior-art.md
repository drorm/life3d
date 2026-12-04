# Biology across scales: prior art for an interactive demo

*Research notes, 2026-12-03*

Goal: a demo, and possibly later a game, that helps people understand biological processes across the levels of organisation.

## Levels of organisation

| Level | Typical size | Examples | What happens there |
|---|---|---|---|
| Atoms | ~0.1 nm | C, H, O, N, P, S | Charge, bonding |
| Small molecules | 0.3–1 nm | Water, glucose, amino acids, nucleotides, ATP | Reactions, diffusion |
| Macromolecules | 2–10 nm | Proteins, DNA, RNA; lipids assembling into membranes | Folding, binding, catalysis |
| Molecular machines | 10–50 nm | Ribosome, ATP synthase, nucleosome, virus capsid | Moving parts, energy conversion |
| Organelles | 0.1–10 µm | Mitochondria, ER, Golgi, nucleus | Compartments, transport |
| Cells | 1–100 µm | Bacterium (~1 µm), human cell (10–30 µm) | Metabolism, division, signalling |
| Tissues | mm | Muscle, epithelium, neurons | Cells cooperating |
| Organs and systems | cm–m | Heart, lung, circulatory system | Function |
| Organism | m | | Behaviour |
| Population, ecosystem, biosphere | km and up | | Evolution, ecology |

Proteins have their own levels: the amino-acid sequence (primary), helices and sheets (secondary), the folded shape (tertiary), and complexes of several chains (quaternary).

Points that shape a demo:
- **Time scale changes along with size.** A bond vibrates in femtoseconds, a protein folds in microseconds to seconds, and a cell divides in 20 minutes to a day. Zooming between levels means changing the time scale too.
- **Each level behaves differently.** Molecules are a crowded, jittering mess of random motion; cells look orderly; organs look like machines. Textbook pictures usually hide the molecular chaos.
- **Real 3D data exists for the middle levels:** the Protein Data Bank (atomic structures), cellPACK (packing a whole crowded cell), and David Goodsell's illustrations.
- **The middle levels suit hardware without a dedicated GPU.** Spheres instance well, and Goodsell's flat, outlined style is cheap to draw. The number of objects is the main cost, so level-of-detail tricks are needed.

## Choice for the proof of concept: ATP synthase

Two candidate processes cross several levels: protein synthesis (DNA → mRNA → ribosome → folded protein) and ATP production (proton gradient → ATP synthase → ATP). **ATP synthase** is the easier one:
- One machine with one motion. Protons flow through it, the rotor turns, and every third of a turn one ATP is made. Protein synthesis needs several machines plus folding, which is hard to show honestly.
- Atomic structures of each part are in the PDB.
- It spans mitochondrion → inner membrane → machine → molecules.
- It is already playable: control the proton gradient and see ATP output respond.

The first build covers a single level: the machine in the membrane (`atp-synthase/`). How it was built, from primitives to real PDB data, is in `METHODOLOGY.md`.

## Has anyone done this?

Plenty of work surrounds the idea, but nothing found is an interactive, cross-scale view of a *process* in the browser.

**Videos (polished, but passive)**
- [Drew Berry / WEHI.TV, "Synthesis of ATP"](https://www.wehi.edu.au/wehi-tv/synthesis-atp), with HHMI BioInteractive. The reference animation for this exact process; companion [Electron Transport Chain](https://wehi.edu.au/electron-transport-chain) video. Creative Commons licensed.
- [MRC Cambridge (Walker group) ATP synthase animations](https://www.mrc-mbu.cam.ac.uk/research-groups/walker-group/molecular-animations-atp-synthase), from the Nobel-winning group. Also [UCSC rotor animations](https://users.soe.ucsc.edu/~hongwang/Project/ATP_synthase/) and a [PDB-101 video](https://pdb101.rcsb.org/learn/videos/atp-synthase).

**Molecule viewers (interactive, but structure only)**
- [PDB-101 Molecule of the Month: ATP Synthase](https://pdb101.rcsb.org/motm/72) (Goodsell). Composite of PDB 1c17 (F0), 1e79 (F1 and axle) and others; notes that bent dimers shape the folds of the inner membrane (yeast dimer 6b8h).
- [Proteopedia](https://proteopedia.org/wiki/index.php/Alice_Clark/ATPsynthase), [Cal Lutheran JSmol page](https://earth.callutheran.edu/Academic_Programs/Departments/BioDev/omm/jsmolnew/atp_synthase/atp_synthase.html) (a morph showing the rotation), [Jakubowski's page](https://employees.csbsju.edu/hjakubowski/Jmol14/F0F1ATPase/F0F1ATPase.htm).
- Toolkits: [Mol*](https://molstar.org), [3Dmol.js](https://pubmed.ncbi.nlm.nih.gov/25505090/), NGL.

**Scale zooms**
- [Utah Learn.Genetics "Cell Size and Scale"](https://www.nigms.nih.gov/node/145536): 2D zoom from a coffee bean to a carbon atom. Size only, no process.
- [BRAIN STORM](https://dev.to/pier_andreacavaletto_761/brain-storm-49j9): React Three Fiber camera path from the whole cortex to a hydrogen orbital. Closest in spirit; MIT licensed.
- [ScaleTrotter](https://www.cg.tuwien.ac.at/research/publications/2020/Halladjian_2020/Halladjian_2020-paper.pdf): research prototype, nucleus down to DNA atoms.
- [From bloodstream to molecule (T-DM1)](https://discourse.threejs.org/t/from-bloodstream-to-molecule-an-interactive-t-dm1-explanation-in-three-js/94316): Three.js explainer of a drug's action across scales. Closest to "a process across levels" (only the forum title was checked).

**3D cell explorers (organelle level, labelled tours)**
- [CellVerse Ultra](https://discourse.threejs.org/t/17-billion-triangles-in-a-browser-how-i-built-cellverse-ultra-a-living-interactive-3d-cell-in-one-week/92778): Three.js, procedural, built in a week; qualitative, not molecular dynamics.
- [Dilum Sanjaya's Cell Architecture Studio](https://explainx.ai/blog/dilum-sanjaya-ai-3d-cell-explorer-gpt-images-gemini-2026): viral AI-built demo (May 2026); Gemini for code, GPT Images for UI, Tripo for 3D models. Secondary source only.
- [Gurdon Cell Explorer](https://www.gurdon.cam.ac.uk/programmes/the-cell-explorer/), [Allen Cell Explorer](https://alleninstitute.org/?p=3743) (real imaging data), [CraftCells in Minecraft](https://las.illinois.edu/news/2025-02-04/chemist-develops-cell-representations-can-be-explored-minecraft-players).

**Games**
- [Cell VR](https://devpost.com/software/cell-vr): 36-hour hackathon; drag glucose into mitochondria to make ATP. Close idea, shallow.
- [The VR Cell](https://www.meta.com/experiences/the-vr-cell/24816110157981581/), [InCell VR](https://www.commonsensemedia.org/app-reviews/incell-vr-cardboard) (reviewer: kids won't learn much), Allen Institute [miTOSSis](https://alleninstitute.org/news/new-vr-game-lets-you-learn-about-cells-by-tossing-them), [Mitosis](https://contra.com/p/bBOQvvrE-mitosis-browser-game-as-digital-sculpture) (built with Claude and Gemini).
- From memory, not re-checked: Foldit and Eterna (protein and RNA puzzle games).

## The gap

- Videos show the process but aren't interactive.
- Molecule viewers are interactive but show a still structure.
- Cell explorers and VR games stop at organelles or keep the biology shallow.

None lets you zoom from the mitochondrion down to the machine and change conditions to see cause and effect (lower the proton gradient, the rotor slows, less ATP comes out). That is the proof of concept.
