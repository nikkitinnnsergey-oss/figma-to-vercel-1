const HEIC_EXTENSION = /\.(heic|heif)$/i

export function isHeicFile(file: File) {
  return /image\/hei[cf]/i.test(file.type) || HEIC_EXTENSION.test(file.name)
}

export function isSupportedImageFile(file: File) {
  return file.type.startsWith("image/") || isHeicFile(file)
}

/**
 * Converts HEIC/HEIF to JPEG in the browser so previews and stored files work
 * consistently across browsers. JPEG/JPG/PNG/WEBP are returned unchanged.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  if (!isHeicFile(file)) return file

  const heic2any = (await import("heic2any")).default
  const result = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 })
  const converted = Array.isArray(result) ? result[0] : result
  const basename = HEIC_EXTENSION.test(file.name)
    ? file.name.replace(HEIC_EXTENSION, ".jpg")
    : `${file.name}.jpg`

  return new File([converted], basename, {
    type: "image/jpeg",
    lastModified: file.lastModified,
  })
}
