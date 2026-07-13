import { db } from "@/lib/db"
import { archivedItems, pieces, videos, submissions, pieceDrafts } from "@/lib/db/schema"
import { eq, lt } from "drizzle-orm"
import { del } from "@vercel/blob"
import { resyncPieceEntities } from "@/lib/entities"

// Items live in the archive for 14 days before being permanently purged.
export const ARCHIVE_RETENTION_DAYS = 14

export type ArchiveKind = "piece" | "video" | "submission" | "draft"

// If an image URL points at our Blob proxy (/api/file?pathname=...), return the
// underlying blob pathname so it can be deleted on purge. External URLs → null.
export function blobPathnameFromUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const decoded = decodeURIComponent(url)
    const match = decoded.match(/[?&]pathname=([^&]+)/)
    if (match) return decodeURIComponent(match[1])
  } catch {
    // ignore malformed URLs
  }
  return null
}

// Move a row into the archive. `row` is the full record being deleted.
export async function archiveItem(params: {
  kind: ArchiveKind
  originalId: number
  label: string | null
  imageUrl: string | null
  blobPathname: string | null
  row: unknown
}) {
  await db.insert(archivedItems).values({
    kind: params.kind,
    originalId: params.originalId,
    label: params.label,
    imageUrl: params.imageUrl,
    blobPathname: params.blobPathname,
    data: JSON.stringify(params.row),
  })
}

// Re-insert an archived row back into its original table, then drop the archive
// entry. The blob is untouched (it was never deleted while archived).
export async function restoreArchivedRow(id: number) {
  const [item] = await db.select().from(archivedItems).where(eq(archivedItems.id, id))
  if (!item) throw new Error("Элемент архива не найден")

  const data = JSON.parse(item.data) as Record<string, unknown>

  switch (item.kind as ArchiveKind) {
    case "piece": {
      const [restored] = await db
        .insert(pieces)
        .values({
          title: (data.title as string) ?? (data.artist as string) ?? "untitled",
          artist: (data.artist as string) ?? "unknown authors",
          crew: (data.crew as string) ?? null,
          year: (data.year as number) ?? null,
          type: (data.type as string) ?? "train",
          location: (data.location as string) ?? null,
          imageUrl: (data.imageUrl as string) ?? "",
          note: (data.note as string) ?? null,
          meta: (data.meta as string) ?? null,
        })
        .returning()
      // Восстановленная работа снова получает связи художник/команда.
      await resyncPieceEntities(restored)
      break
    }
    case "video":
      await db.insert(videos).values({
        title: (data.title as string) ?? "untitled",
        author: (data.author as string) ?? "unknown",
        year: (data.year as number) ?? null,
        platform: (data.platform as string) ?? "youtube",
        url: (data.url as string) ?? "",
        thumbnail: (data.thumbnail as string) ?? null,
      })
      break
    case "submission":
      await db.insert(submissions).values({
        kind: (data.kind as string) ?? "photo",
        title: (data.title as string) ?? "untitled",
        artist: (data.artist as string) ?? null,
        crew: (data.crew as string) ?? null,
        year: (data.year as number) ?? null,
        type: (data.type as string) ?? null,
        location: (data.location as string) ?? null,
        note: (data.note as string) ?? null,
        imageUrl: (data.imageUrl as string) ?? null,
        videoUrl: (data.videoUrl as string) ?? null,
        contact: (data.contact as string) ?? null,
        meta: (data.meta as string) ?? null,
        status: (data.status as string) ?? "pending",
      })
      break
    case "draft":
      await db.insert(pieceDrafts).values({
        artist: (data.artist as string) ?? null,
        crew: (data.crew as string) ?? null,
        year: (data.year as number) ?? null,
        type: (data.type as string) ?? "train",
        location: (data.location as string) ?? null,
        blobPathname: (data.blobPathname as string) ?? item.blobPathname ?? "",
      })
      break
    default:
      throw new Error("Неизвестный тип элемента архива")
  }

  await db.delete(archivedItems).where(eq(archivedItems.id, id))
}

// Permanently delete a single archived entry and its blob.
export async function purgeArchivedRow(id: number) {
  const [item] = await db.select().from(archivedItems).where(eq(archivedItems.id, id))
  if (!item) return
  if (item.blobPathname) {
    try {
      await del(item.blobPathname)
    } catch {
      // ignore blob deletion errors
    }
  }
  await db.delete(archivedItems).where(eq(archivedItems.id, id))
}

// Delete every archived entry older than the retention window, along with the
// underlying blobs. Returns the number of purged rows. Safe to call from cron.
export async function purgeExpiredArchive(): Promise<number> {
  const cutoff = new Date(Date.now() - ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000)
  const expired = await db.select().from(archivedItems).where(lt(archivedItems.deletedAt, cutoff))

  for (const item of expired) {
    if (item.blobPathname) {
      try {
        await del(item.blobPathname)
      } catch {
        // ignore blob deletion errors, still remove the row
      }
    }
  }

  if (expired.length > 0) {
    await db.delete(archivedItems).where(lt(archivedItems.deletedAt, cutoff))
  }
  return expired.length
}
