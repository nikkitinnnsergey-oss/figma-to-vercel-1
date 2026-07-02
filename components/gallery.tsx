"use client"

import { useMemo, useState, useEffect, useRef } from "react"
import { Filter, X } from "lucide-react"
import { PIECES, TYPES, MONO, IMPACT, type Piece } from "@/lib/pieces-data"

type Sort = "year-desc" | "year-asc" | "artist" | "crew"

export function Gallery({
  items = PIECES,
  initialCrew,
  initialArtist,
}: {
  items?: Piece[]
  initialCrew?: string
  initialArtist?: string
}) {
  const [artist, setArtist] = useState<string>(initialArtist ?? "all")
  const [crew, setCrew] = useState<string>(initialCrew ?? "all")
  const [year, setYear] = useState<string>("all")
  const [type, setType] = useState<string>("all")
  const [sort, setSort] = useState<Sort>("year-desc")
  const [selected, setSelected] = useState<Piece | null>(null)

  const artists = useMemo(() => ["all", ...Array.from(new Set(items.map((p) => p.artist)))], [items])
  const crews = useMemo(() => ["all", ...Array.from(new Set(items.map((p) => p.crew)))], [items])
  const years = useMemo(
    () => ["all", ...Array.from(new Set(items.map((p) => String(p.year)))).sort((a, b) => +b - +a)],
    [items],
  )

  const filtered = useMemo(() => {
    const out = items.filter(
      (p) =>
        (artist === "all" || p.artist === artist) &&
        (crew === "all" || p.crew === crew) &&
        (year === "all" || String(p.year) === year) &&
        (type === "all" || p.type === type),
    )
    return out.sort((a, b) => {
      if (sort === "year-desc") return b.year - a.year
      if (sort === "year-asc") return a.year - b.year
      if (sort === "artist") return a.artist.localeCompare(b.artist)
      return a.crew.localeCompare(b.crew)
    })
  }, [items, artist, crew, year, type, sort])

  return (
    <section id="gallery" className="border-b border-lime-400/20 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-20 grid grid-cols-2 gap-6 md:grid-cols-4">
          {[
            { k: "240+", v: "работ в архиве" },
            { k: "36", v: "художников" },
            { k: "8", v: "команд" },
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
            options={["year-desc", "year-asc", "artist", "crew"]}
            display={{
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

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <PieceCard key={p.id} piece={p} onOpen={() => setSelected(p)} />
          ))}
        </div>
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
          <h3 className="truncate text-white" style={{ ...IMPACT, fontSize: 24, letterSpacing: "0.02em" }}>
            {piece.title.toUpperCase()}
          </h3>
          <div className="mt-1 truncate text-white/60" style={{ ...MONO, fontSize: 12 }}>
            {piece.artist} · <span className="text-lime-400">{piece.crew}</span> · {piece.year}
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
      <ZoomableImage src={piece.image || "/placeholder.svg"} alt={piece.title} />
    </div>
  )
}

const MIN_SCALE = 1
const MAX_SCALE = 4

function ZoomableImage({ src, alt }: { src: string; alt: string }) {
  const [scale, setScale] = useState(1)
  const [tx, setTx] = useState(0)
  const [ty, setTy] = useState(0)

  // Refs hold live gesture data so we don't re-render on every touch move.
  const gesture = useRef({
    startDist: 0,
    startScale: 1,
    startTx: 0,
    startTy: 0,
    startX: 0,
    startY: 0,
    lastTap: 0,
    mode: "none" as "none" | "pan" | "pinch",
  })

  const reset = () => {
    setScale(1)
    setTx(0)
    setTy(0)
  }

  const dist = (t: TouchList) => {
    const dx = t[0].clientX - t[1].clientX
    const dy = t[0].clientY - t[1].clientY
    return Math.hypot(dx, dy)
  }

  const onTouchStart = (e: React.TouchEvent) => {
    const g = gesture.current
    if (e.touches.length === 2) {
      g.mode = "pinch"
      g.startDist = dist(e.touches)
      g.startScale = scale
      g.startTx = tx
      g.startTy = ty
    } else if (e.touches.length === 1) {
      // Double-tap to toggle zoom.
      const now = Date.now()
      if (now - g.lastTap < 300) {
        if (scale > 1) reset()
        else setScale(2.5)
        g.lastTap = 0
        return
      }
      g.lastTap = now
      g.mode = scale > 1 ? "pan" : "none"
      g.startX = e.touches[0].clientX
      g.startY = e.touches[0].clientY
      g.startTx = tx
      g.startTy = ty
    }
  }

  const onTouchMove = (e: React.TouchEvent) => {
    const g = gesture.current
    if (g.mode === "pinch" && e.touches.length === 2) {
      e.preventDefault()
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, (dist(e.touches) / g.startDist) * g.startScale))
      setScale(next)
      if (next === 1) {
        setTx(0)
        setTy(0)
      }
    } else if (g.mode === "pan" && e.touches.length === 1) {
      e.preventDefault()
      setTx(g.startTx + (e.touches[0].clientX - g.startX))
      setTy(g.startTy + (e.touches[0].clientY - g.startY))
    }
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 0) gesture.current.mode = "none"
  }

  return (
    <div
      className="flex flex-1 touch-none items-center justify-center overflow-hidden p-4"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onDoubleClick={() => (scale > 1 ? reset() : setScale(2.5))}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src || "/placeholder.svg"}
        alt={alt}
        crossOrigin="anonymous"
        draggable={false}
        className="max-h-full max-w-full select-none object-contain"
        style={{
          transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
          transition: gesture.current.mode === "none" ? "transform 0.2s ease-out" : "none",
          cursor: scale > 1 ? "grab" : "auto",
        }}
      />
    </div>
  )
}

function PieceCard({ piece, onOpen }: { piece: Piece; onOpen: () => void }) {
  return (
    <article
      onClick={onOpen}
      className="group relative cursor-pointer overflow-hidden border border-white/10 bg-black transition hover:border-lime-400/60"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <img
          src={piece.image || "/placeholder.svg"}
          alt={piece.title}
          crossOrigin="anonymous"
          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
        />
        <div
          className="absolute left-0 top-0 bg-lime-400 px-2 py-1 text-black"
          style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em" }}
        >
          {piece.year}
        </div>
        <div
          className="absolute right-0 top-0 bg-black/80 px-2 py-1 uppercase tracking-widest text-fuchsia-400"
          style={{ ...MONO, fontSize: 10 }}
        >
          {piece.type}
        </div>
      </div>
      <div className="p-4">
        <h3 className="text-white" style={{ ...IMPACT, fontSize: 22, letterSpacing: "0.02em" }}>
          {piece.title.toUpperCase()}
        </h3>
        <div className="mt-2 flex items-center justify-between text-white/60" style={{ ...MONO, fontSize: 12 }}>
          <span>
            {piece.artist} · <span className="text-lime-400">{piece.crew}</span>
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
