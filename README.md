# Kite · 0.1

A small, dependency-free WebGL 2 runtime for animating layered portraits. Turn the character, drag a light across the face, inspect the deformed mesh and see the cap cast a moving shadow. The example includes the original atlas, rig, per-material registration and a seekable eight-second take.

[Download the offline demo](https://github.com/YeYe96/Kite/releases/download/v0.1.0/Kite.html) · [Release with source and video](https://github.com/YeYe96/Kite/releases/tag/v0.1.0) · [中文说明](README.zh-CN.md) · [Rig and materials](RIG.md) · [Art prompts](examples/robin/PROMPT.md)

![Robin in the offline playground](examples/studio.jpg)

## Try it

Download **Kite.html** and open it in a WebGL 2 browser. The ZIP includes the same file at `dist/Kite.html`. The example is a single offline file with all assets embedded. Pick EN for English. Turn on the moving light, toggle surface shading or the cap, then drag the head. Use the four passes to inspect base colour, normals, material IDs and the lit result. The close-up is a preview. Export saves the full transparent portrait.

Try the **IDs** view to see how Robin's gold braid and brass buttons use separate surfaces. Switch back to **Lit** and move the light across the cap to compare the reflections.

For a source checkout, use Node.js 20+ and npm.

```sh
npm ci
npm run build
```

Open `dist/Kite.html` locally. The build also creates the standalone ES module `dist/kite.mjs`. The HTML under examples is a build template.

## Animate a pose

Serve the project root over HTTP when using ES modules in a browser. For a quick start, save the following as a root-level HTML file. The offline playground above needs no server.

```html
<canvas id="portrait" width="1200" height="1080"></canvas>
<script type="module">
  import { createKite } from './src/index.js'
  import { portrait } from './examples/robin/portrait.js'
  import { poseAt } from './examples/robin/clip.js'

  const atlas = new Image()
  atlas.src = './examples/robin/portrait.png'
  await atlas.decode()
  const actor = createKite(document.querySelector('#portrait'), portrait, atlas)
  const frame = ms => {
    actor.draw({ ...poseAt(ms / 1000), light: [Math.sin(ms / 900), -.6, .54] })
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
</script>
```

## Scope

- Manually authored 2.5D cutouts with an optional neck constraint, a shared head pivot, blink and gaze. The example is tuned for ±20° yaw and ±10° pitch. The [playground rig](examples/robin/portrait.js) uses a hierarchy of five warps. Iris, lids, jaw shadow and neck tendons move separately. The shoulders trail the head by 150 ms during playback. The original [six-view landmark rig](examples/robin/rig.js) is also available for comparison.
- Curved mesh normals, optional tangent-space detail, stylized material responses and two projected occlusion maps. The art retains some painted colour accents.
- New characters need new landmarks and material masks. Side and rear views, automatic image separation, full-body skeletons and an authoring editor are outside 0.1.
- No hosted service, SDK key, remote fonts or model call is needed. The example uses original AI-assisted artwork. [Provenance](NOTICES.md)

## Tests

Run `npm test` for the CPU suite. `npm run check` also builds the example and runs an offline browser smoke test. Install Google Chrome or set `CHROME_PATH` to a compatible Chromium executable. The optional `node tools/look.mjs` writes a pose contact sheet to `dist/pose-check.jpg` after building.

[MIT](LICENSE)
