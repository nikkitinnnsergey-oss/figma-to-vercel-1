"use server"

import { db } from "@/lib/db"
import { pieces, videos, submissions } from "@/lib/db/schema"
import { desc } from "drizzle-orm"
import { PIECES, VIDEOS, type Piece, type Video } from "@/lib/pieces-data"

// ---- Public reads (published content) ----
export async function getPieces() {
  return db.select().from(pieces).orderBy(desc(pieces.createdAt))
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
    year: p.year ?? 0,
    location: p.location ?? "",
    type: p.type,
    image: p.imageUrl,
  }))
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
  title: string
  artist?: string
  crew?: string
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
  const title = input.title?.trim()
  if (!title) throw new Error("Название обязательно")

  const year = input.year ? Number.parseInt(input.year, 10) : null
  const imageUrl = input.blobPathname
    ? `/api/file?pathname=${encodeURIComponent(input.blobPathname)}`
    : null

  if (input.kind === "video" && !input.videoUrl?.trim()) throw new Error("Укажите ссылку на видео")
  if (input.kind === "photo" && !imageUrl) throw new Error("Загрузите изображение")

  await db.insert(submissions).values({
    kind: input.kind,
    title,
    artist: input.artist?.trim() || null,
    crew: input.crew?.trim() || null,
    year: year != null && !Number.isNaN(year) ? year : null,
    type: input.type || null,
    location: input.location?.trim() || null,
    note: input.note?.trim() || null,
    contact: input.contact?.trim() || null,
    videoUrl: input.videoUrl?.trim() || null,
    imageUrl,
    meta: input.meta || null,
    status: "pending",
  })

  return { ok: true }
}
