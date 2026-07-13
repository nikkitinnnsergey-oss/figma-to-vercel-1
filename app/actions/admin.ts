"use server"

import { db } from "@/lib/db"
import { pieces, videos, submissions, crews, artists, pieceDrafts, archivedItems, eras, pieceArtists, pieceCrewLinks } from "@/lib/db/schema"
import { requireAdmin } from "@/lib/require-admin"
import { desc, eq, and, inArray, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import {
  archiveItem,
  blobPathnameFromUrl,
  restoreArchivedRow,
  purgeArchivedRow,
  ARCHIVE_RETENTION_DAYS,
} from "@/lib/archive"
import { joinPairs, artistCrewPairs, crewsInCell, DEFAULT_TYPE, isAtmosphere } from "@/lib/pieces-data"
import { canonicalizePiecePayload, syncPieceEntities, removePieceEntities, resyncPieceEntities } from "@/lib/entities"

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
    // Канонизируем имена через реестр, чтобы «sane» не породил дубликат «SANE».
    const canon = await canonicalizePiecePayload(sub.artist ?? "unknown authors", sub.crew, sub.crew2)
    const [inserted] = await db
      .insert(pieces)
      .values({
        title: sub.title,
        artist: canon.artist || "unknown authors",
        crew: canon.crew,
        crew2: canon.crew2,
        year: sub.year,
        type: sub.type ?? DEFAULT_TYPE,
        location: sub.location,
        imageUrl: sub.imageUrl ?? "",
        note: sub.note,
        meta: sub.meta,
      })
      .returning({ id: pieces.id })
    await syncPieceEntities(inserted.id, canon.artistIds, canon.crewIds)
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
  const canon = await canonicalizePiecePayload(artist, crew)
  const [inserted] = await db
    .insert(pieces)
    .values({
      title: canon.artist || title,
      artist: canon.artist,
      crew: canon.crew,
      crew2: null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type,
      location: (formData.get("location") as string)?.trim() || null,
      imageUrl,
      note: (formData.get("note") as string)?.trim() || null,
    })
    .returning({ id: pieces.id })
  await syncPieceEntities(inserted.id, canon.artistIds, canon.crewIds)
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
    await removePieceEntities(id)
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
  const canon = await canonicalizePiecePayload(artist, crew)
  await db
    .update(pieces)
    .set({
      artist: canon.artist,
      crew: canon.crew,
      crew2: null,
      year: yearRaw ? Number.parseInt(yearRaw, 10) : null,
      type,
      location: (formData.get("location") as string)?.trim() || null,
      inSlideshow: formData.get("inSlideshow") === "true",
    })
    .where(eq(pieces.id, id))
  await syncPieceEntities(id, canon.artistIds, canon.crewIds)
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

  const canon = await canonicalizePiecePayload(artist, row.crew, row.crew2)
  const [inserted] = await db
    .insert(pieces)
    .values({
      title: canon.artist || "ATMOSPHERE",
      artist: canon.artist,
      crew: canon.crew,
      crew2: canon.crew2,
      year: row.year,
      type: row.type || DEFAULT_TYPE,
      location: row.location?.trim() || null,
      imageUrl: draftImageUrl(row.blobPathname),
    })
    .returning({ id: pieces.id })
  await syncPieceEntities(inserted.id, canon.artistIds, canon.crewIds)
  revalidateContent()
}

// ---- Crews & artists directories ----

// Совпадение имён без учёта регистра и пробелов — единый критерий для
// переименований, удалений и слияний.
function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase()
}

export type RegistryEntry = { id: number; name: string; pieceCount: number }

// Реестр художников или команд с количеством привязанных работ — данные для
// инструмента «Дубликаты» в админке. Подсчёт идёт по связям, а не по строкам,
// поэтому запрос остаётся быстрым при любом количестве работ.
export async function getEntityRegistry(kind: "artist" | "crew"): Promise<RegistryEntry[]> {
  await requireAdmin()
  if (kind === "artist") {
    const rows = await db
      .select({
        id: artists.id,
        name: artists.name,
        pieceCount: sql<number>`(SELECT COUNT(*)::int FROM ${pieceArtists} WHERE ${pieceArtists.artistId} = ${artists.id})`,
      })
      .from(artists)
    return rows.sort((a, b) => a.name.localeCompare(b.name, "ru"))
  }
  const rows = await db
    .select({
      id: crews.id,
      name: crews.name,
      pieceCount: sql<number>`(SELECT COUNT(*)::int FROM ${pieceCrewLinks} WHERE ${pieceCrewLinks.crewId} = ${crews.id})`,
    })
    .from(crews)
  return rows.sort((a, b) => a.name.localeCompare(b.name, "ru"))
}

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
  await db.delete(pieceCrewLinks).where(eq(pieceCrewLinks.crewId, id))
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
  await db.delete(pieceArtists).where(eq(pieceArtists.artistId, id))
  revalidateContent()
}

// Переписать имя художника во всех работах (позиционно, с сохранением
// выравнивания команд) и пересинхронизировать связи. Возвращает число работ.
async function rewriteArtistOnPieces(from: string, to: string | null): Promise<number> {
  const all = await db.select().from(pieces)
  let touched = 0
  for (const p of all) {
    const pairs = artistCrewPairs(p.artist, p.crew)
    if (!pairs.some((pr) => sameName(pr.artist, from))) continue
    const kept = to === null ? pairs.filter((pr) => !sameName(pr.artist, from)) : pairs
    const joined = joinPairs(
      kept.map((pr) => (to !== null && sameName(pr.artist, from) ? to : pr.artist)),
      kept.map((pr) => pr.crew),
    )
    const artistValue = joined.artist || (to === null ? "?" : joined.artist)
    await db.update(pieces).set({ artist: artistValue, crew: joined.crew || null }).where(eq(pieces.id, p.id))
    await resyncPieceEntities({ id: p.id, artist: artistValue, crew: joined.crew || null, crew2: p.crew2 })
    touched++
  }
  return touched
}

// Переписать имя команды во всех работах: внутри ячеек ("SAR/WPC") и в
// устаревшем crew2. Возвращает число работ.
async function rewriteCrewOnPieces(from: string, to: string | null): Promise<number> {
  const all = await db.select().from(pieces)
  let touched = 0
  for (const p of all) {
    const pairs = artistCrewPairs(p.artist, p.crew)
    const crew2Cells = crewsInCell(p.crew2)
    const hasInPairs = pairs.some((pr) => crewsInCell(pr.crew).some((c) => sameName(c, from)))
    const hasInCrew2 = crew2Cells.some((c) => sameName(c, from))
    if (!hasInPairs && !hasInCrew2) continue

    const mapCell = (cell: string): string => {
      const out: string[] = []
      for (const c of crewsInCell(cell)) {
        const next = sameName(c, from) ? to : c
        if (next && !out.some((x) => sameName(x, next))) out.push(next)
      }
      return out.join(", ")
    }
    const joined = joinPairs(
      pairs.map((pr) => pr.artist),
      pairs.map((pr) => mapCell(pr.crew)),
    )
    const crew2Out =
      crew2Cells
        .map((c) => (sameName(c, from) ? to : c))
        .filter((c): c is string => Boolean(c))
        .filter((c, i, arr) => arr.findIndex((x) => sameName(x, c)) === i)
        .join("/") || null
    await db
      .update(pieces)
      .set({ artist: joined.artist || p.artist, crew: joined.crew || null, crew2: crew2Out })
      .where(eq(pieces.id, p.id))
    await resyncPieceEntities({ id: p.id, artist: joined.artist || p.artist, crew: joined.crew || null, crew2: crew2Out })
    touched++
  }
  return touched
}

// Rename an artist everywhere it appears: the curated directory entry AND the
// aligned artist token on every published piece (crew alignment preserved).
// Case-insensitive; если новое имя уже есть в реестре — это фактически слияние.
export async function renameArtist(oldName: string, newName: string) {
  await requireAdmin()
  const from = oldName?.trim()
  const to = newName?.trim()
  if (!from) throw new Error("Не указан художник")
  if (!to) throw new Error("Введите новое имя")
  if (from === to) return

  // Directory: drop the old name, add the new one (skip if it already exists).
  await db.delete(artists).where(sql`LOWER(${artists.name}) = ${from.toLowerCase()}`)
  await db.insert(artists).values({ name: to }).onConflictDoNothing()

  await rewriteArtistOnPieces(from, to)
  revalidateContent()
}

// Переименовать команду везде: в реестре и во всех работах (включая ячейки
// "SAR/WPC" и устаревшее crew2). Case-insensitive; в существующее имя — слияние.
export async function renameCrew(oldName: string, newName: string) {
  await requireAdmin()
  const from = oldName?.trim()
  const to = newName?.trim()
  if (!from) throw new Error("Не указана команда")
  if (!to) throw new Error("Введите новое название")
  if (from === to) return

  await db.delete(crews).where(sql`LOWER(${crews.name}) = ${from.toLowerCase()}`)
  await db.insert(crews).values({ name: to }).onConflictDoNothing()

  await rewriteCrewOnPieces(from, to)
  revalidateContent()
}

// Слить несколько имён художников в одно каноничное: во всех работах
// source-имена заменяются на target, связи объединяются, source-записи
// реестра удаляются. Возвращает число обновлённых работ.
export async function mergeArtists(sourceIds: number[], targetId: number) {
  await requireAdmin()
  const ids = [...new Set(sourceIds)].filter((id) => id !== targetId)
  if (ids.length === 0) throw new Error("Выберите имена для слияния")
  const [target] = await db.select().from(artists).where(eq(artists.id, targetId))
  if (!target) throw new Error("Целевое имя не найдено")
  const sources = await db.select().from(artists).where(inArray(artists.id, ids))
  if (sources.length === 0) throw new Error("Имена для слияния не найдены")

  let touched = 0
  for (const source of sources) {
    touched += await rewriteArtistOnPieces(source.name, target.name)
    await db.delete(artists).where(eq(artists.id, source.id))
    await db.delete(pieceArtists).where(eq(pieceArtists.artistId, source.id))
  }
  revalidateContent()
  return { merged: sources.length, touched }
}

// Слить несколько названий команд в одно каноничное (аналогично mergeArtists).
export async function mergeCrews(sourceIds: number[], targetId: number) {
  await requireAdmin()
  const ids = [...new Set(sourceIds)].filter((id) => id !== targetId)
  if (ids.length === 0) throw new Error("Выберите названия для слияния")
  const [target] = await db.select().from(crews).where(eq(crews.id, targetId))
  if (!target) throw new Error("Целевое название не найдено")
  const sources = await db.select().from(crews).where(inArray(crews.id, ids))
  if (sources.length === 0) throw new Error("Названия для слияния не найдены")

  let touched = 0
  for (const source of sources) {
    touched += await rewriteCrewOnPieces(source.name, target.name)
    await db.delete(crews).where(eq(crews.id, source.id))
    await db.delete(pieceCrewLinks).where(eq(pieceCrewLinks.crewId, source.id))
  }
  revalidateContent()
  return { merged: sources.length, touched }
}

// Сколько работ затронет слияние выбранных имён (для подтверждения в UI).
export async function countPiecesForNames(kind: "artist" | "crew", names: string[]) {
  await requireAdmin()
  const all = await db.select({ id: pieces.id, artist: pieces.artist, crew: pieces.crew, crew2: pieces.crew2 }).from(pieces)
  const keys = names.map((n) => n.trim().toLowerCase()).filter(Boolean)
  let count = 0
  for (const p of all) {
    if (kind === "artist") {
      const pairs = artistCrewPairs(p.artist, p.crew)
      if (pairs.some((pr) => keys.includes(pr.artist.trim().toLowerCase()))) count++
    } else {
      const pairs = artistCrewPairs(p.artist, p.crew)
      const inPairs = pairs.some((pr) => crewsInCell(pr.crew).some((c) => keys.includes(c.toLowerCase())))
      const inCrew2 = crewsInCell(p.crew2).some((c) => keys.includes(c.toLowerCase()))
      if (inPairs || inCrew2) count++
    }
  }
  return count
}

// Delete an artist "block" by name: remove the curated directory entry and
// strip the artist (and its aligned crew) from every piece. A piece left with
// no artist becomes "?" (unknown) so the photo itself is never lost.
export async function deleteArtistByName(name: string) {
  await requireAdmin()
  const target = name?.trim()
  if (!target) throw new Error("Не указан художник")

  await db.delete(artists).where(sql`LOWER(${artists.name}) = ${target.toLowerCase()}`)
  await rewriteArtistOnPieces(target, null)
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
