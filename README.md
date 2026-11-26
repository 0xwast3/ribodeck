<p align="center">
  <img src="docs/media/mark.svg" width="84" alt="">
</p>

<h1 align="center">ribodeck</h1>

<p align="center"><b>How does a cell build a protein?</b></p>

<p align="center">
A glass bioreactor with one living cell inside, built in code and running live in three.js.<br>
The cell reads mRNA, folds the new chain and ships it out through the membrane, on a 25 second loop.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/three.js-r170-FAB903?style=flat-square&labelColor=4A4B4C" alt="three.js r170">
  <img src="https://img.shields.io/badge/WebGL_2-GLSL_3.0-10C521?style=flat-square&labelColor=4A4B4C" alt="WebGL 2, GLSL 3.0">
  <img src="https://img.shields.io/badge/PBR-MeshPhysical-00C1FE?style=flat-square&labelColor=4A4B4C" alt="PBR, MeshPhysical">
  <img src="https://img.shields.io/badge/post-SSAO_%2B_bloom-8E0FFD?style=flat-square&labelColor=4A4B4C" alt="post, SSAO and bloom">
  <img src="https://img.shields.io/badge/skill-anatomy_3D-018BF1?style=flat-square&labelColor=4A4B4C" alt="skill, anatomy 3D">
</p>

<p align="center">
  <a href="https://0xwast3.github.io/ribodeck/"><b>Open it live</b></a>
  &nbsp;·&nbsp;
  <a href="dist/ribodeck.html">Download the HTML</a>
  &nbsp;·&nbsp;
  <a href="sound/ribodeck.mp3">Soundtrack</a>
  &nbsp;·&nbsp;
  <a href="prompt.md">Prompt</a>
</p>

<p align="center">
  <img src="docs/media/loop.gif" width="560" alt="The first 10 seconds of the loop: the burst, the parts coming home as clay, the paint sweep and three stations">
</p>

## What it is

One HTML file, under 1 MB, that opens offline. On a white sheet sits a spherical glass bioreactor on a steel cradle: a tape deck and a pressure gauge on the head, a chiller on the left, a feed pump and four bottles on the right. Behind the glass there is a single cell, cut open on the side that faces you.

The camera goes in and tours the cell while it works. The nucleus sends mRNA out through its pores, six ribosomes read it, the rough ER takes in the new chain, the Golgi stack packs it, and the membrane opens and lets it go.

Under the 3D panel, three plates count what the cell is doing: amino acids read, chain folded, cargo shipped. Four textbook drawings below them move on the same clock.

Nothing in it is a video or a downloaded model. Every part, from the bolts on the cradle to the cristae inside the mitochondria, is written as code.

## The loop

| Time | What happens |
|---|---|
| 0 to 0.5 s | Rest. The whole instrument in view. |
| 0.5 s | The burst. Every part flies off its seat, the cell included. |
| 0.85 to 2.05 s | The parts come home one by one, as grey clay. |
| 1.8 to 2.5 s | A paint sweep runs down the model and gives it its colour back. |
| 2.5 to 17.5 s | Six stations of 2.5 s, camera in close: nucleus, polysome, ribosome 03, rough ER, Golgi stack, mitochondrion. |
| 17.5 to 22.5 s | A wide run round the glass. |
| 22.5 to 25 s | Back to rest. The last frame meets the first, so the loop has no seam. |

![The six stations](docs/media/stations.png)

## The drawings

In the terminal they are printed on old cream stock. Here they are in a clean set, from the same code: `tools/plates.mjs` only swaps the palette.

| | |
|---|---|
| ![A eukaryotic cell](docs/media/fig-1.gif) | ![Paramecium dividing](docs/media/fig-2.gif) |
| **The cell.** The label of the part the camera is on turns red. The cytoplasm streams, the vesicles drift, a pulse runs down the polysome, and the scan line of the 3D view crosses the drawing at the same moment. | **Division.** A paramecium splits across its middle in five stages. The caret moves one stage every 5 s, the vacuoles pump and turn, the cilia beat round every cell. |
| ![A polysome](docs/media/fig-3.gif) | ![From ER to membrane](docs/media/fig-4.gif) |
| **The polysome.** Five ribosomes on one mRNA. The strand slides through, the chains sway, and each ribosome adds a residue in turn. | **The way out.** The vesicle buds off the ER, fuses with the Golgi and opens at the membrane exactly when the cell does it in 3D. |

Vector versions: `docs/media/fig-1.svg` to `fig-4.svg`.

## Run it

```
npm install
npm run build
```

That writes `dist/ribodeck.html` and `docs/index.html`, the same file twice: the second is what GitHub Pages serves. Open it in any browser. Click or Space pauses, F shows the frame meter.

The page reads a few options from its address:

| | |
|---|---|
| `?t=12&lock` | Hold the frame at 12 s and keep the quality fixed. For stills. |
| `?fps` | Frame meter on from the start. |
| `?tier=2` | Start lower on the quality ladder (0 to 5). |
| `?dpr=1` | Cap the pixel ratio. |
| `?ao=0`, `?msaa=2` | Ambient occlusion off, fewer MSAA samples. |

`npm run dev` builds an unminified copy to `out/ribodeck.html` for working on it.

## Pictures and film

```
npm run setup                          # once: Playwright and its Chromium
node tools/capture.mjs still 0.2 12    # stills of the whole page
node tools/capture.mjs sheet           # the six stations
node tools/capture.mjs loop            # 10 s gif and mp4, add --seconds 25 for the whole loop
npm run plates                         # the four drawings as png, svg and gif
```

Every frame is taken with `window.__seek(t)`, so the result is exact on any machine, however slow. The gif and the mp4 need `ffmpeg`.

## Sound

`sound/ribodeck.mp3` is 50 seconds: two passes of the loop, and it repeats without a seam. The tempo is 96 BPM, so one bar lasts 2.5 s and every bar is one station.

The burst lands at 0.5 s with a sub drop, the parts snap home with metal clicks over a motor, the paint sweep rises into the drop at 2.5 s, and the wide run doubles the drums. Under it all runs an 808 between 41 and 55 Hz with some drive on top, so a phone speaker still hears the bass.

Every sound is made in `sound/synth.py` from sines, saws and noise. To make it again: `pip install numpy scipy`, then `npm run sound`.

## How it stays smooth

- Built for 60 fps on a MacBook M4. The page watches its own frame times and steps down a six tier ladder (resolution, MSAA, AO) if frames keep running over 21 ms.
- Ambient occlusion runs at half resolution with a depth aware blur.
- The cell has its own render pass, graded on its own. The glass in front of it is drawn twice, once over the instrument and once stencilled to the cell, so neither washes the other out.
- Particles, ribosomes and the mRNA beads are instanced.
- One clock drives everything. Every period in the page divides 25 s, which is why the loop closes exactly.

## Inside

| | |
|---|---|
| `terminal/page.html` | The sheet: header, badges, plates, drawings, footer and all the CSS. |
| `terminal/src/main.js` | Renderer, scene, the camera path, callouts, the plates and the clock. |
| `terminal/src/model.js` | The bioreactor: base, cradle, glass, heating coil, head, tape deck, gauge, pump, chiller, bottles, hoses. |
| `terminal/src/geo.js`, `mats.js`, `env.js` | Geometry helpers, the materials (clay before paint, dither fades, glass) and the studio light. |
| `terminal/src/prism/core.js`, `cell.js` | The cell and its story, and how it sits inside the glass. |
| `terminal/src/post.js` | The passes: MSAA, SSAO, the cell pass, bloom, grade, the scan line, the red and violet colouring. |
| `terminal/src/timeline.js` | The 25 s loop: burst, assembly, paint, stations, the wide run, the camera spline. |
| `terminal/src/figures.js` | The four drawings and their motion. |
| `terminal/src/text.js` | Every word the 3D panel and the footer show. |
| `terminal/src/atoms.js` | The mRNA strand that dips into the glass. |
| `terminal/assets/` | The corner marks and the paper grain. |
| `tools/build.mjs`, `capture.mjs`, `plates.mjs` | Build, render, draw. |
| `sound/` | The soundtrack and the script that makes it. |
| `prompt.md` | The brief that builds all of this from a blank sheet. |

## Credits

Built with [three.js](https://threejs.org) (MIT). Fonts: Inter and JetBrains Mono (SIL Open Font License), embedded in the file. The Gemini and GitHub marks in the corner belong to their owners.

Made by [@0xwast3](https://x.com/0xwast3)

MIT licence.
