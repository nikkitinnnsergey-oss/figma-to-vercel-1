import { db } from "@/lib/db"
import { artists, crews, pieceArtists, pieceCrewLinks } from "@/lib/db/schema"
import { sql, eq, inArray } from "drizzle-orm"
import { artistCrewPairs, crewsInCell, joinPairs, UNKNOWN_AUTHOR } from "@/lib/pieces-data"

// ---- Канонизация имён художников и команд ----
//
// Имена в `pieces.artist` / `pieces.crew` — позиционные строки. Чтобы при
// 1000+ работ не плодились дубликаты вида «SANE» / «Sane» / «SANE », каждое
// имя при записи ищется в реестре (`artists` / `crews`) без учёта регистра:
// найдено — берётся каноничное написание из реестра, нет — создаётся новая
// запись. Параллельно заполняются связи piece_artists / piece_crews, по
// которым работают фильтры, подсчёты и слияние дубликатов.

// Плейсхолдеры, которые не считаются настоящими именами и не попадают в реестр.
function isRealName(name: string): boolean {
  const n = name.trim()
  if (!n || n === "—" || n === "?") return false
  return n.toLowerCase() !== UNKNOWN_AUTHOR.toLowerCase()
}

type Resolved = { id: number; name: string }

// Найти (или создать) записи реестра для набора имён, без учёта регистра.
// Возвращает Map: lower(имя) → { id, каноничное имя }.
async function resolveNames(kind: "artist" | "crew", names: string[]): Promise<Map<string, Resolved>> {
  const table = kind === "artist" ? artists : crews
  const unique: string[] = []
  const seen = new Set<string>()
  for (const raw of names) {
    const name = raw.trim()
    if (!isRealName(name)) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(name)
  }
  const result = new Map<string, Resolved>()
  if (unique.length === 0) return result

  const lowers = unique.map((n) => n.toLowerCase())
  const existing = await db
    .select({ id: table.id, name: table.name })
    .from(table)
    .where(inArray(sql`LOWER(${table.name})`, lowers))
  for (const row of existing) result.set(row.name.toLowerCase(), row)

  for (const name of unique) {
    const key = name.toLowerCase()
    if (result.has(key)) continue
    const inserted = await db.insert(table).values({ name }).onConflictDoNothing().returning({ id: table.id, name: table.name })
    if (inserted.length > 0) {
      result.set(key, inserted[0])
    } else {
      // Гонка: другая запись успела вставить это имя — перечитываем.
      const [again] = await db
        .select({ id: table.id, name: table.name })
        .from(table)
        .where(sql`LOWER(${table.name}) = ${key}`)
      if (again) result.set(key, again)
    }
  }
  return result
}

export type CanonicalPayload = {
  artist: string
  crew: string | null
  crew2: string | null
  artistIds: number[]
  crewIds: number[]
}

// Канонизировать строки художников/команд перед записью работы:
// каждое имя приводится к каноничному написанию из реестра (или создаётся),
// возвращаются пересобранные строки и id для связей.
export async function canonicalizePiecePayload(
  artist: string | null | undefined,
  crew: string | null | undefined,
  crew2?: string | null,
): Promise<CanonicalPayload> {
  const pairs = artistCrewPairs(artist, crew)
  const crew2Cells = crewsInCell(crew2)

  const artistMap = await resolveNames("artist", pairs.map((p) => p.artist))
  const crewMap = await resolveNames("crew", [...pairs.flatMap((p) => crewsInCell(p.crew)), ...crew2Cells])

  const canon = (map: Map<string, Resolved>, name: string) => map.get(name.trim().toLowerCase())?.name ?? name.trim()

  const joined = joinPairs(
    pairs.map((p) => (isRealName(p.artist) ? canon(artistMap, p.artist) : p.artist)),
    pairs.map((p) => crewsInCell(p.crew).map((c) => canon(crewMap, c)).join(", ")),
  )
  const canonCrew2 = crew2Cells.map((c) => canon(crewMap, c)).join("/") || null

  // Если художников нет вовсе (атмосфера/неизвестный автор), исходная строка
  // сохраняется как есть — joinPairs вернул бы пустую строку.
  const artistOut = joined.artist || (artist ?? "").trim()

  return {
    artist: artistOut,
    crew: joined.crew || null,
    crew2: canonCrew2,
    artistIds: [...artistMap.values()].map((v) => v.id),
    crewIds: [...new Set([...crewMap.values()].map((v) => v.id))],
  }
}

// Перезаписать связи работы в piece_artists / piece_crews.
export async function syncPieceEntities(pieceId: number, artistIds: number[], crewIds: number[]) {
  await db.delete(pieceArtists).where(eq(pieceArtists.pieceId, pieceId))
  await db.delete(pieceCrewLinks).where(eq(pieceCrewLinks.pieceId, pieceId))
  if (artistIds.length > 0) {
    await db.insert(pieceArtists).values(artistIds.map((artistId) => ({ pieceId, artistId }))).onConflictDoNothing()
  }
  if (crewIds.length > 0) {
    await db.insert(pieceCrewLinks).values(crewIds.map((crewId) => ({ pieceId, crewId }))).onConflictDoNothing()
  }
}

// Удалить связи работы (при удалении/архивировании).
export async function removePieceEntities(pieceId: number) {
  await db.delete(pieceArtists).where(eq(pieceArtists.pieceId, pieceId))
  await db.delete(pieceCrewLinks).where(eq(pieceCrewLinks.pieceId, pieceId))
}

// Пересинхронизировать связи одной работы по её текущим строкам
// (используется после восстановления из архива и в бэкфилле).
export async function resyncPieceEntities(piece: {
  id: number
  artist: string | null
  crew: string | null
  crew2: string | null
}): Promise<CanonicalPayload> {
  const payload = await canonicalizePiecePayload(piece.artist, piece.crew, piece.crew2)
  await syncPieceEntities(piece.id, payload.artistIds, payload.crewIds)
  return payload
}
