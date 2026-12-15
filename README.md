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

## Website integration

The demo uses `src/main.tsx`. The Astro site imports the public package entry `linear-algebra-playground` through a local npm link. Keep the default export and optional backHref prop stable. The website passes `backHref="/work/"` and supplies the theme. The demo has its own theme in `demo/theme.css`. The website does not need the demo server or the HTML export to run.

Keep local recordings and source footage under `media/`. This folder is ignored by Git and excluded from both builds. Back it up separately.

## Record the website playground

Run these commands from this repository. Keep the website development server running in one terminal. Skip the first command if [the local playground](http://127.0.0.1:4397/work/linear-algebra/) is already running.

```sh
npm --prefix ../personal-website run dev
```

In a second terminal run `npm run film -- --take basis --output media/renders/pulled-back` for the **fullscreen 3D column basis**. The first two arrows are the columns of the existing **A plane in 3D** example. Their weighted steps appear head to tail, then the solid output vector grows from the origin. After 4.1 seconds the two weights start changing and the tip traces an ellipse in the plane.

Run `npm run film` for the 12-second version with the editor and both plots. Either command produces all three formats. Use `--format phone`, `--format square` or `--format desktop` for a single layout.

| Format | Default pixels | Fullscreen · 10 s | With controls · 12 s |
| --- | --- | --- | --- |
| phone | 2160 × 3840 | [Basis](media/renders/balanced/column-basis-3d-phone-2160p.mp4) | [Playground](media/renders/a-plane-in-3d-phone-2160p.mp4) |
| square | 2160 × 2160 | [Basis](media/renders/balanced/column-basis-3d-square-2160p.mp4) | [Playground](media/renders/a-plane-in-3d-square-2160p.mp4) |
| desktop | 3840 × 2160 | [Basis](media/renders/balanced/column-basis-3d-desktop-2160p.mp4) | [Playground](media/renders/a-plane-in-3d-desktop-2160p.mp4) |

Use Node 24, FFmpeg with libx264 and Chromium. On a new machine install both repositories' dependencies and run `npx playwright-core install chromium` here. Videos are silent H.264 MP4s at 60 fps. Chromium draws the SVGs at the target resolution. The default `--quality uhd` doubles the width and height of `--quality hd` and uses CRF 10 instead of 13. UHD files have a `-2160p` suffix. Completed files replace prior renders of the same name in `media/renders/`. Use `--output media/renders/take-02` to keep another take.

For faster previews, save selected PNGs or try a different preset with controls.

```sh
npm run film -- --take basis --quality hd --still 0,1.4,2.9,4,7,10 --output media/renders/check
npm run film -- --format phone --example "Project onto a plane"
```

### Script a take

Edit [recording/timeline.ts](recording/timeline.ts). The fullscreen sequence uses `basisRecording(t)`. Its five draw amounts control the original SVG arrows through the playground's `matrix-add` keyframes. The recorder pauses each animation and sets its progress from the frame number. This take uses the existing fullscreen layout so the browser's own screen dimensions cannot override the requested aspect ratio.

For the fullscreen take, the column camera uses `sceneScale: 0.76` to pull the plane, axes and vectors back together. The labels keep their original size. The plane and floor grid fade gradually toward the corners. The fade radius follows the plane size across all three formats. Arrows and labels stay outside the fade mask. Omit `sceneScale` for the interactive page’s default framing.

The default 12-second take moves the camera, closes the matrix editor, reveals the row view, moves the divider, changes the input and drags the second column. The other [presets](src/presets.ts) use a shared input sweep until you give them their own choreography.

- `recording(t, name)` returns [playground state](src/playback.ts) at time `t` in seconds. Use `move(from, to, ease(t, 2, 4))` for smooth movement between seconds 2 and 4.
- Set `frame.x` for the input or `frame.a = drag(preset.a, 'column', 1, [0, 1, -0.5], amount)` for the second column of the 3D example. Row and column indices start at zero. The playground calculates Ax, rank and subspaces.
- Set `plot` to `Rows`, `Columns` or `Both`. The real divider uses `ratio` as the first panel's percentage. `swapped` reverses the order. The website chooses horizontal or stacked panels. To slide the first pane into an equal split, increase `firstPaneProgress` from 0 to 1 with both plots mounted.
- Set `panel` to `editor`, `view`, `examples`, `settings` or `null`. Use `controlsOpen` for the whole drawer. Set each camera's angle and tilt in radians, plus zoom. Keep `range` constant during a drag to avoid reframing.

[The recorder](recording/render.mjs) opens the website in a separate local Chromium session and drives the existing React component through its development-only state hook. It hides Astro's developer toolbar, disables automatic motion and captures each frame at the requested time. The interactive page retains its normal behavior. Its 3D labels remember their previous positions, so an isolated still may place a label differently from continuous playback.
