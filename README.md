# Lattice

A captioned scroll journey through the QNTM-Lattice album: 54 scenes in 7 movements, about 5.5 minutes on autoscroll. Plain HTML, CSS and ES modules. There is no build step for the site.

Status: **Proposed edit.** Every title, caption, movement name and palette name is a working title (`"status": "working"` in `story.json`) until Frankie confirms it.

## Preview

```
node preview.cjs          # http://127.0.0.1:4790/ (answers byte ranges, so films scrub)
node editorial/verify.cjs # browser checks, screenshots in $TMPDIR/lattice-verification
```

`verify.cjs` uses the Playwright that ships with the environment. It checks desktop 1440×900 and phone 390×844 in both orientations, reduced motion on and off, every scene link, autoscroll start, pause and replay, the index, text and Explore dialogs with focus return, worst-frame caption contrast, first-screen payload, the archive and the HyperFrames composition.

## Edit the story

`story.json` owns the story. Change the order, a caption, a transition (`enter`: cover, dissolve, morph, through, exploded), a camera cue (`move`: push, pull, drift, hold, pan), the framing or the dwell there and the page follows. Nothing about the story is hard-coded in JS.

- `journey.js` builds the stage, markers, index and text version from the manifest and maps native scroll position to story time.
- `voice.js` plays the spoken captions (`scene.voice`, recorded by `editorial/build_voice.py` with OpenAI TTS; key from the environment, never committed). Sound starts off and the page discloses the AI voice while it is on. Autoscroll waits for a line to finish.
- `motion/choreography.js` authors the GSAP timeline in story seconds. The page and the HyperFrames composition (`motion/index.html`) share it, so they cannot drift.
- After editing `story.json`, run `python3 editorial/build_motion.py` to regenerate `motion/index.html`.

## Rebuild media

Originals stay on `F:\QNTM-Journies\QNTM-Lattice` and never enter this repo. `editorial/build_media.py` reads the album and the inventory and writes web copies (EXIF and GPS stripped) to `F:\QNTM-Journies\_story-core\qntm-lattice\web\`. Copy those into `media/` and `archive-media/`. Rebuild only when the picture set or trims change.

```
python3 editorial/build_media.py --album <album> --inventory <inventory.json> --out <web dir>
```

## Deploy

Vercel, Other preset, repository root, no build command, output `.`. `.vercelignore` keeps `editorial/` and the preview server out of the deploy.

## Fonts

Schibsted Grotesk and JetBrains Mono, local woff2 under the SIL Open Font License (`fonts/OFL-*.txt`). GSAP 3.15.0 is vendored in `motion/vendor/`.
