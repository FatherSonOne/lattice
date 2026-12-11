# Lattice palette

Sampled sRGB from named plates (crop is x0, y0, x1, y1 as fractions). Names and roles are working titles.

| Name | Hex | Plate | Crop | Role | Share |
|---|---|---|---|---|---|
| Basalt Night | `#0c161d` | 0123 | [0.3, 0.6, 0.9, 0.95] | ground | 60% |
| Fern Shadow | `#394d49` | 0255 | [0, 0, 1, 1] | rules | 15% |
| Lattice Violet | `#845f9d` | 0164 | [0.3, 0.2, 0.7, 0.8] | accent | 10% |
| Vein Coral | `#e196a5` | 0123 | [0.3, 0.6, 0.9, 0.95] | hot accent | 5% |
| Crystal Bone | `#efdcc8` | 0267 | [0.1, 0.6, 0.9, 0.85] | text | 10% |

## Contrast pairs (WCAG 2.x)

| Text on ground | Ratio | Use |
|---|---|---|
| Crystal Bone on Basalt Night | 13.71:1 | captions, body |
| Vein Coral on Basalt Night | 7.93:1 | eyebrows, small labels |
| Lattice Violet on Basalt Night | 3.58:1 | UI marks and large text only |
| Lattice Violet on Fern Shadow | 1.76:1 | never pair |

Captions sit over a basalt scrim. `editorial/verify.cjs` measures Bone against the 90th-percentile background luminance behind every caption: worst scene 6.1:1 on desktop, 12.5:1 on phone.
