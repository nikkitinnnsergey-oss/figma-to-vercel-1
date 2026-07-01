import { type NextRequest, NextResponse } from "next/server"
import { get } from "@vercel/blob"

// Public proxy for private-store blobs. The graffiti archive images are meant to
// be viewable by everyone, so this route intentionally has no auth check.
export async function GET(request: NextRequest) {
  try {
    const pathname = request.nextUrl.searchParams.get("pathname")
    const asDownload = request.nextUrl.searchParams.get("download") === "1"
    if (!pathname) {
      return NextResponse.json({ error: "Missing pathname" }, { status: 400 })
    }

    const result = await get(pathname, {
      access: "private",
      ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
    })

    if (!result) {
      return new NextResponse("Not found", { status: 404 })
    }

    if (result.statusCode === 304) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: result.blob.etag,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      })
    }

    const headers: Record<string, string> = {
      "Content-Type": result.blob.contentType,
      ETag: result.blob.etag,
      "Cache-Control": "public, max-age=31536000, immutable",
    }

    if (asDownload) {
      // Derive a clean, original-looking filename from the stored pathname.
      const base = pathname.split("/").pop() || "file"
      const filename = base.replace(/^\d+-/, "")
      headers["Content-Disposition"] = `attachment; filename="${encodeURIComponent(filename)}"`
    }

    return new NextResponse(result.stream, { headers })
  } catch (error) {
    console.error("[v0] Error serving file:", error)
    return NextResponse.json({ error: "Failed to serve file" }, { status: 500 })
  }
}
