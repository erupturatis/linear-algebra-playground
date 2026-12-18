// Test the same projection used by the interactive scene, with the actual
// preset and fitted world range. No recording-time SVG adjustments.
import { plotRange, spaces } from '../src/math.ts'
import { examples } from '../src/presets.ts'
import { homeView, projection3D } from '../src/projection.ts'
import { planeFrame, type Orbit } from './plane.ts'

export function depthGeometry(take: Orbit, t: number) {
  const frame = planeFrame(take, t)
  const { a, x } = examples.find((e) => e.name === frame.example)!
  const { basis, complement } = spaces(a).sides[1]
  const camera = { ...homeView, ...frame.cameras![1] }
  const view = projection3D(camera, 0.395 / plotRange(a, x), 1)
  return {
    ...view.panel(basis),
    axes: view.axes(complement[0]),
    floor: view.floor(1, 1),
  }
}
