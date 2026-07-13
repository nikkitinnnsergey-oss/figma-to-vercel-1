export type Piece = {
  id: string
  title: string
  artist: string
  crew: string
  crew2?: string
  year: number
  location: string
  type: string
  image: string
  inSlideshow?: boolean
}

// Максимальное число художников на одной работе. Используется единообразно
// в редакторе галереи, админке, мультизагрузке и публичной форме.
export const MAX_ARTISTS = 15

// Единое имя для работ с неизвестным автором — отображается везде в интерфейсе.
export const UNKNOWN_AUTHOR = "unknown authors"

// Несколько художников хранятся в одном поле `artist` строкой через запятую.
// Эти хелперы превращают её в массив имён и обратно.
export function splitArtists(value: string | null | undefined): string[] {
  if (!value) return []
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "—")
}

export function joinArtists(values: (string | null | undefined)[]): string {
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of values) {
    const name = (v ?? "").trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out.join(", ")
}

// Художник и его команды хранятся позиционно: `artist` = "Kabel, KK" и
// `crew` = "SAR, XYZ" — индексы совпадают (Kabel ↔ SAR, KK ↔ XYZ).
//
// У одного художника может быть НЕСКОЛЬКО команд. Поскольку запятая уже
// разделяет пары (художников), команды внутри одной ячейки хранятся через "/"
// ("SAR/WPC"). В интерфейсе пользователь вводит их привычно через запятую —
// разбор ниже принимает и запятую, и слэш. Старые данные слэшей не содержат,
// поэтому формат обратно совместим.

// Разбить поле команд по позициям художников (ячейка может содержать "SAR/WPC").
function splitCrewsAligned(value: string | null | undefined): string[] {
  if (!value) return []
  return value.split(",").map((s) => {
    const t = s.trim()
    return t === "—" ? "" : t
  })
}

// Отдельные команды из одной ячейки: принимает и "/", и запятую как разделитель.
export function crewsInCell(cell: string | null | undefined): string[] {
  if (!cell) return []
  return cell
    .split(/[,/]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "—")
}

// Все уникальные команды работы (для фильтров и агрегаций), включая устаревшее crew2.
export function pieceCrews(piece: { crew?: string | null; crew2?: string | null }): string[] {
  const all = [
    ...splitCrewsAligned(piece.crew).flatMap((cell) => crewsInCell(cell)),
    ...(piece.crew2 ? [piece.crew2] : []),
  ]
  const seen = new Set<string>()
  const out: string[] = []
  for (const c of all) {
    const name = (c ?? "").trim()
    if (!name || name === "—") continue
    if (seen.has(name)) continue
    seen.add(name)
    out.push(name)
  }
  return out
}

// Позиционный разбор поля художников: сохраняет "" для placeholder "—",
// чтобы выравнивание с командами не ломалось. Для агрегаций (списки
// художников, фильтры) используйте splitArtists — он "—" отбрасывает.
function splitArtistsAligned(value: string | null | undefined): string[] {
  if (!value) return []
  return value.split(",").map((s) => {
    const t = s.trim()
    return t === "—" ? "" : t
  })
}

// Пары «художник → команды», выровненные по позиции. Строка сохраняется, если
// заполнен художник ИЛИ команда (художник "—" означает «только команда»).
// Поле `crew` — человекочитаемое ("SAR, WPC"), готовое для показа и для
// инпутов. Отдельные команды доставайте через `crewsInCell(pair.crew)`.
export function artistCrewPairs(
  artist: string | null | undefined,
  crew: string | null | undefined,
): { artist: string; crew: string }[] {
  const artists = splitArtistsAligned(artist)
  const cells = splitCrewsAligned(crew)
  const n = Math.max(artists.length, cells.length)
  const out: { artist: string; crew: string }[] = []
  for (let i = 0; i < n; i++) {
    const name = artists[i] ?? ""
    const crews = crewsInCell(cells[i]).join(", ")
    if (!name && !crews) continue
    out.push({ artist: name, crew: crews })
  }
  return out
}

// Плейсхолдер неизвестного автора в любых написаниях ("unknown author",
// "UNKNOWN AUTHORS", "?") — такие токены не являются настоящими именами.
export function isUnknownName(value: string | null | undefined): boolean {
  const v = (value ?? "").trim().toLowerCase()
  return v === "" || v === "—" || v === "?" || v === "unknown author" || v === "unknown authors"
}

// Пары «художник → команды» для ОТОБРАЖЕНИЯ: чистит мусорные данные, чтобы
// художники и команды не путались в подписях.
// - плейсхолдеры "unknown author" не показываются как команды (внутри скобок);
// - повторные плейсхолдеры-художники схлопываются (их команды объединяются);
// - дубликаты настоящих художников объединяются без учёта регистра;
// - если после чистки не осталось ни одного имени и ни одной команды,
//   возвращается одна пара с UNKNOWN_AUTHOR.
// Хранимые строки не меняет — это только презентационный слой.
export function displayPairs(
  artist: string | null | undefined,
  crew: string | null | undefined,
): { artist: string; crew: string }[] {
  const out: { artist: string; crews: string[] }[] = []
  for (const pair of artistCrewPairs(artist, crew)) {
    const name = isUnknownName(pair.artist) ? "" : pair.artist
    const crews = crewsInCell(pair.crew).filter((c) => !isUnknownName(c))
    if (!name && crews.length === 0) continue
    // Дубликат художника (или очередной безымянный плейсхолдер с командами) —
    // объединяем команды с уже существующей парой.
    const existing = out.find((p) => p.artist.toLowerCase() === name.toLowerCase())
    if (existing) {
      for (const c of crews) {
        if (!existing.crews.some((x) => x.toLowerCase() === c.toLowerCase())) existing.crews.push(c)
      }
      continue
    }
    out.push({ artist: name, crews })
  }
  if (out.length === 0) return [{ artist: UNKNOWN_AUTHOR, crew: "" }]
  return out.map((p) => ({ artist: p.artist, crew: p.crews.join(", ") }))
}

// Собрать выровненные массивы имён/команд в строки для хранения.
// Строка сохраняется, если есть художник ИЛИ команда: для «только команды»
// в поле художника пишется placeholder "—" (агрегации его игнорируют).
// Несколько команд одного художника нормализуются в "SAR/WPC".
export function joinPairs(
  artistValues: (string | null | undefined)[],
  crewValues: (string | null | undefined)[],
): { artist: string; crew: string } {
  const artistsOut: string[] = []
  const crewsOut: string[] = []
  const n = Math.max(artistValues.length, crewValues.length)
  for (let i = 0; i < n; i++) {
    const rawName = (artistValues[i] ?? "").trim()
    const name = rawName === "—" ? "" : rawName
    // Уникализируем команды ячейки и склеиваем через "/".
    const crews: string[] = []
    for (const c of crewsInCell(crewValues[i])) {
      if (!crews.some((x) => x.toLowerCase() === c.toLowerCase())) crews.push(c)
    }
    if (!name && crews.length === 0) continue
    artistsOut.push(name || "—")
    crewsOut.push(crews.join("/"))
  }
  return { artist: artistsOut.join(", "), crew: crewsOut.join(", ") }
}

export const PIECES: Piece[] = [
  { id: "p1", title: "Reutovo Burner", artist: "УСБИ", crew: "INTRO", year: 2003, location: "ст. Реутово", type: "panel", image: "https://images.unsplash.com/photo-1551913902-c92207136625?w=900" },
  { id: "p2", title: "Wholecar #1", artist: "ROKEY", crew: "INTRO", year: 2007, location: "депо Железнодорожная", type: "wholecar", image: "https://images.unsplash.com/photo-1561059488-916d69792237?w=900" },
  { id: "p3", title: "Kupavna Tag Wall", artist: "DEER", crew: "AGRES", year: 2011, location: "ст. Купавна", type: "tag", image: "https://images.unsplash.com/photo-1572639774970-7b85ae8b9a08?w=900" },
  { id: "p4", title: "Электричка ЭР2", artist: "BASD", crew: "ABTX", year: 2014, location: "перегон Кучино-Железнодорожная", type: "wholecar", image: "https://images.unsplash.com/photo-1499781350541-7783f6c6a0c8?w=900" },
  { id: "p5", title: "Throw-up серия", artist: "XAMS", crew: "SHADE", year: 2017, location: "ст. Балашиха", type: "throw-up", image: "https://images.unsplash.com/photo-1572507093724-3a4f59cdd72a?w=900" },
  { id: "p6", title: "Piece под мостом", artist: "ROBS", crew: "INTRO", year: 2019, location: "ст. Никольское", type: "piece", image: "https://images.unsplash.com/photo-1605721911519-3dfeb3be25e7?w=900" },
  { id: "p7", title: "Ночной налёт", artist: "BZE", crew: "REBUS", year: 2021, location: "депо Реутово", type: "freight", image: "https://images.unsplash.com/photo-1567095761054-7a02e69e5c43?w=900" },
  { id: "p8", title: "Цвет 86", artist: "BZE", crew: "REBUS", year: 2023, location: "перегон Фрязево", type: "piece", image: "https://images.unsplash.com/photo-1517816743773-6e0fd518b4a6?w=900" },
  { id: "p9", title: "Train Bombing", artist: "POWER", crew: "REBUS", year: 2024, location: "ст. Кучино", type: "wholecar", image: "https://images.unsplash.com/photo-1533421644343-45b6a76876c0?w=900" },
  { id: "p10", title: "Свежак", artist: "ВЕДРО", crew: "KGM", year: 2025, location: "ст. Электроугли", type: "throw-up", image: "https://images.unsplash.com/photo-1547756536-cde3673fa2e5?w=900" },
  { id: "p11", title: "Stencil Series", artist: "ВЕДРО", crew: "CGS", year: 2022, location: "ст. Горьковская", type: "piece", image: "https://images.unsplash.com/photo-1571079570759-18ba5d513576?w=900" },
  { id: "p12", title: "Раритет 2001", artist: "ВЕДРО", crew: "AES", year: 2001, location: "ст. Новогиреево", type: "piece", image: "https://images.unsplash.com/photo-1561059489-1c39b1a35d76?w=900" },
]

export const HERO_IMAGES = ["/hero/train-1.png", "/hero/train-2.png", "/hero/train-3.png", "/hero/train-4.png"]

export type Video = {
  id: string
  title: string
  author: string
  year: number
  platform: string
  url: string
  thumbnail: string
}

export const VIDEOS: Video[] = [
  { id: "v1", title: "Ночной налёт на депо", author: "INTRO", year: 2021, platform: "youtube", url: "https://youtube.com", thumbnail: "/videos/video-1.png" },
  { id: "v2", title: "Wholecar за 4 минуты", author: "REBUS", year: 2022, platform: "youtube", url: "https://youtube.com", thumbnail: "/videos/video-2.png" },
  { id: "v3", title: "Bombing перегон", author: "AGRES", year: 2023, platform: "vimeo", url: "https://vimeo.com", thumbnail: "/videos/video-3.png" },
  { id: "v4", title: "Хроники Горьковского", author: "ABTX", year: 2024, platform: "youtube", url: "https://youtube.com", thumbnail: "/videos/video-4.png" },
]

export const TYPES = [
  { id: "all", label: "ВСЁ" },
  { id: "piece", label: "PIECE" },
  { id: "panel", label: "PANEL" },
  { id: "wholecar", label: "WHOLECAR" },
  { id: "character", label: "CHARACTER" },
  { id: "atmosphere", label: "ATMOSPHERE" },
  { id: "throw-up", label: "THROW-UP" },
  { id: "freight", label: "FREIGHT" },
  { id: "tag", label: "TAG" },
]

// Тип работы по умолчанию для новых загрузок.
export const DEFAULT_TYPE = "piece"

// У одной работы может быть НЕСКОЛЬКО типов (например "piece" и "character").
// Они хранятся в одном текстовом поле `type` строкой через запятую —
// это обратно совместимо со старыми записями, где тип был один.

// Раз��брать поле `type` в массив id-типов.
export function splitTypes(value: string | null | undefined): string[] {
  if (!value) return []
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "all")
}

// Собрать массив id-типов в строку для хранения, сохраняя порядок из TYPES
// и убирая дубликаты.
export function joinTypes(ids: (string | null | undefined)[]): string {
  const set = new Set(ids.map((i) => (i ?? "").trim()).filter(Boolean))
  return TYPES.filter((t) => t.id !== "all" && set.has(t.id))
    .map((t) => t.id)
    .join(",")
}

// Человекочитаемые метки типов работы: "piece,character" → "PIECE, CHARACTER".
export function typeLabels(value: string | null | undefined): string {
  return splitTypes(value)
    .map((id) => TYPES.find((t) => t.id === id)?.label ?? id.toUpperCase())
    .join(", ")
}

// Есть ли у работы указанный тип (для фильтрации).
export function pieceHasType(value: string | null | undefined, id: string): boolean {
  return splitTypes(value).includes(id)
}

// Для атмосферных фотографий художник и команда могут быть не указаны.
export function isAtmosphere(value: string | null | undefined): boolean {
  return pieceHasType(value, "atmosphere")
}

export const CREWS_LIST = [
  { name: "INTRO" },
  { name: "AGRES" },
  { name: "ABTX" },
  { name: "SHADE" },
  { name: "REBUS" },
  { name: "KGM" },
  { name: "CGS" },
  { name: "AES" },
  { name: "CTS" },
  { name: "DKS" },
]

// Станции Горьковского направления (Москва-Курская → Пету��ки) — подсказки для поля «Локация».
export const LOCATIONS = [
  "Москва-Курская",
  "Серп и Молот",
  "Нижегородская (Карачарово)",
  "Чухлинка",
  "Кусково",
  "Новогиреево",
  "Реутов",
  "Никольское",
  "Салтыковская",
  "Кучино",
  "Ольгино",
  "Железнодорожная",
  "Чёрное",
  "Заря",
  "Купавна",
  "Вишняков�� (33-й километр)",
  "Электроугли",
  "Поселок Воровского (43-й километр)",
  "Храпуново",
  "Есино",
  "Фрязево",
  "Казанское",
  "Вохна",
  "Павловский Посад",
  "Назарьево",
  "Дрезна",
  "Кабаново",
  "87-й километр",
  "Орехово-Зуево",
  "Крутое",
  "Войново",
  "Усад",
  "Глубоково",
  "Покров",
  "113-й километр",
  "Омутище",
  "Леоново",
  "Петушки",
]

export const MONO = { fontFamily: "'Courier New', monospace" }
export const IMPACT = { fontFamily: "'Impact', 'Arial Black', sans-serif" }
