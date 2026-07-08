import { type NextRequest, NextResponse } from "next/server"
import { get } from "@vercel/blob"
import sharp from "sharp"

export const runtime = "nodejs"

// Allowed thumbnail widths. Requests are snapped to one of these so we don't
// generate an unbounded number of variants (keeps the CDN cache effective).
const ALLOWED_WIDTHS = [200, 400, 800, 1200]

function snapWidth(raw: string | null): number | null {
  if (!raw) return null
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n <= 0) return null
  return ALLOWED_WIDTHS.find((w) => w >= n) ?? ALLOWED_WIDTHS[ALLOWED_WIDTHS.length - 1]
}

// Public proxy for private-store blobs. The graffiti archive images are meant to
// be viewable by everyone, so this route intentionally has no auth check.
export async function GET(request: NextRequest) {
  try {
    const pathname = request.nextUrl.searchParams.get("pathname")
    const asDownload = request.nextUrl.searchParams.get("download") === "1"
    // `w` requests a resized thumbnail. Grid/list views use this so the browser
    // never has to decode full-resolution originals (which caused OOM crashes).
    const width = asDownload ? null : snapWidth(request.nextUrl.searchParams.get("w"))
    if (!pathname) {
      return NextResponse.json({ error: "Missing pathname" }, { status: 400 })
    }

    // Resized variants get their own ETag so the browser cache never mixes a
    // thumbnail up with the original.
    const clientETag = request.headers.get("if-none-match") ?? undefined
    const variantSuffix = width ? `-w${width}` : ""

    const result = await get(pathname, {
      access: "private",
      // For resized variants we compare against the variant ETag ourselves.
      ifNoneMatch: width ? undefined : clientETag,
    })

    if (!result) {
      return new NextResponse("Not found", { status: 404 })
    }

    if (!width && result.statusCode === 304) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: result.blob.etag,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      })
    }

    // Non-resized path: stream the original straight through (fast, no buffering).
    if (!width) {
      const headers: Record<string, string> = {
        "Content-Type": result.blob.contentType ?? "application/octet-stream",
        ETag: result.blob.etag,
        "Cache-Control": "public, max-age=31536000, immutable",
      }
      if (asDownload) {
        const base = pathname.split("/").pop() || "file"
        const filename = base.replace(/^\d+-/, "")
        headers["Content-Disposition"] = `attachment; filename="${encodeURIComponent(filename)}"`
      }
      return new NextResponse(result.stream, { headers })
    }

    // Resized path: only images can be transformed; anything else falls back.
    const isImage = result.blob.contentType?.startsWith("image/")
    const variantETag = `"${result.blob.etag.replace(/"/g, "")}${variantSuffix}"`
    if (isImage && clientETag === variantETag) {
      return new NextResponse(null, {
        status: 304,
        headers: { ETag: variantETag, "Cache-Control": "public, max-age=31536000, immutable" },
      })
    }

    if (!isImage) {
      return new NextResponse(result.stream, {
        headers: {
          "Content-Type": result.blob.contentType ?? "application/octet-stream",
          ETag: result.blob.etag,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      })
    }

    const input = Buffer.from(await new Response(result.stream).arrayBuffer())
    const resized = await sharp(input)
      .rotate() // respect EXIF orientation
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer()

    return new NextResponse(new Uint8Array(resized), {
      headers: {
        "Content-Type": "image/webp",
        ETag: variantETag,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    })
  } catch (error) {
    console.error("[v0] Error serving file:", error)
    return NextResponse.json({ error: "Failed to serve file" }, { status: 500 })
  }
}
