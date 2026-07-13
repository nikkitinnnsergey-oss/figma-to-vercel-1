"use client"

import type React from "react"
import { useMemo, useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Filter, X } from "lucide-react"
import {
  PIECES,
  TYPES,
  MONO,
  IMPACT,
  splitArtists,
  displayPairs,
  crewsInCell,
  pieceCrews,
  pieceHasType,
  typeLabels,
  type Piece,
} from "@/lib/pieces-data"
import { thumb } from "@/lib/img"

// Показывает подписи «Художник (Команда)» для каждой связанной пары.
// Художник — белым, команда — лаймовым в скобках. Год добавляется, если задан.
// displayPairs чистит мусорные данные (повторные "unknown author",
// плейсхолдеры в поле команд), чтобы художники и команды не путались.
function PieceCredit({ piece, withYear }: { piece: Piece; withYear?: boolean }) {
  const pairs = displayPairs(piece.artist, piece.crew)
  return (
    <>
      {pairs.map((p, i) => {
        // У художника может быть несколько команд ("SAR, WPC") — каждая ведёт
        // на страницу галереи, отфильтрованную по этой команде.
        const crews = crewsInCell(p.crew)
        return (
        <span key={`${p.artist}-${i}`}>
          {i > 0 ? " · " : ""}
          {p.artist ? (
            <Link
              href={`/gallery?artist=${encodeURIComponent(p.artist)}`}
              onClick={(e) => e.stopPropagation()}
              className="hover:text-lime-400 hover:underline"
            >
              {p.artist}
            </Link>
          ) : null}
          {crews.length > 0 ? (
              <span className="text-lime-400">
                {p.artist ? " (" : ""}
                {crews.map((c, j) => (
                  <span key={c}>
                    {j > 0 ? ", " : ""}
                    <Link
                      href={`/gallery?crew=${encodeURIComponent(c)}`}
                      onClick={(e) => e.stopPropagation()}
                      className="hover:text-lime-300 hover:underline"
                    >
                      {c}
                    </Link>
                  </span>
                ))}
                {p.artist ? ")" : ""}
              </span>
            ) : null}
          </span>
        )
      })}
      {withYear && piece.year ? ` · ${piece.year}` : ""}
    </>
  )
}
import { ZoomableImage } from "@/components/zoomable-image"
import { AdminAddPieceButton, AdminPieceControls } from "@/components/admin-inline"

type Sort = "random" | "year-desc" | "year-asc" | "artist" | "crew"

export function Gallery({
  items = PIECES,
  initialCrew,
  initialArtist,
  isAdmin = false,
  crewNames = [],
  artistNames = [],
}: {
  items?: Piece[]
  initialCrew?: string
  initialArtist?: string
  isAdmin?: boolean
  crewNames?: string[]
  artistNames?: string[]
}) {
  const [artist, setArtist] = useState<string>(initialArtist ?? "all")
  const [crew, setCrew] = useState<string>(initialCrew ?? "all")
  const [year, setYear] = useState<string>("all")
  const [type, setType] = useState<string>("all")
  const [sort, setSort] = useState<Sort>("random")

  // Shuffle once per page load so the grid looks different every visit.
  // Initialised with the original order so SSR and the first client render
  // produce identical HTML (no hydration mismatch). The shuffle happens in
  // useEffect which only runs on the client after hydration is complete.
  const [shuffledItems, setShuffledItems] = useState(items)
  useEffect(() => {
    setShuffledItems([...items].sort(() => 0.5 - Math.random()))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [selected, setSelected] = useState<Piece | null>(null)

  // Filter options are derived from the *original* items so their order is
  // identical on the server and client — this prevents hydration mismatches
  // caused by the shuffle that runs in useEffect after hydration.
  const artists = useMemo(() => {
    const set = new Set<string>()
    items.forEach((p) => splitArtists(p.artist).forEach((name) => set.add(name)))
    return ["all", ...Array.from(set)]
  }, [items])
  const crews = useMemo(() => {
    const set = new Set<string>()
    items.forEach((p) => pieceCrews(p).forEach((c) => set.add(c)))
    return ["all", ...Array.from(set)]
  }, [items])
  const years = useMemo(
    () => [
      "all",
      // Отбрасываем работы без года (year === 0), чтобы "0" не попадал в фильтр.
      ...Array.from(new Set(items.filter((p) => p.year > 0).map((p) => String(p.year)))).sort((a, b) => +b - +a),
    ],
    [items],
  )

  const filtered = useMemo(() => {
    const out = shuffledItems.filter(
      (p) =>
        (artist === "all" || splitArtists(p.artist).includes(artist)) &&
        (crew === "all" || pieceCrews(p).includes(crew)) &&
        (year === "all" || String(p.year) === year) &&
        (type === "all" || pieceHasType(p.type, type)),
    )
    if (sort === "random") return out
    return out.sort((a, b) => {
      if (sort === "year-desc") return b.year - a.year
      if (sort === "year-asc") return a.year - b.year
      if (sort === "artist") return a.artist.localeCompare(b.artist)
      return a.crew.localeCompare(b.crew)
    })
  }, [shuffledItems, artist, crew, year, type, sort])

  return (
    <section id="gallery" className="border-b border-lime-400/20 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-20 grid grid-cols-2 gap-6 md:grid-cols-4">
          {[
            { k: String(items.length), v: "работ в архиве" },
            { k: "+100", v: "художников" },
            { k: "+20", v: "команд" },
            { k: "25", v: "лет хроники" },
          ].map((s) => (
            <div key={s.v} className="border-l-2 border-lime-400 pl-4">
              <div className="text-white" style={{ ...IMPACT, fontSize: 42, lineHeight: 1 }}>
                {s.k}
              </div>
              <div className="mt-1 tracking-wider text-white/50" style={{ ...MONO, fontSize: 11 }}>
                {s.v}
              </div>
            </div>
          ))}
        </div>

        <SectionTitle eyebrow="01 / архив" title="Галерея" />

        {isAdmin && (
          <div className="mt-6">
            <AdminAddPieceButton
              defaultCrew={crew !== "all" ? crew : initialCrew}
              defaultArtist={artist !== "all" ? artist : initialArtist}
              crewOptions={crewNames}
              artistOptions={artistNames}
            />
          </div>
        )}

        <div className="mt-10 flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <button
              key={t.id}
              onClick={() => setType(t.id)}
              className={`border px-3 py-1.5 tracking-widest transition ${
                type === t.id
                  ? "border-lime-400 bg-lime-400 text-black"
                  : "border-white/20 text-white/70 hover:border-lime-400 hover:text-lime-400"
              }`}
              style={{ ...MONO, fontSize: 11 }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <FilterSelect icon label="Год" value={year} onChange={setYear} options={years} />
          <FilterSelect label="Художник" value={artist} onChange={setArtist} options={artists} />
          <FilterSelect label="Команда" value={crew} onChange={setCrew} options={crews} />
          <FilterSelect
            label="Сортировка"
            value={sort}
            onChange={(v) => setSort(v as Sort)}
              options={["random", "year-desc", "year-asc", "artist", "crew"]}
              display={{
                random: "случайно",
                "year-desc": "новые → старые",
              "year-asc": "старые → новые",
              artist: "по художнику",
              crew: "по команде",
            }}
          />
        </div>

        <div className="mt-4 text-white/40" style={{ ...MONO, fontSize: 12 }}>
          найдено: {filtered.length}
        </div>

        <GalleryGrid
          items={filtered}
          onOpen={setSelected}
          isAdmin={isAdmin}
          crewNames={crewNames}
          artistNames={artistNames}
        />
        {filtered.length === 0 && (
          <div
            className="mt-10 border border-dashed border-white/20 p-10 text-center text-white/40"
            style={MONO}
          >
            {"// ничего не найдено"}
          </div>
        )}
      </div>

      {selected && <Lightbox piece={selected} onClose={() => setSelected(null)} />}
    </section>
  )
}

function Lightbox({ piece, onClose }: { piece: Piece; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95"
      role="dialog"
      aria-modal="true"
      aria-label={piece.title}
      onClick={onClose}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
        <div className="min-w-0">
          <div className="max-w-full whitespace-normal break-words pr-2 text-white/60" style={{ ...MONO, fontSize: 12 }}>
            <PieceCredit piece={piece} />
            {piece.year ? ` · ${piece.year}` : ""}
            {piece.location ? ` · ${piece.location}` : ""}
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Закрыть"
          className="ml-4 flex h-10 w-10 shrink-0 items-center justify-center border border-white/20 text-white transition hover:border-lime-400 hover:text-lime-400"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <ZoomableImage src={piece.image || "/placeholder.svg"} alt={piece.title} crossOrigin="anonymous" />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Ratio helpers
// ---------------------------------------------------------------------------

// Tolerance: ±12% around the target ratio.
// 4:3 = 1.333…  →  accept [1.17, 1.52]
// 3:4 = 0.750…  →  accept [0.66, 0.86]
function classifyRatio(w: number, h: number): "landscape" | "portrait" | "other" {
  if (h === 0) return "other"
  const r = w / h
  if (r >= 1.17 && r <= 1.52) return "landscape"
  if (r >= 0.66 && r <= 0.86) return "portrait"
  return "other"
}

// ---------------------------------------------------------------------------
// GalleryGrid — groups items into portrait+4×landscape feature blocks,
// then renders remaining items in a standard 3-column grid.
// ---------------------------------------------------------------------------

type Orientation = "landscape" | "portrait" | "other" | "unknown"

export function GalleryGrid({
  items,
  onOpen,
  isAdmin,
  crewNames,
  artistNames,
}: {
  items: Piece[]
  onOpen: (p: Piece) => void
  isAdmin: boolean
  crewNames: string[]
  artistNames: string[]
}) {
  // Track natural orientation for each piece id once the img loads.
  const [orientations, setOrientations] = useState<Map<string, Orientation>>(new Map())

  const setOrientation = useCallback((id: string, o: Orientation) => {
    setOrientations((prev) => {
      if (prev.get(id) === o) return prev
      const next = new Map(prev)
      next.set(id, o)
      return next
    })
  }, [])

  const adminControls = (p: Piece) =>
    isAdmin ? <AdminPieceControls piece={p} crewOptions={crewNames} artistOptions={artistNames} /> : null

  // Build blocks once orientations are known.
  // A "feature block" = 1 portrait (left, row-spanning) + 4 non-portrait.
  // Everything else is collected into "row" blocks rendered as a 3-column grid.
  // Items whose orientation is still "unknown" are treated as "other" for layout.
  const blocks: Array<
    | { type: "feature"; portrait: Piece; rest: [Piece, Piece, Piece, Piece] }
    | { type: "row"; pieces: Piece[] }
  > = []

  const remaining = [...items]
  let currentRow: Piece[] = []
  const flushRow = () => {
    if (currentRow.length > 0) {
      blocks.push({ type: "row", pieces: currentRow })
      currentRow = []
    }
  }

  while (remaining.length > 0) {
    const portraitIdx = remaining.findIndex((p) => (orientations.get(p.id) ?? "unknown") === "portrait")
    // Only form a feature block if there are ≥4 non-portrait items around it.
    if (portraitIdx !== -1) {
      const nonPortrait = remaining.filter((_, i) => i !== portraitIdx)
      if (nonPortrait.length >= 4) {
        flushRow() // close any accumulated plain row before the feature block
        const portrait = remaining[portraitIdx]
        remaining.splice(portraitIdx, 1)
        const four = remaining.splice(0, 4) as [Piece, Piece, Piece, Piece]
        blocks.push({ type: "feature", portrait, rest: four })
        continue
      }
    }
    // No eligible feature block — accumulate into the current plain row.
    currentRow.push(remaining.shift()!)
  }
  flushRow()

  return (
    <div className="mt-6 space-y-4">
      {blocks.map((block, bi) => {
        if (block.type === "row") {
          return (
            <div key={`row-${bi}`} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 items-start">
              {block.pieces.map((p) => (
                <PieceCard
                  key={p.id}
                  piece={p}
                  onOpen={() => onOpen(p)}
                  adminControls={adminControls(p)}
                  onOrientation={setOrientation}
                />
              ))}
            </div>
          )
        }

        // Feature block: portrait left (col-span-1 row-span-2) + 2×2 grid right.
        return (
          <div
            key={`feat-${bi}`}
            className="grid gap-4"
            style={{ gridTemplateColumns: "1fr 2fr", gridTemplateRows: "auto" }}
          >
            {/* Portrait — left, spans full height via align-self stretch.
                Uses "fill" so the 3:4 image is fitted (object-contain), not cropped. */}
            <div className="row-span-2 self-stretch">
              <PieceCard
                piece={block.portrait}
                onOpen={() => onOpen(block.portrait)}
                adminControls={adminControls(block.portrait)}
                onOrientation={setOrientation}
                fill
              />
            </div>
            {/* 2×2 landscape grid on the right */}
            <div className="grid grid-cols-2 gap-4">
              {block.rest.map((p) => (
                <PieceCard
                  key={p.id}
                  piece={p}
                  onOpen={() => onOpen(p)}
                  adminControls={adminControls(p)}
                  onOrientation={setOrientation}
                  forceAspect="4/3"
                />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// PieceCard
// ---------------------------------------------------------------------------

function PieceCard({
  piece,
  onOpen,
  adminControls,
  onOrientation,
  forceAspect,
  fill,
}: {
  piece: Piece
  onOpen: () => void
  adminControls?: React.ReactNode
  onOrientation?: (id: string, o: Orientation) => void
  // When set, always use this aspect ratio with object-cover (layout override).
  forceAspect?: "4/3" | "3/4"
  // When true, the image fills the card's full height and is fitted with
  // object-contain (no crop) — used for the portrait in a feature block.
  fill?: boolean
}) {
  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    const o = classifyRatio(img.naturalWidth, img.naturalHeight)
    onOrientation?.(piece.id, o)
  }

  const coverClass = "absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
  const aspectStyle = forceAspect
    ? { aspectRatio: forceAspect.replace("/", " / ") }
    : { aspectRatio: "4 / 3" }

  return (
    <article
      onClick={onOpen}
      className="group relative flex h-full cursor-pointer flex-col overflow-hidden border border-white/10 bg-black transition hover:border-lime-400/60"
    >
      {adminControls}
      <div
        className="relative flex-1 overflow-hidden"
        style={forceAspect ? aspectStyle : fill ? { minHeight: 0 } : undefined}
      >
        {fill ? (
          // Fill parent height, fit the whole image without cropping.
          <img
            src={thumb(piece.image, 800)}
            alt={piece.title}
            crossOrigin="anonymous"
            loading="lazy"
            decoding="async"
            onLoad={handleLoad}
            className="absolute inset-0 h-full w-full object-contain transition duration-700 group-hover:scale-105"
          />
        ) : forceAspect ? (
          <img
            src={thumb(piece.image, 800)}
            alt={piece.title}
            crossOrigin="anonymous"
            loading="lazy"
            decoding="async"
            onLoad={handleLoad}
            className={coverClass}
          />
        ) : (
          // No forced aspect — render naturally (block w-full), no crop.
          <img
            src={thumb(piece.image, 800)}
            alt={piece.title}
            crossOrigin="anonymous"
            loading="lazy"
            decoding="async"
            onLoad={handleLoad}
            className="block w-full transition duration-700 group-hover:scale-105"
          />
        )}
        {piece.year ? (
          <div
            className="absolute left-0 top-0 bg-lime-400 px-2 py-1 text-black"
            style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em" }}
          >
            {piece.year}
          </div>
        ) : null}
        <div
          className="absolute right-0 top-0 bg-black/80 px-2 py-1 uppercase tracking-widest text-fuchsia-400"
          style={{ ...MONO, fontSize: 10 }}
        >
          {typeLabels(piece.type) || piece.type}
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between text-white/60" style={{ ...MONO, fontSize: 12 }}>
          <span>
            <PieceCredit piece={piece} withYear />
          </span>
        </div>
        <div className="mt-1 text-white/40" style={{ ...MONO, fontSize: 11 }}>
          {piece.location}
        </div>
      </div>
    </article>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  display,
  icon,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: string[]
  display?: Record<string, string>
  icon?: boolean
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center gap-1 tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
        {icon && <Filter className="h-3 w-3" />} {label.toUpperCase()}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
        style={{ ...MONO, fontSize: 13 }}
      >
        {options.map((o) => (
          <option key={o} value={o} className="bg-black">
            {o === "all" ? "— все —" : (display?.[o] ?? o)}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="flex items-end justify-between border-b border-white/10 pb-4">
      <div>
        <div className="uppercase tracking-[0.4em] text-lime-400" style={{ ...MONO, fontSize: 11 }}>
          {eyebrow}
        </div>
        <h2
          className="mt-2 text-white"
          style={{
            ...IMPACT,
            fontSize: "clamp(40px, 6vw, 72px)",
            lineHeight: 1,
            textTransform: "uppercase",
            letterSpacing: "-0.01em",
          }}
        >
          {title}
        </h2>
      </div>
    </div>
  )
}
