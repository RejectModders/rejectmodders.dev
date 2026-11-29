/**
 * Paint's bucket: recolours the connected patch around one pixel. Pixels
 * within `tolerance` of that colour count, which takes in smoothed edges.
 */
export function floodFill(pixels: Uint8ClampedArray, width: number, height: number, x: number, y: number, colour: [number, number, number], tolerance = 48) {
  const start = (y * width + x) * 4
  const from = [pixels[start], pixels[start + 1], pixels[start + 2]]
  const matches = (at: number) => from.every((v, i) => Math.abs(pixels[at + i] - v) <= tolerance)
  const seen = new Uint8Array(width * height)
  const queue = [y * width + x]
  seen[queue[0]] = 1
  while (queue.length) {
    const at = queue.pop()!
    const p = at * 4
    if (!matches(p)) continue
    pixels[p] = colour[0]
    pixels[p + 1] = colour[1]
    pixels[p + 2] = colour[2]
    pixels[p + 3] = 255
    const column = at % width
    for (const next of [column > 0 ? at - 1 : -1, column < width - 1 ? at + 1 : -1, at - width, at + width]) {
      if (next >= 0 && next < seen.length && !seen[next]) {
        seen[next] = 1
        queue.push(next)
      }
    }
  }
}
