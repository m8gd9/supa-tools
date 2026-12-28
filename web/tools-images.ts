export type PhotoType = 'png' | 'jpeg' | 'webp'
export type Asset = { name: string; blob: Blob }

export function validSize(w: number, h: number) {
  return Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && w <= 16384 && h <= 16384 && w * h <= 32_000_000
}

export async function openImage(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 32 * 1024 ** 2) throw new RangeError()
  const image = await createImageBitmap(file)
  if (!validSize(image.width, image.height)) {
    image.close()
    throw new RangeError()
  }
  return image
}

export async function render(image: ImageBitmap, width: number, height: number, type: PhotoType,
                             quality = 85, bits = 8, fit = false) {
  if (!validSize(width, height)) throw new RangeError()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error()
  if (type === 'jpeg') {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
  }
  ctx.imageSmoothingQuality = 'high'
  const scale = Math.min(width / image.width, height / image.height)
  const w = fit ? Math.round(image.width * scale) || 1 : width
  const h = fit ? Math.round(image.height * scale) || 1 : height
  ctx.drawImage(image, Math.floor((width - w) / 2), Math.floor((height - h) / 2), w, h)
  // Canvas ignores quality for PNG. Optional RGB quantisation reduces colour entropy; keep alpha intact.
  if (type === 'png' && bits < 8) {
    const levels = 2 ** bits - 1
    const lut = Uint8Array.from({ length: 256 }, (_, x) => Math.round(Math.round(x * levels / 255) * 255 / levels))
    const pixels = ctx.getImageData(0, 0, width, height)
    for (let i = 0; i < pixels.data.length; i++) {
      if (i % 4 !== 3) pixels.data[i] = lut[pixels.data[i]]
    }
    ctx.putImageData(pixels, 0, 0)
  }
  const mime = 'image/' + type
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      canvas.width = 0
      canvas.height = 0
      if (blob?.type === mime) resolve(blob)
      else reject(new Error())
    }, mime, quality / 100)
  })
}

export function ico(entries: { size: number; blob: Blob }[]) {
  const header = new DataView(new ArrayBuffer(6 + entries.length * 16))
  header.setUint16(2, 1, true)
  header.setUint16(4, entries.length, true)
  let offset = header.byteLength
  entries.forEach(({ size, blob }, index) => {
    const i = 6 + index * 16
    header.setUint8(i, size)
    header.setUint8(i + 1, size)
    header.setUint16(i + 4, 1, true)
    header.setUint16(i + 6, 32, true)
    header.setUint32(i + 8, blob.size, true)
    header.setUint32(i + 12, offset, true)
    offset += blob.size
  })
  return new Blob([header.buffer, ...entries.map(entry => entry.blob)], { type: 'image/x-icon' })
}

export async function favicons(image: ImageBitmap): Promise<Asset[]> {
  const icons = await Promise.all([16, 32, 48, 180, 192, 512].map(async size => ({
    name: size === 180 ? 'apple-touch-icon.png' : `favicon-${size}x${size}.png`,
    size, blob: await render(image, size, size, 'png', 100, 8, true),
  })))
  return [{ name: 'favicon.ico', blob: ico(icons.slice(0, 3)) }, ...icons]
}
