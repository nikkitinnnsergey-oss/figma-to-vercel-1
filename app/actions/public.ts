"use server"

import { db } from "@/lib/db"
import { pieces, videos, submissions } from "@/lib/db/schema"
import { desc } from "drizzle-orm"
import { put } from "@vercel/blob"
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
export async function createSubmission(formData: FormData) {
  const kind = (formData.get("kind") as string) || "photo"
  const title = (formData.get("title") as string)?.trim()
  const artist = (formData.get("artist") as string)?.trim() || null
  const crew = (formData.get("crew") as string)?.trim() || null
  const yearRaw = formData.get("year") as string
  const year = yearRaw ? Number.parseInt(yearRaw, 10) : null
  const type = (formData.get("type") as string) || null
  const location = (formData.get("location") as string)?.trim() || null
  const note = (formData.get("note") as string)?.trim() || null
  const contact = (formData.get("contact") as string)?.trim() || null
  const videoUrl = (formData.get("videoUrl") as string)?.trim() || null

  if (!title) throw new Error("Название обязательно")

  let imageUrl: string | null = null
  const file = formData.get("file") as File | null
  if (file && file.size > 0) {
    const blob = await put(`submissions/${Date.now()}-${file.name}`, file, {
      access: "private",
      addRandomSuffix: true,
    })
    imageUrl = `/api/file?pathname=${encodeURIComponent(blob.pathname)}`
  }

  if (kind === "video" && !videoUrl) throw new Error("Укажите ссылку на видео")
  if (kind === "photo" && !imageUrl) throw new Error("Загрузите изображение")

  await db.insert(submissions).values({
    kind,
    title,
    artist,
    crew,
    year: Number.isNaN(year as number) ? null : year,
    type,
    location,
    note,
    contact,
    videoUrl,
    imageUrl,
    status: "pending",
  })

  return { ok: true }
}
