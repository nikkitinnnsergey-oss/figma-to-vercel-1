"use server"

import { db } from "@/lib/db"
import { pieces, videos, submissions, crews, artists, pieceDrafts } from "@/lib/db/schema"
import { requireAdmin } from "@/lib/require-admin"
import { desc, eq } from "drizzle-orm"
import { del } from "@vercel/blob"
import { revalidatePath } from "next/cache"

// Revalidate every page that shows pieces / crews / artists.
function revalidateContent() {
  revalidatePath("/")
  revalidatePath("/gallery")
  revalidatePath("/crews")
  revalidatePath("/artists")
  revalidatePath("/admin")
}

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

// Edit a pending submission's metadata before approving it (image stays as is).
export async function updateSubmission(id: number, formData: FormData) {
  await requireAdmin()
  const yearRaw = (formData.get("year") as string)?.trim()
  await db
    .update(submissions)
    .set({
      artist: (formData.get("artist") as string)?.trim() || null,
      crew: (formData.get("crew") as string)?.trim() || null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type: (formData.get("type") as string) || null,
      location: (formData.get("location") as string)?.trim() || null,
    })
    .where(eq(submissions.id, id))
  revalidatePath("/admin")
}

// ---- Admin adds content directly ----
export async function addPiece(formData: FormData) {
  await requireAdmin()
  const artist = (formData.get("artist") as string)?.trim()
  if (!artist) throw new Error("Художник обязателен")

  // Title is no longer entered by hand — derive it from the artist name so the
  // gallery card always has a heading.
  const title = ((formData.get("title") as string)?.trim() || artist)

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
  revalidateContent()
}

export async function deletePiece(id: number) {
  await requireAdmin()
  await db.delete(pieces).where(eq(pieces.id, id))
  revalidateContent()
}

// Edit an existing piece's metadata (image and title stay unchanged).
export async function updatePiece(id: number, formData: FormData) {
  await requireAdmin()
  const artist = (formData.get("artist") as string)?.trim()
  if (!artist) throw new Error("Художник обязателен")

  const yearRaw = (formData.get("year") as string)?.trim()
  await db
    .update(pieces)
    .set({
      artist,
      crew: (formData.get("crew") as string)?.trim() || null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type: (formData.get("type") as string) || "train",
      location: (formData.get("location") as string)?.trim() || null,
    })
    .where(eq(pieces.id, id))
  revalidateContent()
}

// ---- Upload drafts (unpublished admin photos) ----

function draftImageUrl(blobPathname: string) {
  return `/api/file?pathname=${encodeURIComponent(blobPathname)}`
}

// Persist a freshly uploaded (but not published) photo so it survives page
// reloads / re-logins and can be resumed later.
export async function createDraft(formData: FormData) {
  await requireAdmin()
  const blobPathname = (formData.get("blobPathname") as string)?.trim()
  if (!blobPathname) throw new Error("Нет файла для черновика")
  const yearRaw = (formData.get("year") as string)?.trim()
  const [row] = await db
    .insert(pieceDrafts)
    .values({
      artist: (formData.get("artist") as string)?.trim() || null,
      crew: (formData.get("crew") as string)?.trim() || null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type: (formData.get("type") as string) || "train",
      location: (formData.get("location") as string)?.trim() || null,
      blobPathname,
    })
    .returning()
  return {
    id: row.id,
    artist: row.artist ?? "",
    crew: row.crew ?? "",
    year: row.year ? String(row.year) : "",
    type: row.type,
    location: row.location ?? "",
    imageUrl: draftImageUrl(row.blobPathname),
  }
}

export async function listDrafts() {
  await requireAdmin()
  const rows = await db.select().from(pieceDrafts).orderBy(desc(pieceDrafts.createdAt))
  return rows.map((row) => ({
    id: row.id,
    artist: row.artist ?? "",
    crew: row.crew ?? "",
    year: row.year ? String(row.year) : "",
    type: row.type,
    location: row.location ?? "",
    imageUrl: draftImageUrl(row.blobPathname),
  }))
}

// Save edits to a draft's metadata without publishing it.
export async function updateDraft(id: number, formData: FormData) {
  await requireAdmin()
  const yearRaw = (formData.get("year") as string)?.trim()
  await db
    .update(pieceDrafts)
    .set({
      artist: (formData.get("artist") as string)?.trim() || null,
      crew: (formData.get("crew") as string)?.trim() || null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type: (formData.get("type") as string) || "train",
      location: (formData.get("location") as string)?.trim() || null,
    })
    .where(eq(pieceDrafts.id, id))
}

export async function deleteDraft(id: number) {
  await requireAdmin()
  const [row] = await db.select().from(pieceDrafts).where(eq(pieceDrafts.id, id))
  if (row) {
    // Remove the underlying blob so orphaned files don't pile up.
    try {
      await del(row.blobPathname)
    } catch {
      // Ignore blob deletion errors — the draft row is what matters.
    }
    await db.delete(pieceDrafts).where(eq(pieceDrafts.id, id))
  }
}

// Publish a draft into the live gallery, then remove the draft row.
export async function publishDraft(id: number) {
  await requireAdmin()
  const [row] = await db.select().from(pieceDrafts).where(eq(pieceDrafts.id, id))
  if (!row) throw new Error("Черновик не найден")
  const artist = row.artist?.trim()
  if (!artist) throw new Error("У черновика не указан художник")

  await db.insert(pieces).values({
    title: artist,
    artist,
    crew: row.crew?.trim() || null,
    year: row.year,
    type: row.type || "train",
    location: row.location?.trim() || null,
    imageUrl: draftImageUrl(row.blobPathname),
  })
  await db.delete(pieceDrafts).where(eq(pieceDrafts.id, id))
  revalidateContent()
}

// ---- Crews & artists directories ----
export async function addCrew(name: string) {
  await requireAdmin()
  const trimmed = name?.trim()
  if (!trimmed) throw new Error("Введите название команды")
  await db.insert(crews).values({ name: trimmed }).onConflictDoNothing()
  revalidateContent()
}

export async function deleteCrew(id: number) {
  await requireAdmin()
  await db.delete(crews).where(eq(crews.id, id))
  revalidateContent()
}

export async function addArtist(name: string) {
  await requireAdmin()
  const trimmed = name?.trim()
  if (!trimmed) throw new Error("Введите имя художника")
  await db.insert(artists).values({ name: trimmed }).onConflictDoNothing()
  revalidateContent()
}

export async function deleteArtist(id: number) {
  await requireAdmin()
  await db.delete(artists).where(eq(artists.id, id))
  revalidateContent()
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
