# Drawing and fitting a portrait

## Playground rig

The current example uses [portrait.js](examples/robin/portrait.js) and [portrait.png](examples/robin/portrait.png). The runtime accepts an ordered list of rectangular deformer grids in `rig.warps`. Give each an ID, box and grid. An optional `parent` must precede its children. The torso carries the neck and collar. The head joint carries the face and brim. A final grid adds motion to the hair tips. Each layer takes an optional warp parent.

Define `axes` as named arrays of strictly increasing control values. At setup `move(x,y,controls,u,v)` gives the XY position at each combination of keys. A mesh may also specify `opacity(controls)` from 0 to 1. At draw time `rig.channels(p)` supplies named values. Keyforms are linearly blended along each axis, clamped at the ends, and projected through the parent grid using bilinear interpolation. Optional `rig.snap` holds values close to a key in parameter units. This defaults to zero. Robin uses 0.01 for parity with the tested reference. Keyforms supply final XY, retaining relief depth and normals for shading.

Robin's 23 main meshes include a pair of locks that sweep across the ears. Each follows a separate ear outline in the head drawing and shares the hair warp. A separate layer fills in the crown when the cap is removed. `reveal:'cap'` exposes that piece when the cap is hidden. `mirror:true` flips the horizontal texture coordinates. The clip passes separate `body` and `smile` values. Normalized `body` defaults to yaw divided by 20 when absent. To inspect the neck alone, set body to zero while changing yaw. The reference test compares equivalent parameter curves and keyforms on this one rig. Kite ships its own solver and does not load Cubism files.

## Alternative six-view fit

Start with [the rig](examples/robin/rig.js), [the control points](examples/robin/poses.js) and [the reference sheet](examples/robin/poses.png). The six drawings guide how the same surface moves. Robin also samples a separate [expression sheet](examples/robin/expressions.png) at runtime.

### Register the drawings

1. Hold camera, clothes and shoulders still. Mark a common origin near the scarf and measure a scale using a stable width. Robin uses 1.77 stage units per reference pixel. The pose labels describe the controls of the rig. They are artistic estimates, not angles measured with a camera.
2. Mark eye centres and corners, nose, lips, ears, jaw angles, chin, major hair tufts and cap. Each row of the example begins with stage XY at rest followed by XY pairs on the six drawings in reading order. Align relative to the scarf before subtracting the neutral position.
3. Convert each target to a list of `[restX,restY,targetX,targetY]`. Supply `layer.fit` with `pivot` matching the rig, positive `radius` in stage units, positive `yaw` and `pitch` in degrees, and `targets`. Supported keys are `left`, `right`, `down`, `up`, `leftDown` and `rightDown`. Targets can be omitted. The example mirrors the right-down pose for left-down. The upward diagonals combine separate turns and pitch.
4. At load time, [the fitter](src/fit.js) projects the neutral curved surface to each requested angle and solves a regularized Gaussian radial basis system for residual XY offsets. The sampled offsets live on the grid. Each draw mixes the fields before roll, wind and translation. Depth and head normals still come from the rotated relief. When the far eye compresses, move the two corner targets together and check all intermediate angles for folds. There is no runtime landmark detector.

### Build a continuous neckline

Layers draw in array order. Robin uses jacket with inner collar, nape, throat, head including jaw, front scarf, cap. The trunk in this example is procedural. The two entries of `mount`, `root` and `seam`, are each a pair of stage height Y and depth Z on the pivot centre line. They control shoulder motion and the common head offset. The hem stays still.

The `neck` group needs `mount`. Make the box extend behind the face and inside the collar. Use a clean skin swatch for `source`. Define `neck.center`, `top`, `base`, `radius` and `rise` in stage units. The centre is horizontal, the top and base are vertical, and rise lifts the ends of the seam. The optional `contours` contain six arrays in the same order as the reference. Each gives three pairs of horizontal offsets from centre at the ear, middle, and scarf. Extend occluded landmarks under the jaw. The throat has custom relief, a tapered side stroke and pose-dependent tendon shading tuned for Robin. Its normals are recomputed from posed tangents. The example weights hit their endpoints at 20° yaw and 10° pitch.

A rig can provide `regionAt(x,y)` returning a byte per atlas pixel. A layer with `region` draws only that region in both the light and colour passes. Omitting the filter draws the full rectangle. Robin omits the old neck, reuses rear hair below the ears, and lays the front fold over the new throat. Optional `mapUV(x,y)` remaps grid samples within the layer source rectangle. Robin draws out the inner lining with this hook. A replacement drawing needs its own boundaries.

## Layer fields

Coordinates are in pixels. X goes right, Y goes down and positive Z faces the viewer. All meshes share `rig.size` and `rig.pivot`. Each layer has a unique string `id`, a `group` of `fixed`, `body`, `neck` or `head`, and the following geometry.

| Field | Meaning |
| --- | --- |
| source, box | Atlas and stage rectangles, each [left, top, width, height] |
| shape, bumps | [cx, cy, radiusX, radiusY, depth] for the main dome and each optional relief patch |
| grid | Horizontal and vertical cell counts, at most 65,535 vertices |
| eyes | Up to two [cx, cy, radiusX, radiusY] apertures in atlas pixels, screen left first |
| flex, trail | Optional wind strength, optional rear lock [startY, endY, lag distance] |
| cast, receive | Caster channel 0–3, four receiver weights in [0,1] |
| lift | Extra projection depth added to 0.23 times posed Z |

## Blinks, nose and visibility

The example opts into a character-specific fragment shader through [withExpressions](examples/robin/expressions.js). The optional `rig.expressions` object holds a decoded image and trusted GLSL source defining `paintFeatures(inout vec3 src, inout int surface, vec2 sheet)`. This runs in atlas space on layers with eye apertures, before material shading. Use only shader code you trust. Omitting this object keeps the generic blink and gaze functions.

Robin samples both closed lids from the front drawing and registers the three-quarter nose around its ridge. The left turn mirrors the right nose stroke. The rear hair progressively hides the far earring. To reproduce the comparison, select a turn and drag Blink from zero to full. Check for visible iris pixels after closure and inspect the far ear in the material pass.

A filtered layer may set `covered: {by: 'cap', region: 4}`. That region is only exposed when the named cover is hidden, consistently in the main and projected shadow passes. This lets Robin retain her full hair when removing the cap.

## Material masks and controls

Pass a same-sized tangent-space normal image as the optional fourth argument of `createKite`. Neutral RGB is approximately (128,128,255). Robin uses the curved grid and local relief without an external normal image.

Use an atlas-sized `Uint8Array` in `rig.materialIds`, one byte per pixel in row order. Alternatively provide `materialAt(x,y,r,g,b)`. The byte array takes priority and the callback runs only during setup. Import `Material` for stable names and IDs. Zero is basic lighting. IDs 1–10 are skin, hair, eye, felt, fleece, leather, brass, scarf, coat and cord. Robin uses cord for the gold braid and brass for its two buttons and the cap badge. Each entry of `rig.optics` overrides [roughness, gloss, edge scatter] in [0,1]. The stylized responses use a subset of the controls per material. Reflections and fibres are artistic approximations. Robin's mask uses hand-fitted regions and colour tests.

`draw` starts from defaults each frame. Supply yaw, pitch and roll in degrees, gaze as XY in [-1,1], blink in [0,1], breath and wind in [-1,1], a nonzero light vector pointing toward the lamp, intensity in [0,1.25], and optional `materials`, `shadows`, `wire` flags or a `hidden` list of layer IDs. Modes are `flat`, `normals`, `materials` and `lit`. Call `destroy()` when finished. See [the example clip](examples/robin/clip.js) for keyframes in seconds and seekable spring motion.
