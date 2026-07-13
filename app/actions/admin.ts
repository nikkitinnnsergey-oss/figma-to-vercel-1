"use server"

import { db } from "@/lib/db"
import { pieces, videos, submissions, crews, artists, pieceDrafts, archivedItems, eras } from "@/lib/db/schema"
import { requireAdmin } from "@/lib/require-admin"
import { desc, eq, and, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import {
  archiveItem,
  blobPathnameFromUrl,
  restoreArchivedRow,
  purgeArchivedRow,
  ARCHIVE_RETENTION_DAYS,
} from "@/lib/archive"
import { joinPairs, artistCrewPairs, DEFAULT_TYPE, isAtmosphere } from "@/lib/pieces-data"

// Collect the paired "artist"/"crew" inputs from a form into aligned,
// comma-separated strings so художник и его команда связаны по позиции.
// Works both with multiple paired rows and with single joined values.
function pairFromForm(formData: FormData): { artist: string; crew: string } {
  return joinPairs(
    formData.getAll("artist").map((v) => String(v)),
    formData.getAll("crew").map((v) => String(v)),
  )
}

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

// Publish a single submission into the public content tables and mark it
// approved. Shared by single- and bulk-approve so behavior stays identical.
//
// It first *atomically claims* the submission by flipping pending → approved
// and only publishes when that transition actually happened. This makes the
// whole flow idempotent: a double-click (or bulk + single approve racing on the
// same row) can never insert the same photo twice. Returns whether it published.
async function publishSubmission(sub: typeof submissions.$inferSelect, reviewerEmail: string): Promise<boolean> {
  const claimed = await db
    .update(submissions)
    .set({ status: "approved", reviewedAt: new Date(), reviewedBy: reviewerEmail })
    .where(and(eq(submissions.id, sub.id), eq(submissions.status, "pending")))
    .returning({ id: submissions.id })

  // Another concurrent request already approved this row — do not re-publish.
  if (claimed.length === 0) return false

  if (sub.kind === "video") {
    await db.insert(videos).values({
      title: sub.title,
      author: sub.artist ?? "unknown authors",
      year: sub.year,
      platform: detectPlatform(sub.videoUrl ?? ""),
      url: sub.videoUrl ?? "",
      thumbnail: sub.imageUrl,
    })
  } else {
    await db.insert(pieces).values({
      title: sub.title,
      artist: sub.artist ?? "unknown authors",
      crew: sub.crew,
      crew2: sub.crew2,
      year: sub.year,
      type: sub.type ?? DEFAULT_TYPE,
      location: sub.location,
      imageUrl: sub.imageUrl ?? "",
      note: sub.note,
      meta: sub.meta,
    })
  }
  return true
}

export async function approveSubmission(id: number) {
  const admin = await requireAdmin()
  const [sub] = await db.select().from(submissions).where(eq(submissions.id, id))
  if (!sub) throw new Error("Заявка не найдена")

  await publishSubmission(sub, admin.email)

  revalidatePath("/admin")
  revalidatePath("/gallery")
  revalidatePath("/videos")
  revalidatePath("/")
}

// Approve every pending submission at once. Returns how many were published.
export async function approveAllSubmissions() {
  const admin = await requireAdmin()
  const pending = await db.select().from(submissions).where(eq(submissions.status, "pending"))

  let approved = 0
  for (const sub of pending) {
    if (await publishSubmission(sub, admin.email)) approved++
  }

  revalidatePath("/admin")
  revalidatePath("/gallery")
  revalidatePath("/videos")
  revalidatePath("/")
  return { approved }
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
  const [row] = await db.select().from(submissions).where(eq(submissions.id, id))
  if (row) {
    await archiveItem({
      kind: "submission",
      originalId: row.id,
      label: row.title || row.artist || "Заявка",
      imageUrl: row.imageUrl,
      blobPathname: blobPathnameFromUrl(row.imageUrl),
      row,
    })
    await db.delete(submissions).where(eq(submissions.id, id))
  }
  revalidatePath("/admin")
}

// Delete every pending submission at once. Each is archived first (same as
// single delete) so it can still be restored. Returns how many were removed.
export async function deleteAllSubmissions() {
  await requireAdmin()
  const pending = await db.select().from(submissions).where(eq(submissions.status, "pending"))

  for (const row of pending) {
    await archiveItem({
      kind: "submission",
      originalId: row.id,
      label: row.title || row.artist || "Заявка",
      imageUrl: row.imageUrl,
      blobPathname: blobPathnameFromUrl(row.imageUrl),
      row,
    })
    await db.delete(submissions).where(eq(submissions.id, row.id))
  }

  revalidatePath("/admin")
  return { deleted: pending.length }
}

// Edit a pending submission's metadata before approving it (image stays as is).
export async function updateSubmission(id: number, formData: FormData) {
  await requireAdmin()
  const yearRaw = (formData.get("year") as string)?.trim()
  const pair = pairFromForm(formData)
  await db
    .update(submissions)
    .set({
      artist: pair.artist || null,
      crew: pair.crew || null,
      crew2: null,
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
  const { artist, crew } = pairFromForm(formData)
  const type = (formData.get("type") as string) || DEFAULT_TYPE
  if (!artist && !isAtmosphere(type)) throw new Error("Укажите художника или выберите ATMOSPHERE")

  // Title is no longer entered by hand — derive it from the artist name.
  const title = ((formData.get("title") as string)?.trim() || artist || "ATMOSPHERE")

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
    crew: crew || null,
    crew2: null,
    year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
    type,
    location: (formData.get("location") as string)?.trim() || null,
    imageUrl,
    note: (formData.get("note") as string)?.trim() || null,
  })
  revalidateContent()
}

export async function updateEra(id: number, editorialText: string) {
  await requireAdmin()
  const text = editorialText.trim()
  if (!text) throw new Error("Редакторский текст не может быть пустым")
  await db.update(eras).set({ editorialText: text, updatedAt: new Date() }).where(eq(eras.id, id))
  revalidatePath("/")
  revalidatePath("/timeline")
  revalidatePath("/admin")
}

export async function saveSlideshowSelection(selectedIds: number[]) {
  await requireAdmin()
  const ids = [...new Set(selectedIds.filter(Number.isInteger))]

  await db.transaction(async (tx) => {
    await tx.update(pieces).set({ inSlideshow: false })
    if (ids.length > 0) {
      await tx.update(pieces).set({ inSlideshow: true }).where(inArray(pieces.id, ids))
    }
  })

  revalidateContent()
}

export async function deletePiece(id: number) {
  await requireAdmin()
  const [row] = await db.select().from(pieces).where(eq(pieces.id, id))
  if (row) {
    await archiveItem({
      kind: "piece",
      originalId: row.id,
      label: row.title || row.artist || "Работа",
      imageUrl: row.imageUrl,
      blobPathname: blobPathnameFromUrl(row.imageUrl),
      row,
    })
    await db.delete(pieces).where(eq(pieces.id, id))
  }
  revalidateContent()
}

// Edit an existing piece's metadata (image and title stay unchanged).
export async function updatePiece(id: number, formData: FormData) {
  await requireAdmin()
  const { artist, crew } = pairFromForm(formData)
  const type = (formData.get("type") as string) || DEFAULT_TYPE
  if (!artist && !isAtmosphere(type)) throw new Error("Укажите художника или выберите ATMOSPHERE")

  const yearRaw = (formData.get("year") as string)?.trim()
  await db
    .update(pieces)
    .set({
      artist,
      crew: crew || null,
      crew2: null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type,
      location: (formData.get("location") as string)?.trim() || null,
      inSlideshow: formData.get("inSlideshow") === "true",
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
  const pair = pairFromForm(formData)
  const [row] = await db
    .insert(pieceDrafts)
    .values({
      artist: pair.artist || null,
      crew: pair.crew || null,
      crew2: null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type: (formData.get("type") as string) || DEFAULT_TYPE,
      location: (formData.get("location") as string)?.trim() || null,
      blobPathname,
    })
    .returning()
  return {
    id: row.id,
    artist: row.artist ?? "",
    crew: row.crew ?? "",
    crew2: row.crew2 ?? "",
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
    crew2: row.crew2 ?? "",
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
  const pair = pairFromForm(formData)
  await db
    .update(pieceDrafts)
    .set({
      artist: pair.artist || null,
      crew: pair.crew || null,
      crew2: null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type: (formData.get("type") as string) || DEFAULT_TYPE,
      location: (formData.get("location") as string)?.trim() || null,
    })
    .where(eq(pieceDrafts.id, id))
}

export async function deleteDraft(id: number) {
  await requireAdmin()
  const [row] = await db.select().from(pieceDrafts).where(eq(pieceDrafts.id, id))
  if (row) {
    // Move to archive (blob is kept until the archive entry is purged).
    await archiveItem({
      kind: "draft",
      originalId: row.id,
      label: row.artist || "Черновик",
      imageUrl: draftImageUrl(row.blobPathname),
      blobPathname: row.blobPathname,
      row,
    })
    await db.delete(pieceDrafts).where(eq(pieceDrafts.id, id))
  }
  revalidatePath("/admin")
}

// Publish a draft into the live gallery, then remove the draft row.
export async function publishDraft(id: number) {
  await requireAdmin()
  const [row] = await db.select().from(pieceDrafts).where(eq(pieceDrafts.id, id))
  if (!row) throw new Error("Черновик не найден")
  const artist = row.artist?.trim() ?? ""
  if (!artist && !isAtmosphere(row.type)) throw new Error("Укажите художника или выберите ATMOSPHERE")

  // Atomically claim the draft first: only the request that actually deletes
  // the row goes on to insert the piece. A concurrent double-publish of the
  // same draft therefore cannot create a duplicate.
  const claimed = await db.delete(pieceDrafts).where(eq(pieceDrafts.id, id)).returning({ id: pieceDrafts.id })
  if (claimed.length === 0) return

  await db.insert(pieces).values({
    title: artist || "ATMOSPHERE",
    artist,
    crew: row.crew?.trim() || null,
    crew2: row.crew2?.trim() || null,
    year: row.year,
    type: row.type || DEFAULT_TYPE,
    location: row.location?.trim() || null,
    imageUrl: draftImageUrl(row.blobPathname),
  })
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

// Rename an artist everywhere it appears: the curated directory entry AND the
// aligned artist token on every published piece (crew alignment preserved).
// Works whether the artist exists only in the directory, only on pieces, or both.
export async function renameArtist(oldName: string, newName: string) {
  await requireAdmin()
  const from = oldName?.trim()
  const to = newName?.trim()
  if (!from) throw new Error("Не указан художник")
  if (!to) throw new Error("Введите новое имя")
  if (from === to) return

  // Directory: drop the old name, add the new one (skip if it already exists).
  await db.delete(artists).where(eq(artists.name, from))
  await db.insert(artists).values({ name: to }).onConflictDoNothing()

  // Pieces: replace the matching artist token, keeping crew alignment intact.
  const all = await db.select().from(pieces)
  for (const p of all) {
    const pairs = artistCrewPairs(p.artist, p.crew)
    if (!pairs.some((pr) => pr.artist === from)) continue
    const joined = joinPairs(
      pairs.map((pr) => (pr.artist === from ? to : pr.artist)),
      pairs.map((pr) => pr.crew),
    )
    await db.update(pieces).set({ artist: joined.artist, crew: joined.crew }).where(eq(pieces.id, p.id))
  }

  revalidateContent()
}

// Delete an artist "block" by name: remove the curated directory entry and
// strip the artist (and its aligned crew) from every piece. A piece left with
// no artist becomes "?" (unknown) so the photo itself is never lost.
export async function deleteArtistByName(name: string) {
  await requireAdmin()
  const target = name?.trim()
  if (!target) throw new Error("Не указан художник")

  await db.delete(artists).where(eq(artists.name, target))

  const all = await db.select().from(pieces)
  for (const p of all) {
    const pairs = artistCrewPairs(p.artist, p.crew)
    if (!pairs.some((pr) => pr.artist === target)) continue
    const kept = pairs.filter((pr) => pr.artist !== target)
    const joined = joinPairs(
      kept.map((pr) => pr.artist),
      kept.map((pr) => pr.crew),
    )
    await db
      .update(pieces)
      .set({ artist: joined.artist || "?", crew: joined.crew })
      .where(eq(pieces.id, p.id))
  }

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
  const [row] = await db.select().from(videos).where(eq(videos.id, id))
  if (row) {
    await archiveItem({
      kind: "video",
      originalId: row.id,
      label: row.title || row.author || "Видео",
      imageUrl: row.thumbnail,
      blobPathname: blobPathnameFromUrl(row.thumbnail),
      row,
    })
    await db.delete(videos).where(eq(videos.id, id))
  }
  revalidatePath("/admin")
  revalidatePath("/videos")
}

// ---- Archive (soft-deleted items, kept for 14 days) ----

export async function listArchive() {
  await requireAdmin()
  const rows = await db.select().from(archivedItems).orderBy(desc(archivedItems.deletedAt))
  const kindLabels: Record<string, string> = {
    piece: "Работа",
    video: "Видео",
    submission: "Заявка",
    draft: "Черновик",
  }
  return rows.map((row) => {
    const expiresAt = new Date(row.deletedAt.getTime() + ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000)
    const daysLeft = Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
    return {
      id: row.id,
      kind: row.kind,
      kindLabel: kindLabels[row.kind] ?? row.kind,
      label: row.label ?? "",
      imageUrl: row.imageUrl,
      deletedAt: row.deletedAt.toISOString(),
      daysLeft,
    }
  })
}

// Restore an archived item back to its original section.
export async function restoreArchived(id: number) {
  await requireAdmin()
  await restoreArchivedRow(id)
  revalidateContent()
  revalidatePath("/videos")
}

// Permanently delete a single archived item now (row + blob).
export async function deleteArchivedPermanently(id: number) {
  await requireAdmin()
  await purgeArchivedRow(id)
  revalidatePath("/admin")
}

function detectPlatform(url: string): string {
  const u = url.toLowerCase()
  if (u.includes("youtube") || u.includes("youtu.be")) return "youtube"
  if (u.includes("vimeo")) return "vimeo"
  if (u.includes("yandex") || u.includes("disk")) return "cloud"
  return "link"
}
