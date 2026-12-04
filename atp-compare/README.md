# atp-compare

A comparison page: our ATP synthase render beside real references. Published as a private claude.ai artifact, "ATP synthase comparison" (https://claude.ai/artifact/TZudq7m4HfNZdWcyfjcQMJ). Its role in the method is described in `../METHODOLOGY.md`, section 5.

| File | Source | Licence |
|---|---|---|
| `real5ara.png` | Cryo-EM structure of bovine ATP synthase, PDB 5ARA (Zhou et al. 2015, eLife), [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Bos_taurus_mitochondrial_ATP_synthase_state_1a_5ARA.png) | CC0 |
| `goodsell.jpg`, `goodsell_dimer.jpg` | David S. Goodsell and RCSB PDB, [Molecule of the Month 72](https://pdb101.rcsb.org/motm/72) | CC BY 4.0 |
| `tem.jpg` | Louisa Howard, Dartmouth EM facility, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Mitochondria,_mammalian_lung_-_TEM.jpg) | Public domain |
| `ours-close.png`, `ours-wide.png` | Our render from real 5ARA positions | Ours |
| `ours-procedural.png` | Our earlier render with invented shapes | Ours |

To refresh our images, with the dev server running, from `../atp-synthase/`:

```sh
pnpm shot:clean ../atp-compare/ours-close.png 10 9 32 7 900 1100
pnpm shot:clean ../atp-compare/ours-wide.png 12 8 50 6 1400 900
```

Then republish the artifact from these files.
