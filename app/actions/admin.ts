"use server"

import { db } from "@/lib/db"
import { pieces, videos, submissions } from "@/lib/db/schema"
import { requireAdmin } from "@/lib/require-admin"
import { desc, eq } from "drizzle-orm"
import { revalidatePath } from "next/cache"

// ---- Submissions moderation ----
export async function listSubmissions(status?: "pending" | "approved" | "rejected") {
  await requireAdmin()
  const rows = await db.select().from(submissions).orderBy(desc(submissions.createdAt))
  return status ? rows.filter((r) => r.status === status) : rows
}

export async function approveSubmission(id: number) {
  const admin = await requireAdmin()
  const [sub] = await db.select().from(submissions).where(eq(submissions.id, id))
  if (!sub) throw new Error("Заявка не найдена")

  if (sub.kind === "video") {
    await db.insert(videos).values({
      title: sub.title,
      author: sub.artist ?? "unknown",
      year: sub.year,
      platform: detectPlatform(sub.videoUrl ?? ""),
      url: sub.videoUrl ?? "",
      thumbnail: sub.imageUrl,
    })
  } else {
    await db.insert(pieces).values({
      title: sub.title,
      artist: sub.artist ?? "unknown",
      crew: sub.crew,
      year: sub.year,
      type: sub.type ?? "train",
      location: sub.location,
      imageUrl: sub.imageUrl ?? "",
      note: sub.note,
      meta: sub.meta,
    })
  }

  await db
    .update(submissions)
    .set({ status: "approved", reviewedAt: new Date(), reviewedBy: admin.email })
    .where(eq(submissions.id, id))

  revalidatePath("/admin")
  revalidatePath("/gallery")
  revalidatePath("/videos")
  revalidatePath("/")
}

export async function rejectSubmission(id: number) {
  const admin = await requireAdmin()
  await db
    .update(submissions)
    .set({ status: "rejected", reviewedAt: new Date(), reviewedBy: admin.email })
    .where(eq(submissions.id, id))
  revalidatePath("/admin")
}

export async function deleteSubmission(id: number) {
  await requireAdmin()
  await db.delete(submissions).where(eq(submissions.id, id))
  revalidatePath("/admin")
}

// ---- Admin adds content directly ----
export async function addPiece(formData: FormData) {
  await requireAdmin()
  const title = (formData.get("title") as string)?.trim()
  const artist = (formData.get("artist") as string)?.trim()
  if (!title || !artist) throw new Error("Название и художник обязательны")

  // File is uploaded from the browser directly to Blob (client upload); we
  // only receive its pathname here, keeping the payload small.
  let imageUrl = (formData.get("imageUrl") as string)?.trim() || ""
  const blobPathname = (formData.get("blobPathname") as string)?.trim()
  if (blobPathname) {
    imageUrl = `/api/file?pathname=${encodeURIComponent(blobPathname)}`
  }
  if (!imageUrl) throw new Error("Нужно изображение (файл или ссылка)")

  const yearRaw = formData.get("year") as string
  await db.insert(pieces).values({
    title,
    artist,
    crew: (formData.get("crew") as string)?.trim() || null,
    year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
    type: (formData.get("type") as string) || "train",
    location: (formData.get("location") as string)?.trim() || null,
    imageUrl,
    note: (formData.get("note") as string)?.trim() || null,
  })
  revalidatePath("/admin")
  revalidatePath("/gallery")
  revalidatePath("/")
}

export async function deletePiece(id: number) {
  await requireAdmin()
  await db.delete(pieces).where(eq(pieces.id, id))
  revalidatePath("/admin")
  revalidatePath("/gallery")
}

export async function addVideo(formData: FormData) {
  await requireAdmin()
  const title = (formData.get("title") as string)?.trim()
  const author = (formData.get("author") as string)?.trim()
  const url = (formData.get("url") as string)?.trim()
  if (!title || !author || !url) throw new Error("Заполните название, автора и ссылку")

  const yearRaw = formData.get("year") as string
  await db.insert(videos).values({
    title,
    author,
    year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
    platform: detectPlatform(url),
    url,
    thumbnail: (formData.get("thumbnail") as string)?.trim() || null,
  })
  revalidatePath("/admin")
  revalidatePath("/videos")
}

export async function deleteVideo(id: number) {
  await requireAdmin()
  await db.delete(videos).where(eq(videos.id, id))
  revalidatePath("/admin")
  revalidatePath("/videos")
}

function detectPlatform(url: string): string {
  const u = url.toLowerCase()
  if (u.includes("youtube") || u.includes("youtu.be")) return "youtube"
  if (u.includes("vimeo")) return "vimeo"
  if (u.includes("yandex") || u.includes("disk")) return "cloud"
  return "link"
}
