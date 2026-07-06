import { NextResponse } from "next/server"
import { purgeExpiredArchive } from "@/lib/archive"

// Runs daily via Vercel Cron (see vercel.json). Permanently deletes archived
// items (and their blobs) that are older than the 14-day retention window.
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  // When CRON_SECRET is set, Vercel Cron sends it as a Bearer token. Reject
  // any request that doesn't match, so the endpoint can't be triggered openly.
  const secret = process.env.CRON_SECRET
  if (secret) {
    const auth = request.headers.get("authorization")
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
  }

  try {
    const purged = await purgeExpiredArchive()
    return NextResponse.json({ ok: true, purged })
  } catch (error) {
    console.log("[v0] purge-archive cron failed:", error instanceof Error ? error.message : error)
    return NextResponse.json({ ok: false, error: "purge failed" }, { status: 500 })
  }
}
