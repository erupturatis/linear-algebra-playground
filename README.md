# Linear Algebra Playground

Explore how a matrix maps an input vector to an output. Drag a row or column in the plots, edit a matrix entry, or load one of the 16 examples. Select **Identical columns** to see how opposite weights cancel and send a nonzero input to zero.

[Open the interactive playground](https://eugenbarbulescu.com/work/linear-algebra/)

## Run locally

Use Node 22.18+ or Node 24. Install with `npm ci`, then use `npm run dev` for the standalone demo. The terminal prints the local address.

- `npm test` runs the math and editing tests.
- `npm run check` checks the TypeScript source.
- `npm run build` checks the code and writes one file at `dist/index.html`. Copy the HTML file anywhere and open it directly in a modern browser. It contains the app, fonts and styles. Rebuild to include later edits.

## Project map

Both the [standalone demo](demo/main.tsx) and the [website](#website-integration) render [MatrixPlayground](src/main.tsx). An edit changes a single matrix. Its rows and columns determine both plots, so dragging a column must update the affected rows during the drag.

| Task | Start here | Check |
| --- | --- | --- |
| Matrix operations, rank and [snapping](#snapping) | [Math](src/math.ts) and [drag handling](src/Scene.tsx) | [Matrix cases](tests/matrix.test.ts) and [gestures](tests/interactions.test.ts) |
| Plot framing, depth and motion | [Projection](src/projection.ts), [occlusion](src/DepthAxes.tsx) and [rotation](src/useAutoOrbit.ts) | [Orbit](tests/orbit-browser.mjs) and [camera parity](tests/plane-browser.mjs) |
| Examples and linked plots | [Presets](src/presets.ts) and [scene](src/Scene.tsx) | [Pointer and touch](tests/linked-plots-browser.mjs) |
| [Controls](#controls), undo and share | [Toolbar](src/ControlsDrawer.tsx), [layout](src/drawer.css), [history](src/editHistory.ts) and [URL format](src/share.ts) | [Layout](tests/layout-browser.mjs) and [share links](tests/share.test.ts) |
| [Lessons](#build-the-row-space) and editing a paused scene | [Frames](src/rowSpan.ts), [player](src/RowSpanLesson.tsx) and [editor handoff](src/lessons.ts) | [Geometry](tests/rowSpan.test.ts) and [lesson controls](tests/rowSpan-browser.mjs) |
| [Record a take](#record-the-website-playground) | [Renderer](recording/render.mjs) and [lesson motions](src/motions.ts) and [camera timeline](recording/timeline.ts) | [Recording tests](tests/recording.test.ts) and [browser checks](#browser-checks) |
| Which version goes live | [Website deployment settings](https://github.com/erupturatis/eugenbarbulescu.com#automatic-deployments) | [Deployed revision](https://eugenbarbulescu.com/playground-version.txt) |

## Controls

**Matrix** edits values and dimensions. Drag a vector tip to change it, or select a tip and drag an X or Y handle in 2D, or X, Y or Z in 3D. A tap keeps the handles available for the next drag. See [snapping](#snapping) for fine adjustments. Drag the background to rotate a 3D view. Press C to hide or show the top controls. Cmd/Ctrl+Z undoes one edit or drag. Add Shift to redo.

For a clean orbit, choose **Examples → A plane in 3D**, then **View → Plane only**. This focuses the 3D plot and hides the vectors and labels. Both single and paired 3D views turn at 3° per second. Interacting with either plot or the divider pauses rotation. After release the camera waits three seconds and eases back in over two seconds. Reduced motion keeps the camera still until you drag. Select **Plane only** again to restore the vectors, or choose **Both** to restore both plots.

Both plots start with an equal share of the canvas. Opening a panel keeps them in place. Double-click the divider to restore the equal split. On phones, tap **Matrix**, **Examples** or **View** at the bottom to open the corresponding panel. The divider still works. Tap in fullscreen to bring the controls back.

On a hosted playground, **Share** copies a link with the matrix, input, visible plots, layout and cameras in the URL fragment. Anyone with the link can see these values. The shared scene opens paused. Choose **View → Auto rotate** to resume. When a lesson is playing, **Share** captures its time. For example, [Rows to columns at 11.5 seconds](https://eugenbarbulescu.com/work/linear-algebra/#matrix-action?t=11.5) opens paused with the input partway through its motion. Press Play to continue or Explore matrix to edit the exact values. Share again in the editor for an editable link. Links copied on localhost only work on a computer serving the playground at that address.

### Snapping

Small nudges allow precise edits. Longer drags can align a tip with another vector. In 3D a large depth correction previews the alignment until release. Hold Shift through release to bypass snapping. An axis handle changes only its own coordinate.

With **Follow vectors**, a direct drag of one of three coplanar 3D tips stays in their plane, even with Shift. The rank stays at two until all three vectors lie on the same line through the origin. Use an axis handle or edit a matrix entry to leave the plane. With only two independent tips, dragging one can tilt the plane.

Check [snap targets and alignment](tests/matrix.test.ts), [drag distance](tests/interactions.test.ts) and [live grid updates](tests/vector-span-browser.mjs). Watch the geometry before release as well as after it.

## Website integration

The [package](package.json) exports [MatrixPlayground](src/main.tsx) as its default React component. The demo and site pass `backHref` and [credit](src/ControlsDrawer.tsx) to one toolbar. It links to the website, X, YouTube and the source. These props remain optional for other hosts. Hide clears the links in lessons and the editor. Reopening controls restores them even in fullscreen. The demo supplies [its own theme](demo/theme.css). The [website README](https://github.com/erupturatis/eugenbarbulescu.com#linear-algebra-playground) covers the host page, social links and setup.

## Browser checks

Run these from the playground. The [playground workflow](.github/workflows/test.yml) checks the built demo with Chrome on port 5173. For local work, start `npm run dev` in another terminal. Set `URL` to override the demo address.

```sh
node tests/orbit-browser.mjs
node tests/linked-plots-browser.mjs
node tests/handles-browser.mjs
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

Run `npm run film -- --take plane-full --format square` to capture the same **Plane only** view. The recorder samples the live camera at exact timestamps and hides the controls. With the local site running, `node tests/plane-browser.mjs` compares the opening frame against the view reached through the controls at phone, square and desktop sizes. It also checks rotation, dragging and zoom.

### Build the row space

Select **Examples → Build the row space** or [open the local animation](http://127.0.0.1:4397/work/linear-algebra/#row-span). The first two rows span a plane. The third is their sum, so it adds no dimension. Pause, replay or scrub to any time. Press C to toggle the controls and Escape to leave the animation.

The five-second animation uses **View → Follow vectors** and a fixed camera looking from (1, 1, 1) toward the origin. The rows give the plane its tilt. The first row draws a line through the origin. As the second row grows, a rectangular grid opens along that line. Its edges touch the outermost tips in each grid direction. The third row is r₁ + r₂, so it ends on the same edge as r₂ without expanding the rectangle. The rank stays at two. The grid shows a finite part of the infinite plane.

**Explore matrix** keeps the current rows and camera with **Follow vectors** active. At 0.7 seconds the first vector is still growing, the other two are zero, and rank is one. At the end you can edit all three completed vectors. Drag the third tip past the other rows’ extents to grow the grid, then back inward to shrink it. See [snapping](#snapping) for how to change rank. This mode works for row and column views and is saved in shared links. Switch it off to compare against the fixed grid.

The recorder scrubs the playground's time slider at 60 fps. Adjust the [timing and rows](src/rowSpan.ts) in the app to change both playback and capture.

```sh
FILM_WIDTH=3840 FILM_FAST=1 npm run film -- --take row-span --format square --output media/diagonal-rows
```

### Three rows, one line

Select **Examples → Three rows, one line** or [open the local animation](http://127.0.0.1:4397/work/linear-algebra/#row-collapse). The second and third rows lose their shared perpendicular component together and end at −½ and ½ of the first row. The displayed rectangle narrows continuously. The span remains two-dimensional until the tips reach the line. Pause and select **Explore matrix** to edit the rows at the current time.

```sh
FILM_WIDTH=1080 npm run film -- --take row-collapse --format square --output media/three-rows
```

### Rows to columns

Select **Examples → Rows to columns** or [open the 32-second animation](http://127.0.0.1:4397/work/linear-algebra/#matrix-action). After the three rows appear, the red line shows the null space. The dot products with x = (2, 1, −1) give the coordinates of Ax. Watch the second plot build the same result from the columns as 2c₁ + c₂ − c₃.

At 26 seconds the first entry of row 3 changes. It is also the third entry of column 1. Both spans grow from planes to all of 3D space, then return to planes when that entry is restored. Choose **Explore matrix** to try the edit yourself. The editor keeps the current input and matrix, including partially drawn rows. It shows the row view until the second plot finishes sliding in, then both. It always computes the full Ax for the current input.

With the local website running, record either layout from the same time slider.

```sh
FILM_WIDTH=1080 FILM_FAST=1 npm run film -- --take matrix-action --format square --output media/matrix-action
FILM_WIDTH=1080 FILM_FAST=1 npm run film -- --take matrix-action --format phone --output media/matrix-action
```

### Drag one column to change the rank

Run `FILM_WIDTH=3840 FILM_FAST=1 npm run film -- --take column-drag --format square --output media/column-drag` to capture a silent 12-second loop. Use `FILM_WIDTH=960` for a quick preview.

To try it by hand, open **Examples → Collapse to a line**, choose **View → Matrix only** and turn on **Auto rotate**. Drag the tip of c₃ away from the other columns, release it, then drag it back onto the line. The [recording script](recording/column-drag.mjs) uses those same controls and speeds up the browser clock to fit one orbit. It checks the rank during playback. Pass `--still` times in chronological order for this take.

### A circle collapses to a line

The 12-second `orbit-image` loop uses the same full plane as a fixed reference. A unit circle is mapped onto two perpendicular directions in the plane. As the second direction shrinks to zero, the output becomes a line segment. The dot keeps moving along it before the circle returns. Open **Examples → A circle collapses to a line**. The blue grid stays fixed as a reference. At [six seconds](https://eugenbarbulescu.com/work/linear-algebra/#orbit-image?t=6) choose Explore matrix. The editor shows the actual rank one column space. Open both plots and change a column to see the image of the input circle update.

**View → Trace circle** works with any two component input. It traces the circle through x and recomputes each output point as Ax. The same [motions](src/motions.ts) drive the player and recordings of stretching, shearing, dot products, projection, cancellation, null space, tilt and basis addition. The [lesson catalog](src/lessons.ts) maps each URL and take name to its duration and editor state.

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

### Script a take

The basis take scrubs **Follow the weighted sum**. Its five draw amounts in [basisAt](src/motions.ts) control the two columns, two weighted steps and the result. The demo camera and panel timing live in [the recording timeline](recording/timeline.ts). This take uses the existing fullscreen layout so the browser's own screen dimensions cannot override the requested aspect ratio.

For the fullscreen take, the column camera uses `sceneScale: 0.76` to pull the plane, axes and vectors back together. The labels keep their original size. The plane and floor grid fade gradually toward the corners. The fade reaches the corners of the viewport in all three formats. Arrows and labels stay outside the fade mask. The camera’s `rightAngle` controls the marker opacity, `labelOffsets` positions labels relative to arrow tips in em, and `support` on the frame fades the construction during the reveal. Omit those options and `sceneScale` for the interactive page’s default framing and automatic label placement.

The interactive and recorded 3D plots share [one perspective camera](src/projection.ts). It projects the grid, plane, coordinate axes and vectors. The same projection maps a drag back to world coordinates. [DepthAxes](src/DepthAxes.tsx) clips the dashed portions of the axes to the plane. The older study takes now use this renderer too, so rerendering them can change the appearance of the original experiments.

The default 12-second take moves the camera, closes the matrix editor, reveals the row view, moves the divider, changes the input and drags the second column. The other [presets](src/presets.ts) use a shared input sweep until you give them their own choreography.

- `recording(t, name)` returns [playground state](src/playback.ts) at time `t` in seconds. Use `move(from, to, ease(t, 2, 4))` for smooth movement between seconds 2 and 4.
- Set `frame.x` for the input or `frame.a = drag(preset.a, 'column', 1, [0, 1, -0.5], amount)` for the second column of the 3D example. Row and column indices start at zero. The playground calculates Ax, rank and subspaces.
- Set `plot` to `Rows`, `Columns` or `Both`. The real divider uses `ratio` as the first panel's percentage. `swapped` reverses the order. The playground chooses horizontal or stacked panels from the viewport. To slide the first pane into an equal split, increase `firstPaneProgress` from 0 to 1 with both plots mounted.
- Set `panel` to `editor`, `view`, `examples`, `settings` or `null`. Use `controlsOpen` for the whole drawer. Set each camera's angle and tilt in radians, plus zoom. Keep `range` constant during a drag to avoid reframing.

[The recorder](recording/render.mjs) opens the website in a separate local Chromium session and hides Astro's developer toolbar. The column drag and all interactive lessons use browser input. The demo and plane studies drive the existing React component through its development-only state hook, disable automatic motion and capture each frame at the requested time. The interactive page retains its normal behavior. Its 3D labels remember their previous positions, so an isolated still may place a label differently from continuous playback.
