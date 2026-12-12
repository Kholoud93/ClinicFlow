/**
 * Prepares a signature or stamp photo for the prescription pad: shrinks it to at most
 * `max` px on its longer side and, when it was photographed or scanned on a solid
 * background (paper, a dark table), makes that background transparent so only the ink
 * stays. Images that are already transparent keep their own edges.
 */
export async function stampDataUrl(file: File, max: number): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = url
    })
    const scale = Math.min(1, max / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Canvas is not available')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    clearBackground(context, canvas.width, canvas.height)
    const webp = canvas.toDataURL('image/webp', 0.9)
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * How far (largest channel difference) a pixel is from the background: up to NOISE it is
 * background (paper grain, JPEG noise); from INK on it is solid ink; between, it fades.
 */
const NOISE = 25
const INK = 110

function clearBackground(context: CanvasRenderingContext2D, width: number, height: number) {
  const frame = context.getImageData(0, 0, width, height)
  const pixels = frame.data
  // The background is read from the four corners; a stamp never reaches them.
  const corners = [0, width - 1, (height - 1) * width, height * width - 1]
  let red = 0
  let green = 0
  let blue = 0
  for (const index of corners) {
    const at = index * 4
    if (pixels[at + 3] < 200) return // already transparent: nothing to clear
    red += pixels[at]
    green += pixels[at + 1]
    blue += pixels[at + 2]
  }
  red /= 4
  green /= 4
  blue /= 4
  const background = [red, green, blue]
  for (let at = 0; at < pixels.length; at += 4) {
    const distance = Math.max(...background.map((value, channel) => Math.abs(pixels[at + channel] - value)))
    if (distance <= NOISE) {
      pixels[at + 3] = 0
      continue
    }
    // Edge pixels are ink mixed with the background. Take the background back out, so the
    // edge keeps the ink's colour and only fades, instead of leaving a dark (or pale) outline.
    const strength = Math.min(1, distance / INK)
    for (let channel = 0; channel < 3; channel += 1) {
      const value = background[channel] + (pixels[at + channel] - background[channel]) / strength
      pixels[at + channel] = Math.max(0, Math.min(255, Math.round(value)))
    }
    pixels[at + 3] = Math.round(pixels[at + 3] * Math.min(1, (distance - NOISE) / (INK - NOISE)))
  }
  context.putImageData(frame, 0, 0)
}
