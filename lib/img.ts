// Build a thumbnail URL for grid/list views. Our images are served through the
// /api/file proxy; appending `w` makes the server return a small resized WebP so
// the browser never decodes multi-megapixel originals (which caused OOM crashes
// when many photos were shown at once). Non-proxied or empty URLs pass through.
export function thumb(url: string | null | undefined, width: 200 | 400 | 800 | 1200): string {
  if (!url) return "/placeholder.svg"
  if (!url.startsWith("/api/file")) return url
  const sep = url.includes("?") ? "&" : "?"
  return `${url}${sep}w=${width}`
}
