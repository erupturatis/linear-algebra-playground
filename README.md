# Linear Algebra Playground

Explore how a matrix maps an input vector to an output. Drag a row or column in the plots, edit a matrix entry, or load one of the 16 examples. Select **Identical columns** and move either label to see why a nonzero input can map to zero.

[Open the interactive playground](https://eugenbarbulescu.com/work/linear-algebra/)

## Run locally

Use Node 22.18+ or Node 24. Install with `npm ci`, then use `npm run dev` for the standalone demo. The terminal prints the local address.

- `npm test` runs the math and editing tests.
- `npm run check` checks the TypeScript source.
- `npm run build` checks the code and writes one file at `dist/index.html`. Copy the HTML file anywhere and open it directly in a modern browser. It contains the app, fonts and styles. Rebuild to include later edits.

## Controls

**Matrix** edits values and dimensions. Drag a vector tip to change it, or drag an axis handle to isolate one coordinate. Hold Shift to bypass snapping. Drag the background to rotate a 3D view. Press C to hide or show the top controls. Cmd/Ctrl+Z undoes one edit or drag. Add Shift to redo.

For a clean orbit, choose **Examples → A plane in 3D**, then **View → Plane only**. This focuses the 3D plot and hides the vectors and labels. Drag to turn it, or let it rotate at 16° per second. When both plots are 3D, they turn at 5° per second and pause together while you interact with either plot. Reduced motion keeps the camera still until you drag. Select **Plane only** again to restore the vectors, or choose **Both** to restore both plots.

On phones, tap **Matrix**, **Examples** or **View** at the bottom to open the corresponding panel. The divider still works. Tap in fullscreen to bring the controls back.

On a hosted playground, **Share** copies a link with the matrix, input, visible plots, layout and cameras in the URL fragment. Anyone with the link can see these values. The shared scene opens paused. Choose **View → Auto rotate** to resume. Links copied on localhost only work on a computer serving the playground at that address.

Run `node tests/orbit-browser.mjs` with the standalone demo on port 5173 and Chrome installed to check paired rotation and pauses.

Run `node tests/layout-browser.mjs` with the local Astro site running to test the toolbar across breakpoints, share and restore a view, and check touch interaction.

## Website integration

The demo uses `src/main.tsx`. The Astro site imports the public package entry `linear-algebra-playground` through a local npm link. Keep the default export and optional backHref prop stable. The website passes `backHref="/work/"` and supplies the theme. The demo has its own theme in `demo/theme.css`. The website does not need the demo server or the HTML export to run.

Keep local recordings and source footage under `media/`. This folder is ignored by Git and excluded from both builds. Back it up separately.

## Record the website playground

Run these commands from this repository. Keep the website development server running in one terminal. Skip the first command if [the local playground](http://127.0.0.1:4397/work/linear-algebra/) is already running.

```sh
npm --prefix ../personal-website run dev
```

Run `npm run film -- --take plane-full --format square` to capture the same **Plane only** view. The recorder samples the live camera at exact timestamps and hides the controls. With the local site running, `node tests/plane-browser.mjs` compares the opening frame against the view reached through the controls at phone, square and desktop sizes. It also checks rotation, dragging and zoom.

### Build the row space

Select **Examples → Build the row space** or [open the local animation](http://127.0.0.1:4397/work/linear-algebra/#row-span). The first two rows span a plane. The third is their sum, so it adds no dimension. Pause or replay the animation, scrub to any time, or choose **Explore matrix** to edit the final rows. Press C to toggle the controls and Escape to leave the animation.

The five-second animation uses **View → Follow vectors** and a fixed camera looking from (1, 1, 1) toward the origin. The rows give the plane its tilt. The first row draws a line through the origin. As the second row grows, a rectangular grid opens along that line. Its edges touch the outermost tips in each grid direction. The third row is r₁ + r₂, so it ends on the same edge as r₂ without expanding the rectangle. The rank stays at two. The grid shows a finite part of the infinite plane.

**Explore matrix** opens all three rows with **Follow vectors** active. Drag the third tip past the other rows’ extents to grow the grid, then back inward to shrink it. Direct dragging of three coplanar vectors stays on their plane. Drag near a shaft to snap parallel to it, or hold Shift to skip snapping. Use the axis handles or edit the entries to change rank. With only two vectors, dragging either tip can tilt the plane itself. This mode works for row and column views and is saved in shared links. Switch it off to compare against the fixed grid.

The recorder scrubs the playground's time slider at 60 fps. Adjust the [timing and rows](src/rowSpan.ts) in the app to change both playback and capture.

```sh
FILM_WIDTH=3840 FILM_FAST=1 npm run film -- --take row-span --format square --output media/diagonal-rows
```

### Rows to columns

Select **Examples → Rows to columns** or [open the 32-second animation](http://127.0.0.1:4397/work/linear-algebra/#matrix-action). After the three rows appear, the red line shows the null space. The dot products with x = (2, 1, −1) give the coordinates of Ax. Watch the second plot build the same result from the columns as 2c₁ + c₂ − c₃.

At 26 seconds the first entry of row 3 changes. It is also the third entry of column 1. Both spans grow from planes to all of 3D space, then return to planes when that entry is restored. Choose **Explore matrix** to try the edit yourself. During the initial row construction, the editor opens the completed example.

With the local website running, record either layout from the same time slider.

```sh
FILM_WIDTH=1080 FILM_FAST=1 npm run film -- --take matrix-action --format square --output media/matrix-action
FILM_WIDTH=1080 FILM_FAST=1 npm run film -- --take matrix-action --format phone --output media/matrix-action
```

### Drag one column to change the rank

Run `FILM_WIDTH=3840 FILM_FAST=1 npm run film -- --take column-drag --format square --output media/column-drag` to capture a silent 12-second loop. Use `FILM_WIDTH=960` for a quick preview.

To try it by hand, open **Examples → Collapse to a line**, choose **View → Matrix only** and turn on **Auto rotate**. Drag the tip of c₃ away from the other columns, release it, then drag it back onto the line. The [recording script](recording/column-drag.mjs) uses those same controls and speeds up the browser clock to fit one orbit. It checks the rank during playback. Pass `--still` times in chronological order for this take.

### A circle collapses to a line

The 12-second `orbit-image` loop uses the same full plane as a fixed reference. A unit circle is mapped onto two perpendicular directions in the plane. As the second direction shrinks to zero, the output becomes a line segment. The dot keeps moving along it before the circle returns. The recorder draws the mint trail and white radius using the same 3D projection as the playground. These annotations only appear in the video.

```sh
FILM_WIDTH=3840 npm run film -- --take orbit-image --format square --output media/orbit-image
npm run film -- --take orbit-image --format phone --output media/orbit-image
```

### Other takes

In a second terminal run `npm run film -- --take basis --output media/renders/depth` for the **fullscreen 3D column basis**. The first two arrows are the columns of the existing **A plane in 3D** example. Their weighted steps appear head to tail, then the solid output vector grows from the origin. The camera turns toward the edge of the plane while the resultant stays still. At 5.2 seconds the red left null space and the white resultant form a visible right angle. At 7.15 seconds the camera settles and the resultant traces an ellipse in the plane.

Run `npm run film` for the 12-second version with the editor and both plots. Either command produces all three formats. Use `--format phone`, `--format square` or `--format desktop` for a single layout.

| Format | Default pixels | Fullscreen · 10 s | With controls · 12 s |
| --- | --- | --- | --- |
| phone | 2160 × 3840 | [Basis](media/renders/depth/column-basis-3d-phone-2160p.mp4) | [Playground](media/renders/a-plane-in-3d-phone-2160p.mp4) |
| square | 2160 × 2160 | [Basis](media/renders/depth/column-basis-3d-square-2160p.mp4) | [Playground](media/renders/a-plane-in-3d-square-2160p.mp4) |
| desktop | 3840 × 2160 | [Basis](media/renders/depth/column-basis-3d-desktop-2160p.mp4) | [Playground](media/renders/a-plane-in-3d-desktop-2160p.mp4) |

Use Node 24, FFmpeg with libx264 and Chromium. On a new machine install both repositories' dependencies and run `npx playwright-core install chromium` here. Videos are silent H.264 MP4s at 60 fps. Chromium draws the SVGs at the target resolution. The default `--quality uhd` doubles the width and height of `--quality hd` and uses CRF 10 instead of 13. UHD files have a `-2160p` suffix. Completed files replace prior renders of the same name in `media/renders/`. Use `--output media/renders/take-02` to keep another take.

For faster previews, save selected PNGs or try a different preset with controls.

```sh
npm run film -- --take basis --quality hd --still 0,1.4,2.9,4,7,10 --output media/renders/check
npm run film -- --format phone --example "Project onto a plane"
```

### Script a take

Edit [recording/timeline.ts](recording/timeline.ts). The fullscreen sequence uses `basisRecording(t)`. Its five draw amounts control the original SVG arrows through the playground's `matrix-add` keyframes. The recorder pauses each animation and sets its progress from the frame number. This take uses the existing fullscreen layout so the browser's own screen dimensions cannot override the requested aspect ratio.

For the fullscreen take, the column camera uses `sceneScale: 0.76` to pull the plane, axes and vectors back together. The labels keep their original size. The plane and floor grid fade gradually toward the corners. The fade reaches the corners of the viewport in all three formats. Arrows and labels stay outside the fade mask. The camera’s `rightAngle` controls the marker opacity, `labelOffsets` positions labels relative to arrow tips in em, and `support` on the frame fades the construction during the reveal. Omit those options and `sceneScale` for the interactive page’s default framing and automatic label placement.

The interactive and recorded 3D plots share [one perspective camera](src/projection.ts). It projects the grid, plane, coordinate axes and vectors. The same projection maps a drag back to world coordinates. [DepthAxes](src/DepthAxes.tsx) clips the dashed portions of the axes to the plane. The older study takes now use this renderer too, so rerendering them can change the appearance of the original experiments.

The default 12-second take moves the camera, closes the matrix editor, reveals the row view, moves the divider, changes the input and drags the second column. The other [presets](src/presets.ts) use a shared input sweep until you give them their own choreography.

- `recording(t, name)` returns [playground state](src/playback.ts) at time `t` in seconds. Use `move(from, to, ease(t, 2, 4))` for smooth movement between seconds 2 and 4.
- Set `frame.x` for the input or `frame.a = drag(preset.a, 'column', 1, [0, 1, -0.5], amount)` for the second column of the 3D example. Row and column indices start at zero. The playground calculates Ax, rank and subspaces.
- Set `plot` to `Rows`, `Columns` or `Both`. The real divider uses `ratio` as the first panel's percentage. `swapped` reverses the order. The website chooses horizontal or stacked panels. To slide the first pane into an equal split, increase `firstPaneProgress` from 0 to 1 with both plots mounted.
- Set `panel` to `editor`, `view`, `examples`, `settings` or `null`. Use `controlsOpen` for the whole drawer. Set each camera's angle and tilt in radians, plus zoom. Keep `range` constant during a drag to avoid reframing.

[The recorder](recording/render.mjs) opens the website in a separate local Chromium session and hides Astro's developer toolbar. The column drag and both row space animations use browser input. The other takes drive the existing React component through its development-only state hook, disable automatic motion and capture each frame at the requested time. The interactive page retains its normal behavior. Its 3D labels remember their previous positions, so an isolated still may place a label differently from continuous playback.
