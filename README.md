# Linear Algebra Playground

An interactive 2D and 3D playground for visualizing matrices, linear transformations, eigenvectors, and the four fundamental subspaces directly in the browser.

**[Try the live playground](https://eugenbarbulescu.com/work/linear-algebra/)** · [YouTube visualizations](https://www.youtube.com/@Erupturatis) · [MIT License](LICENSE)

<!-- LAUNCH TODO: Drag and drop the 12–15s MP4 demo clip here in the GitHub web editor so it autoplays natively at the top of the README, and replace the YouTube channel link above with the flagship walkthrough video URL. -->

## What you can explore

- **Linked row & column views:** Drag a vector tip, axis handle, or matrix entry and watch both the input space (row space + null space) and output space (column space + left null space) update together in real time.
- **Rank & dimension collapse:** Push dependent vectors onto a plane or line and watch rank drop as the null space expands.
- **Two views of `Ax`:** Switch between **Dot products** (each row measuring `x`) and **Linear combination** (weighted columns added head to tail) to see two geometric ways of computing the same output.
- **Transformations, circles & eigenlines:** Trace how a matrix stretches, shears, flips, or collapses a unit circle, and drag `x` in **Overlay** view to snap onto real eigenvectors.
- **Shareable scenes & single-file build:** Copy a URL hash encoding any matrix, input, layout, and 3D camera, or build a standalone `dist/index.html` with zero external runtime dependencies.

## Run locally

Use Node 22.18+ or Node 24. Install with `npm ci`, then run `npm run dev` for the standalone demo. The terminal prints the local address.

- `npm test` runs the math and editing tests.
- `npm run check` checks the TypeScript source.
- `npm run build` checks the code and writes one self-contained file at `dist/index.html`. Copy it anywhere and open it directly in a modern browser.

## Project map

Both the [standalone demo](demo/main.tsx) and the [website](#website-integration) render [MatrixPlayground](src/main.tsx). An edit changes a single matrix. Its rows and columns determine both plots, so dragging a column must update the affected rows during the drag.

Every mathematical change shown in a recording must be reproducible in the editor. An animation supplies inputs over time. The editor, player and recorder use the same [geometry](src/projection.ts) and [renderer](src/Scene.tsx). Keep mathematical behavior here and limit recording code to timing, framing and capture. **Explore matrix** hands the current values and camera back to the editor.

| Task | Start here | Check |
| --- | --- | --- |
| Matrix operations, rank and [snapping](#snapping) | [Math](src/math.ts) and [drag handling](src/Scene.tsx) | [Matrix cases](tests/matrix.test.ts) and [gestures](tests/interactions.test.ts) |
| Plot framing, depth and motion | [Projection](src/projection.ts), [occlusion](src/DepthAxes.tsx) and [rotation](src/useAutoOrbit.ts) | [Orbit](tests/orbit-browser.mjs) and [camera parity](tests/plane-browser.mjs) |
| Perspectives and diagrams | [View rules](src/views.ts), [eigenlines](src/eigen.ts) and [menus](src/ExplorerMenus.tsx) | [View cases](tests/views.test.ts) |
| Examples and linked plots | [Presets](src/presets.ts) and [scene](src/Scene.tsx) | [Pointer and touch](tests/linked-plots-browser.mjs) |
| [Controls](#controls), undo and share | [Toolbar](src/ControlsDrawer.tsx), [layout](src/drawer.css), [history](src/editHistory.ts) and [URL format](src/share.ts) | [Layout](tests/layout-browser.mjs) and [share links](tests/share.test.ts) |
| [Lessons](#build-the-row-space) and editing a paused scene | [Frames](src/rowSpan.ts), [player](src/RowSpanLesson.tsx) and [editor handoff](src/lessons.ts) | [Geometry](tests/rowSpan.test.ts) and [lesson controls](tests/rowSpan-browser.mjs) |
| [Record a take](#record-the-website-playground) | [Renderer](recording/render.mjs) and [lesson motions](src/motions.ts) and [camera timeline](recording/timeline.ts) | [Recording tests](tests/recording.test.ts) and [browser checks](#browser-checks) |
| Which version goes live | [Website deployment settings](https://github.com/erupturatis/eugenbarbulescu.com#automatic-deployments) | [Deployed revision](https://eugenbarbulescu.com/playground-version.txt) |

## Controls

**Matrix** edits values and dimensions. Type decimals or fractions such as `5/6`. Rounded decimals keep their own value and can change whether a matrix is an orthogonal projector. For an m × n matrix, the summary shows ℝⁿ → ℝᵐ and the live rank. The mint output matches Ax in the plot. In Dot products and Linear combination, read the values of A, x and Ax here. The diagrams keep the geometry and selection feedback without a persistent calculation strip. Hover a row or column heading to inspect a vector in any perspective. Click or tap the heading to pin it for dragging. Tap the background to clear it. Drag a vector tip to change it, or select a tip and drag an X or Y handle in 2D, or X, Y or Z in 3D. A tap keeps the handles available for the next drag. See [snapping](#snapping) for fine adjustments. Drag the background to rotate a 3D view. Press C to hide or show the top controls. Cmd/Ctrl+Z undoes one edit or drag. Add Shift to redo.

The playground opens on **Dependent vectors** in Separate. Move r₃ with its X handle to turn both planes into boxes. A rank change appears briefly on release. Where arrows overlap, the nearest visible tip takes priority over a shaft. Drag individual labels to separate coincident vectors.

When adding or removing a row or column, the editor commits the new values immediately. The plots [animate the changing coordinate, zoom and camera angle](src/dimensionMotion.ts) together. The reverse motion turns a 3D plot face on before the 2D grid returns. A third input ends Circle mode and fades both traces. Restoring Separate keeps the first frame at the expanded plot’s scale. Switching between Separate and Overlay briefly fades the previous diagrams while the new panels stay interactive. Reduced motion skips these transitions.

**Examples** opens an editable matrix with a suggested perspective and diagram. The hint fades in and out over five seconds and clears as soon as you interact. The two groups list each example by name and input → output dimensions. Keep [preset names](src/presets.ts) stable for shared links and recordings, even when the menu labels or selection change.

**View** lets you choose the mathematical perspective independently of the diagram. Switching perspective keeps the matrix, input, camera angles, zoom and layout, including an expanded panel. The visible range can grow to fit newly drawn geometry. **Separate** gives input and output their own axes. **Overlay** shares one set of axes. Changing to a rectangular matrix puts an overlaid view back in Separate because the dimensions differ.

In Circle, **More controls → Animate circle** moves x around its current radius. Grab x to take over. Restoring both panels keeps x moving. Adding a third coordinate turns the corresponding camera into 3D over 1.45 seconds. Reduced motion skips the automatic camera transition.

Use the corner arrow on either diagram to expand it or restore both. On desktop, hover over a diagram or use Tab to reveal the arrow. On touchscreens it stays visible. Pinch to zoom the diagram where the first finger lands. A pinch cancels any movement of a vector from that same gesture and leaves undo history intact.

| Focus | What to look for |
| --- | --- |
| Subspaces | Drag rows or columns and watch the space and its null space change dimension. |
| Transformation | Select **Vector** or **Circle** directly. **Transformation** recalls your last choice. Circle traces the image of a circle for two inputs. At rank one, two dots mark the ends of the resulting segment. Shift-drag changes its radius. Changing to another input dimension returns to Vector. |
| Dot products | Drag x or a row. Each green perpendicular connects x to a row, whose dot product gives one output coordinate. |
| Linear combination | Drag x or a column. Follow the same coefficients along the input axes and the columns. Use **More → Replay addition**. |

The editor and timeline use the same [view rules](src/views.ts). Examples choose starting values and views. Geometry always follows the matrix. Show only the objects that answer the current question. Hidden arrows have no hit targets. Keep x white, rows cool white, columns pale mint and Ax mint. Use blue for row space, teal for column space, coral for the null space and amber for the left null space. Draw coincident spaces and circles once.

In **Transformation**, both layouts show the nontrivial input null space and the output column space when it occupies less than the entire output space. A full-rank 3 × 2 matrix still has an output plane. **Overlay** adds eigenline snapping and a perpendicular guide for orthogonal projection in Vector. In 3D, a vector is dashed only where the visible plane hides it. [Try the crossing](https://eugenbarbulescu.com/work/linear-algebra/#projection-motion?t=6) and choose **Explore matrix** to drag x.

The editor, lessons and recorder all use one [fixed window](src/projection.ts) on each unbounded space. Its dimension determines the drawing — the origin, a line, a square or a [cube](src/SpanBox.tsx). Changing generators within a space leaves the window in place. A tip may extend beyond it. **Null spaces** controls the coral and amber overlays. Old links with a geometry preference still load their values and cameras.

**More** offers **Undo** and **Redo** on desktop and touch. **Restore example** reloads the last preset, including its camera and view, even after editing its entries. **Reset playground** returns to the opening scene with an even split and default settings. Both actions can be undone.

**More** also holds **Null spaces** and, in 3D, **Auto rotate**. Both single and paired 3D views turn at 3° per second. Interacting with either plot or the divider pauses rotation. After release the camera waits three seconds and eases back in over two seconds. Reduced motion keeps the camera still until you drag.

Both plots start with an equal share of the canvas. Opening a panel keeps them in place. Double-click the divider to restore the equal split. On phones, tap **Matrix**, **Examples** or **View** at the bottom to open the corresponding panel. The divider shows a drag handle only when both plots have room to resize. Tap in fullscreen to bring the controls back.

On a hosted playground, **Share** copies a link with the matrix, input, visible plots, layout and cameras in the URL fragment. Anyone with the link can see these values. The shared scene opens paused. Choose **More → Auto rotate** to resume. When a lesson is playing, **Share** captures its time. For example, [Rows to columns at 11.5 seconds](https://eugenbarbulescu.com/work/linear-algebra/#matrix-action?t=11.5) opens paused with the input partway through its motion. Press Play to continue or Explore matrix to edit the exact values. Share again in the editor for an editable link. Links copied on localhost only work on a computer serving the playground at that address.

### Snapping

Once movement clears the 3 px tap threshold, a tip snaps immediately to the target, including its depth in 3D. Hold **Shift** through release for free movement. A handle changes only its own coordinate. It can reach an exact alignment between grid ticks, including a plane in 3D. Tips can snap to the origin, grid, axes, parallel and perpendicular directions or a plane. The tolerance starts at 10 px for a mouse and 14 px for touch, with limits for dense grids and depth. An already aligned 3D line has extra room before it releases.

Drag a 3D tip freely at its current camera depth. A tip can leave its starting plane and snap back on return. Hold **Option** (Mac) or **Alt** at the start to keep three coplanar vectors in their plane.

During a drag, both plots update the arrows, matrix and rank immediately. A plane can tilt while its dimension stays the same. Both plots [animate each rank change](src/useRankMotion.ts) during the drag. Crossing back reverses the motion from its current frame. Release announces the net rank change without replaying the animation. The plane and cube share a grid with ten divisions per side. [Extrusion](src/projection.ts) separates the faces along the plane normal and takes the shortest turn into the fixed cube over 680 ms. Other rank changes take 360 ms. The recorded row and column sequence drives the same geometry from its timeline. Direct matrix edits still transition immediately. Reduced motion skips the animation. Check [alignment](tests/matrix.test.ts), [mouse and touch](tests/handles-browser.mjs) and [both plots before and after release](tests/vector-span-browser.mjs).

## Website integration

The [package](package.json) exports [MatrixPlayground](src/main.tsx) as its default React component. The demo and site pass `backHref` and [credit](src/ControlsDrawer.tsx) to one toolbar. The **Work** link returns to the portfolio. The X link shows the handle when space allows. Hover or focus a social link to see its destination. YouTube and the playground source stay one click away at every width. These props remain optional for other hosts. Hide clears the links in lessons and the editor. Reopening controls restores them even in fullscreen. The demo supplies [its own theme](demo/theme.css). The [website README](https://github.com/erupturatis/eugenbarbulescu.com#linear-algebra-playground) covers the host page, social links and setup.

## Browser checks

Run these from the playground. The [playground workflow](.github/workflows/test.yml) checks the built demo with Chrome on port 5173. For local work, start `npm run dev` in another terminal. Set `URL` to override the demo address.

```sh
node tests/orbit-browser.mjs
node tests/linked-plots-browser.mjs
node tests/handles-browser.mjs
node tests/studio-browser.mjs
```

For the embedded checks, install both projects and start [the website](https://github.com/erupturatis/eugenbarbulescu.com#run-it-on-your-computer) on port 4397. Use Astro dev because the plane check needs the development recorder hook. The [website workflow](https://github.com/erupturatis/eugenbarbulescu.com/blob/main/.github/workflows/website.yml) runs these against its selected revision. The website runs both sets of checks before publishing.

```sh
npx playwright-core install chromium
node tests/layout-browser.mjs
node tests/plane-browser.mjs
node tests/rowSpan-browser.mjs
node tests/lessons-browser.mjs
node tests/vector-span-browser.mjs
```

## Record the website playground

Keep local recordings and source footage under `media/`. This folder is ignored by Git and excluded from both builds. Back it up separately.

Run these commands from this repository. Keep the website development server running in one terminal. Skip the first command if [the local playground](http://127.0.0.1:4397/work/linear-algebra/) is already running.

```sh
npm --prefix ../personal-website run dev
```

Run `npm run film -- --take plane-full --format square` to capture a clean orbit. **Plane only** remains available through the recorder and existing links. The recorder samples the live camera at exact timestamps and hides the controls. With the local site running, `node tests/plane-browser.mjs` compares the opening frame against the view reached through the controls at phone, square and desktop sizes. It also checks rotation, dragging and zoom.

### Build the row space

[Open the local animation](http://127.0.0.1:4397/work/linear-algebra/#row-span). The first two rows span a plane. The third is their sum, so it adds no dimension. Pause, replay or scrub to any time. Press C to toggle the controls and Escape to leave the animation.

The five-second animation uses a fixed camera looking from (1, 1, 1) toward the origin. The first nonzero row gives a line. The second independent row determines the plane. The third row is r₁ + r₂, so the rank stays at two and the plane stays fixed.

**Explore matrix** keeps the current rows and camera. At 0.7 seconds the first vector is still growing, the other two are zero, and rank is one. At the end you can edit all three completed vectors. See [snapping](#snapping) for how to change rank.

The recorder scrubs the playground's time slider at 60 fps. Adjust the [timing and rows](src/rowSpan.ts) in the app to change both playback and capture.

```sh
FILM_WIDTH=3840 FILM_FAST=1 npm run film -- --take row-span --format square --output media/diagonal-rows
```

### Three rows, one line

[Open the local animation](http://127.0.0.1:4397/work/linear-algebra/#row-collapse). The second and third rows lose their shared perpendicular component together and end at −½ and ½ of the first row. The animation reveals a narrowing strip of the grid as the arrows align. The mathematical rank stays at two until they meet the line. Pause and select **Explore matrix** to edit the rows at the current time.

```sh
FILM_WIDTH=3840 FILM_FAST=1 npm run film -- --take row-collapse --format square --output media/rank-pair
```

### Two planes, one cube

[Open the local animation](http://127.0.0.1:4397/work/linear-algebra/#row-volume). Move r₃ along X from 0.5 to 2.5, then move r₂ along X from 0 to −2. The sum of the rows returns to zero on a different plane. The [timeline](src/rowSpan.ts) drives the same [plane and cube transition](src/projection.ts) as dragging. Both clips use only the native vector and axis labels. Use either take name with either format.

```sh
FILM_FAST=1 npm run film -- --take row-volume --format phone --output media/rank-pair
```

### Rows to columns

[Open the 32-second animation](http://127.0.0.1:4397/work/linear-algebra/#matrix-action). After the three rows appear, the red line shows the null space. The dot products with x = (2, 1, −1) give the coordinates of Ax. Watch the second plot build the same result from the columns as 2c₁ + c₂ − c₃.

At 26 seconds the first entry of row 3 changes. It is also the third entry of column 1. Both spans grow from planes to all of 3D space, then return to planes when that entry is restored. To reproduce this in the editor, choose **Explore matrix** at 26 seconds. Select r₃ and drag its X handle, or change the entry in row 3, column 1 from 1 to −1 and back. Both boxes change together. The editor keeps the current input and matrix, including partially drawn rows. It shows the row view until the second plot finishes sliding in, then both. It always computes the full Ax for the current input.

With the local website running, record either layout from the same time slider.

```sh
FILM_WIDTH=1080 FILM_FAST=1 npm run film -- --take matrix-action --format square --output media/matrix-action
FILM_WIDTH=1080 FILM_FAST=1 npm run film -- --take matrix-action --format phone --output media/matrix-action
```

### Drag one column to change the rank

Run `FILM_WIDTH=3840 FILM_FAST=1 npm run film -- --take column-drag --format square --output media/column-drag` to capture a silent 12-second loop. Use `FILM_WIDTH=960` for a quick preview.

To try it by hand, open **Examples → Collapse to a line**, choose **View → Subspaces** and turn on **Auto rotate**. Drag the tip of c₃ away from the other columns, release it, then drag it back onto the line. The [recording script](recording/column-drag.mjs) uses those same controls and speeds up only the camera to fit one orbit while preserving the live transitions. It checks the rank during playback. Pass `--still` times in chronological order for this take.

### A circle collapses to a line

In the 12-second `orbit-image` loop a unit circle maps onto two perpendicular directions in a plane. As the second direction shrinks to zero, the ellipse narrows and the output becomes a line segment. The dot keeps moving along it before the circle returns. Open [A circle collapses to a line](https://eugenbarbulescu.com/work/linear-algebra/#orbit-image). At [six seconds](https://eugenbarbulescu.com/work/linear-algebra/#orbit-image?t=6) choose **Explore matrix**. The editor keeps the rank one column space. Open both plots and change a column to see the image of the input circle update.

**View → Circle** works with any two component input. It traces the circle through x and recomputes each output point as Ax. The same [motions](src/motions.ts) drive the player and recordings of stretching, shearing, dot products, projection, cancellation, null space, tilt and basis addition. The [lesson catalog](src/lessons.ts) maps each URL and take name to its duration and editor state.

```sh
FILM_WIDTH=3840 npm run film -- --take orbit-image --format square --output media/orbit-image
npm run film -- --take orbit-image --format phone --output media/orbit-image
```

### Other takes

In a second terminal run `npm run film -- --take basis --output media/renders/depth` for the **fullscreen 3D column basis**. The first two arrows are the columns of the existing **A plane in 3D** example. Their weighted steps appear head to tail, then the solid output vector grows from the origin. The camera turns toward the edge of the plane while the resultant stays still. At 5.2 seconds the red left null space and the white resultant form a visible right angle. At 7.15 seconds the camera settles and the resultant traces an ellipse in the plane.

Run `npm run film` for the 12-second version with the editor and both plots. Either command produces all three formats. Use `--format phone`, `--format square` or `--format desktop` for a single layout.

Default UHD sizes are 2160 × 3840 for phone, 2160 × 2160 for square and 3840 × 2160 for desktop. The 10-second basis take and 12-second demo write to the local `media/renders/` directory.

Use Node 24, FFmpeg with libx264 and Chromium. On a new machine install both repositories' dependencies and run `npx playwright-core install chromium` here. Videos are silent H.264 MP4s at 60 fps. Chromium draws the SVGs at the target resolution. The default `--quality uhd` doubles the width and height of `--quality hd` and uses CRF 10 instead of 13. UHD files have a `-2160p` suffix. Completed files replace prior renders of the same name in `media/renders/`. Use `--output media/renders/take-02` to keep another take.

For faster previews, save selected PNGs or try a different preset with controls.

```sh
npm run film -- --take basis --quality hd --still 0,1.4,2.9,4,7,10 --output media/renders/check
npm run film -- --format phone --example "Project onto a plane"
```

### Timeline Studio

The launch recorder uses the [same interactive editor](src/main.tsx) as the site. [Scene cuts](recording/studio-input.mjs) open ordinary share links. Interactive shots use buttons, pointer input, axis handles and keyboard shortcuts. For an autonomous shot, the development recorder can interpolate matrix keyframes and camera angles with the existing seek hook. Continuous frames keep the editor’s rank transitions enabled. A keyframed shot can set `rankTiming` with `volumeMs` and `otherMs` to pace those transitions. Opening a share link restores the interactive defaults. The browser's clipboard is isolated. The optional [film overlay](recording/studio-overlay.mjs) adds captions, a cursor and fades without resizing the plots.

The [planner](recording/studio-plan.mjs) takes a Timeline Studio document and a gesture sheet keyed by clip ID. A clip's own `performance` takes precedence. Each action has the form `[startSeconds, operation, durationSeconds, ...arguments]`. The planner scales local gesture times to the clip duration. A gap lets the app keep running. Overlapping gestures and missing instructions fail before capture. Descriptions are editorial notes.

[The clock](recording/studio-clock.mjs) advances to absolute timestamps at 60 Hz. Both encodes run every pointer event. The [encoder](recording/studio-render.mjs) captures every second tick at 30 fps or every tick at 60 fps. Screenshot and encoding time never count as simulated time. Run [the browser check](tests/studio-browser.mjs) against the built demo to compare an ordinary editor session with the recorded camera, check the grid fade and the first frame after restoring both panels, test release and compare the two resolutions.

### Script a take

The basis take scrubs **Follow the weighted sum**. Its five draw amounts in [basisAt](src/motions.ts) control the two columns, two weighted steps and the result. The demo camera and panel timing live in [the recording timeline](recording/timeline.ts). This take uses the existing fullscreen layout so the browser's own screen dimensions cannot override the requested aspect ratio.

For the fullscreen take, the column camera uses `sceneScale: 0.76` to pull the plane, axes and vectors back together. The labels keep their original size. The plane and floor grid fade gradually toward the corners. The fade reaches the corners of the viewport in all three formats. Arrows and labels stay outside the fade mask. The camera’s `rightAngle` controls the marker opacity, `labelOffsets` positions labels relative to arrow tips in em, and `support` on the frame fades the construction during the reveal. Omit those options and `sceneScale` for the interactive page’s default framing and automatic label placement.

The interactive and recorded 3D plots share [one perspective camera](src/projection.ts). It projects the grid, plane, coordinate axes and vectors. The same projection maps a drag back to world coordinates. [DepthAxes](src/DepthAxes.tsx) clips the dashed portions of the axes to the plane. In 3D, the axes, ticks and arrow strokes scale with the shorter side of the plot between 432 and 720 CSS pixels. This keeps their relative weight consistent in the [phone and square recordings](tests/rowSpan-browser.mjs). Labels and drag targets size independently.

The default 12-second take moves the camera, closes the matrix editor, reveals the row view, moves the divider, changes the input and drags the second column. The other [presets](src/presets.ts) use a shared input sweep until you give them their own choreography.

- `recording(t, name)` returns [playground state](src/playback.ts) at time `t` in seconds. Use `move(from, to, ease(t, 2, 4))` for smooth movement between seconds 2 and 4.
- Set `frame.x` for the input or `frame.a = drag(preset.a, 'column', 1, [0, 1, -0.5], amount)` for the second column of the 3D example. Row and column indices start at zero. The playground calculates Ax, rank and subspaces.
- Set `plot` to `Rows`, `Columns`, `Both` (Separate) or `Joint` (Overlay for square matrices). The real divider uses `ratio` as the first panel's percentage. `swapped` reverses the order. The playground chooses horizontal or stacked panels from the viewport. To slide the first pane into an equal split, increase `firstPaneProgress` from 0 to 1 with both plots mounted.
- Set `panel` to `editor`, `view`, `examples`, `settings` or `null`. Use `controlsOpen` for the whole drawer. Set each camera's angle and tilt in radians, plus zoom. Keep `range` constant during a drag to avoid reframing.

[The recorder](recording/render.mjs) opens the website in a separate local Chromium session and hides Astro's developer toolbar. The column drag and all interactive lessons use browser input. The demo and plane studies drive the existing React component through its development-only state hook, disable automatic motion and capture each frame at the requested time. The interactive page retains its normal behavior. Its 3D labels remember their previous positions, so an isolated still may place a label differently from continuous playback.

## License

[MIT](LICENSE) © Eugen Bărbulescu
