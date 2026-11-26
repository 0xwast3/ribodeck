# ribodeck prompt

The brief that builds ribodeck from a blank sheet. Paste everything under the line into Claude Code (or any coding agent that can run a browser), in an empty folder. Change the parts in [brackets] if you want your own version.

If you have the anatomy 3D skill installed, tell the agent to use it for every metal part.

---

Build **ribodeck**: one HTML file, 1028 × 1440, that opens offline and shows a spherical glass bioreactor with one living cell inside, running live in three.js on a 25 second loop. Nothing may be a video or a downloaded model. Every part is written as code.

## 1. The sheet

- White paper `#FFFFFF`, Primer greys only: muted background `#F6F8FA`, disabled background `#EFF2F5`, borders `#D0D7DE`, text `#1F2328`, muted text `#656D76`, subtle text `#8C959F`. One accent: `#E5484D`.
- Fonts: Inter (variable) and JetBrains Mono, embedded as base64. No request may leave the file.
- The sheet scales to fit the window but is always laid out at 1028 × 1440.

Positions, from the top:

| y | Block |
|---|---|
| 53 | Top left: [two marks], 38 px each, 13 px apart. Top right, at 56: two mono lines in caps, `[Google Gemini · AI Studio]` and `[Live 3D · one cell]`. |
| 86 | The repo line, centred: a 54 px mark (light grey circle, red square pixel mark centred in it), the name **ribodeck** in Inter 600 at 50 px, a **Public** pill. The mark and the pill sit on the middle of the word, measured on the glyphs, not on the box. |
| 158 | The question **How does a cell build a protein?** in Inter 600 at 23 px, then a three line paragraph at 14.6 / 22.4 px in muted grey. |
| 278 | Five badges, centred, 7 px apart. |
| 312 | The 3D panel, full width, 700 px tall, no frame. Its edges fade into the paper. |
| 1022 | Three text plates. |
| 1112 | Four drawings. |
| 1390 | The footer. |

## 2. Badges

Flat and square, like shields.io flat square, but drawn in HTML: 24 px tall, no icons, no radius, white Inter 11.6 px. The name half is `#4A4B4C`, the value half carries the colour.

| Name | Value | Colour |
|---|---|---|
| three.js | r170 | `#FAB903` |
| WebGL 2 | GLSL 3.0 | `#10C521` |
| PBR | MeshPhysical | `#00C1FE` |
| post | SSAO + bloom | `#8E0FFD` |
| skill | anatomy 3D | `#018BF1` |

## 3. The instrument

A lab bioreactor seen from the front left and a little above, on a long steel base:

- A plinth with a vent grille, two knobs and a status light.
- A cradle with four struts up to a turned support band with a rubber liner and bolts.
- The vessel: one sphere of glass, 0.6 m across, no seam and no clamp ring across the middle.
- A copper heating coil under the sphere, four turns.
- The head: a lid with short probes, a sampling valve, a pressure gauge with a green and a red zone, and a tape deck on a panel with two reels.
- A chiller on the left with a small LCD that shows the temperature (37.0 °C).
- A feed pump on the right with a turning rotor and an LCD, four bottles in a rack, feed and vent arms into the glass, hoses, an outlet valve, a vial on a stand.

Look: painted steel, brushed metal, chrome, rubber, PBR materials (MeshPhysical with clearcoat for paint), a studio environment, soft contact shadow under the base, ambient occlusion. Accents on the instrument follow the cell: red and violet liquids, red LCD digits, red and violet tape on the reels.

The glass: a black base colour with alpha from the fresnel term and clamped glints, so it never turns white and never hides the cell.

## 4. The cell

A eukaryotic cell, round, 0.82 of the glass radius, cut open on the side that faces the camera so you look straight in. Inside: a nucleus with a double envelope and pores, a nucleolus, a polysome of six ribosomes on one mRNA, rough ER sheets studded with ribosomes, a Golgi stack, mitochondria with cristae, vesicles, a cytoskeleton net and drifting particles.

It has its own story clock, 33 units per loop, eased so every event lands in its station: pores open, mRNA leaves, ribosomes dock and read, a full ribosome swells and lets the chain go, the ER fills, a vesicle buds, fuses with the Golgi, a carrier docks under the membrane and opens.

Render it in its own pass. Grade it on its own: saturation 1.4, a soft contrast curve, bloom in five levels, a faint neon halo. The colours are red and violet: the warm side in red (hue 0.99), the cool side in violet (hue 0.75), hot cores lift a little toward white like a red neon tube. Draw the glass a second time over the cell, stencilled to it, so the glints stay on top.

## 5. The loop, 25 seconds

| Time | What happens |
|---|---|
| 0 to 0.5 s | Rest, the whole instrument in view. |
| 0.5 s | Burst: every part flies off its seat, the cell's parts too. |
| 0.85 to 2.05 s | The parts come home one by one as grey clay. |
| 1.8 to 2.5 s | A paint sweep runs down and gives the colour back. A thin red seam rides on its front. |
| 2.5 to 17.5 s | Six stations, 2.5 s each, camera in close: nucleus, polysome, ribosome 03, rough ER, Golgi stack, mitochondrion. |
| 17.5 to 22.5 s | A wide run round the glass. |
| 22.5 to 25 s | Back to the rest view. |

- One clock, `t` from 0 to 25. Every period in the page divides 25, so frame 24.999 meets frame 0.
- The camera follows a monotone spline through its poses, with no overshoot.
- A scan line crosses the 3D panel every 5 s and runs the cell through its gradient as it passes.
- Expose `window.__seek(t)` that renders exactly the frame at `t`, and read `?t=` and `?lock` from the address, for capture.

## 6. Callouts

Eight numbered dots on the model: Nucleus, Polysome, Ribosome 03, Rough ER, Golgi stack, Mitochondrion, Membrane, Feed pump. Black dots with a white ring; the one the camera is on turns red and shows a mono label chip. They go out with the burst and come back one by one before the first station.

## 7. Three text plates

Under the 3D panel, three columns, no boxes: a mono number with a dot, a title, a live value on the right, two lines of text, a thin ruled progress bar.

| | Title | Value | Text |
|---|---|---|---|
| 01 | Read | 0 to 214 aa | The nucleus sends mRNA out, six ribosomes read it at once. |
| 02 | Fold | 0 to 85% | The rough ER takes each new chain in and folds it. |
| 03 | Ship | 0/7 to 7/7, then `out` | The Golgi packs the cargo, the membrane opens and lets it go. |

The plate of the station in view is lit (red number, blinking dot), the other two dim. All three count back to zero before the loop closes.

## 8. Four drawings

Textbook plates in SVG, 200 × 150 each, numbered leaders, captions under them. No header bars, square corners.

1. **A eukaryotic cell.** 1 nucleus, 2 nucleolus, 3 rough ER, 4 Golgi stack, 5 mitochondrion, 6 polysome, 7 vesicle.
2. **Paramecium splits across its middle.** Five stages. Ma macronucleus, Mi micronucleus, Cv vacuole, Og oral groove.
3. **Five ribosomes, one mRNA.** 1 mRNA, 2 small subunit, 3 large subunit, 4 chain, longer the further it has read.
4. **From ER to membrane.** 1 rough ER, 2 vesicle, 3 cis face, 4 trans face, 5 membrane.

Print them on old stock: background `#F2E7CE`, a `#DCCDAB` border, sepia ink `#2B2520`, fine ink dust and slow stains of age as two tiled textures, edges a touch darker. It has to look like an old book page, not like dirt.

Keep them moving, all on the same clock:

- Fig 1: the label of the part in view turns red, the cytoplasm streams, vesicles drift, a pulse runs down the polysome, the nucleolus breathes, the 3D scan line crosses it.
- Fig 2: a caret steps one stage every 5 s, the stage under it is darker, vacuoles pump and turn, cilia beat round each cell.
- Fig 3: the strand slides through, chains sway, subunits rock, each ribosome adds a residue in turn.
- Fig 4: dashes flow along the route, ribosomes on the ER blink in a wave, the Golgi fills face by face, the membrane ripples, the vesicle follows the cell's own story.

## 9. Footer

Three mono items in caps: `Anatomy · Live 3D` on the left, `Read, fold, pack, ship` in the middle, and on the right a status line that follows the cell (`NUCLEUS · a strand of mRNA leaves by pore 07`, `GOLGI · the trans face swells with cargo`, and so on).

## 10. It must not lag

- 60 fps on a MacBook M4. Measure it with a frame meter on the F key.
- Cap the pixel ratio at 2. Watch frame times and step down a ladder of quality tiers (resolution, MSAA, AO) when frames keep running over 21 ms.
- Ambient occlusion at half resolution. Instance everything that repeats. No allocations inside the frame.

## 11. Check before you hand it over

1. Render the page headless at t = 0.2, 6.3, 12 and 20 and look at every frame: nothing clipped, no label on top of another, the cell fully inside the glass.
2. Compare t = 0.001 with t = 24.999. Only stepped things (the caret, a blinking dot) may differ.
3. No errors in the console.
4. Click or Space pauses, F shows the meter.

Deliver one file, `ribodeck.html`, with fonts, pictures and three.js inlined.
