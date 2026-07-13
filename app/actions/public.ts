"use server"

import { db } from "@/lib/db"
import { pieces, videos, submissions, crews, artists, eras } from "@/lib/db/schema"
import { desc, eq, and, or, inArray, sql } from "drizzle-orm"
import { del } from "@vercel/blob"
import { randomUUID } from "crypto"
import { ensureUploadSession, getUploadSession } from "@/lib/upload-session"
import { PIECES, VIDEOS, splitArtists, type Piece, type Video } from "@/lib/pieces-data"

// ---- Public reads (published content) ----
export async function getPieces() {
  return db.select().from(pieces).orderBy(desc(pieces.createdAt))
}

export async function getEras() {
  return db.select().from(eras).orderBy(eras.sortOrder)
}

export async function getVideos() {
  return db.select().from(videos).orderBy(desc(videos.createdAt))
}

// Mapped into the shape the UI components expect, with seed fallback while empty.
export async function getGalleryItems(): Promise<Piece[]> {
  const rows = await getPieces()
  if (rows.length === 0) return PIECES
  return rows.map((p) => ({
    id: String(p.id),
    title: p.title,
    artist: p.artist,
    crew: p.crew ?? "—",
    crew2: p.crew2 ?? undefined,
    year: p.year ?? 0,
    location: p.location ?? "",
    type: p.type,
    image: p.imageUrl,
    inSlideshow: p.inSlideshow,
  }))
}

// Only crews actually tagged on published pieces — no curated/hardcoded list.
export async function getCrewNames(): Promise<string[]> {
  const [fromPieces, fromPieces2] = await Promise.all([
    db.selectDistinct({ name: pieces.crew }).from(pieces),
    db.selectDistinct({ name: pieces.crew2 }).from(pieces),
  ])
  const set = new Set<string>()
  // The crew field is comma-joined (aligned with artists) — split into individual names.
  fromPieces.forEach((p) => splitArtists(p.name).forEach((name) => set.add(name)))
  fromPieces2.forEach((p) => p.name && p.name !== "—" && set.add(p.name))
  return Array.from(set).sort((a, b) => a.localeCompare(b, "ru"))
}

// Union of the curated artists table + artists on published pieces.
export async function getArtistNames(): Promise<string[]> {
  const [curated, fromPieces] = await Promise.all([
    db.select({ name: artists.name }).from(artists),
    db.selectDistinct({ name: pieces.artist }).from(pieces),
  ])
  const set = new Set<string>()
  curated.forEach((a) => a.name && set.add(a.name))
  // A piece may list several artists in one comma-separated field — count each.
  fromPieces.forEach((p) => splitArtists(p.name).forEach((name) => set.add(name)))
  return Array.from(set).sort((a, b) => a.localeCompare(b, "ru"))
}

export async function getVideoItems(): Promise<Video[]> {
  const rows = await getVideos()
  if (rows.length === 0) return VIDEOS
  return rows.map((v) => ({
    id: String(v.id),
    title: v.title,
    author: v.author,
    year: v.year ?? 0,
    platform: v.platform,
    url: v.url,
    thumbnail: v.thumbnail ?? "/placeholder.svg",
  }))
}

// ---- Public write: submit material for moderation ----
// The file is uploaded directly from the browser to Blob (client upload),
// so here we only receive the already-stored pathname + EXIF meta + fields.
// This keeps the Server Action payload tiny and avoids the 1MB body limit.
export type SubmissionInput = {
  kind: "photo" | "video"
  title?: string
  artist?: string
  crew?: string
  crew2?: string
  year?: string
  type?: string
  location?: string
  note?: string
  contact?: string
  videoUrl?: string
  blobPathname?: string
  meta?: string
}

export async function createSubmission(input: SubmissionInput) {
  // Заголовок больше не вводится вручную — выводим его из имени художника,
  // чтобы у карточки в архиве всегда был непустой заголовок (колонка notNull).
  const title = input.title?.trim() || input.artist?.trim() || "Без названия"

  const year = input.year ? Number.parseInt(input.year, 10) : null
  const imageUrl = input.blobPathname
    ? `/api/file?pathname=${encodeURIComponent(input.blobPathname)}`
    : null

  if (input.kind === "video" && !input.videoUrl?.trim()) throw new Error("Укажите ссылку на видео")
  if (input.kind === "photo" && !imageUrl) throw new Error("Загрузите изображение")

  // Secret token lets the anonymous uploader withdraw their own submission later.
  const deleteToken = randomUUID()
  // Session cookie ties this upload to the current browser session server-side,
  // so the visitor's uploads persist reliably even without localStorage.
  const sessionId = await ensureUploadSession()

  const [row] = await db
    .insert(submissions)
    .values({
      kind: input.kind,
      title,
      artist: input.artist?.trim() || null,
      crew: input.crew?.trim() || null,
      crew2: input.crew2?.trim() || null,
      year: year != null && !Number.isNaN(year) ? year : null,
      type: input.type || null,
      location: input.location?.trim() || null,
      note: input.note?.trim() || null,
      contact: input.contact?.trim() || null,
      videoUrl: input.videoUrl?.trim() || null,
      imageUrl,
      meta: input.meta || null,
      deleteToken,
      sessionId,
      status: "pending",
    })
    .returning({ id: submissions.id })

  return { ok: true, id: row.id, token: deleteToken }
}

// ---- Fetch the current visitor's own submissions (by id + secret token) ----
// The client stores {id, token} pairs in localStorage; we verify both so nobody
// can read someone else's submission just by guessing an id.
export type MySubmission = {
  id: number
  kind: string
  title: string
  status: string
  imageUrl: string | null
  videoUrl: string | null
  createdAt: string
}

export async function getMySubmissions(
  refs: { id: number; token: string }[] = [],
): Promise<MySubmission[]> {
  const sessionId = await getUploadSession()
  const ids = refs.map((r) => r.id)

  // Nothing to match against — no session cookie and no stored refs.
  if (!sessionId && ids.length === 0) return []

  const rows = await db
    .select()
    .from(submissions)
    .where(
      or(
        sessionId ? eq(submissions.sessionId, sessionId) : sql`false`,
        ids.length > 0 ? inArray(submissions.id, ids) : sql`false`,
      ),
    )
    .orderBy(desc(submissions.createdAt))

  const tokenById = new Map(refs.map((r) => [r.id, r.token]))
  return rows
    // Keep rows owned by this session, or verified by a matching localStorage token.
    .filter(
      (r) =>
        (sessionId && r.sessionId === sessionId) ||
        (r.deleteToken && tokenById.get(r.id) === r.deleteToken),
    )
    .map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      status: r.status,
      imageUrl: r.imageUrl,
      videoUrl: r.videoUrl,
      createdAt: r.createdAt.toISOString(),
    }))
}

// ---- Withdraw (delete) a submission the visitor uploaded ----
// Ownership is proven either by the secret token (localStorage) or by the
// server-side session cookie, so it works even when localStorage is blocked.
export async function withdrawSubmission(id: number, token?: string) {
  const [row] = await db.select().from(submissions).where(eq(submissions.id, id))
  if (!row) throw new Error("Нельзя удалить эту заявку")

  const sessionId = await getUploadSession()
  const ownsByToken = !!token && row.deleteToken === token
  const ownsBySession = !!sessionId && row.sessionId === sessionId
  if (!ownsByToken && !ownsBySession) throw new Error("Нельзя удалить эту заявку")

  // Best-effort cleanup of the stored blob.
  if (row.imageUrl) {
    const match = row.imageUrl.match(/pathname=([^&]+)/)
    if (match) {
      try {
        await del(decodeURIComponent(match[1]))
      } catch {
        // ignore blob cleanup errors
      }
    }
  }

  await db.delete(submissions).where(eq(submissions.id, id))
  return { ok: true }
}
