"use client"

import { useState, useMemo } from "react"
import { PIECES, TYPES, MONO, IMPACT, type Piece } from "@/lib/pieces-data"

function PieceCard({ piece }: { piece: Piece }) {
  return (
    <article className="group relative overflow-hidden border border-white/10 bg-black transition hover:border-lime-400/60">
      <div className="relative aspect-[4/3] overflow-hidden">
        <img
          src={piece.image || "/placeholder.svg"}
          alt={piece.title}
          crossOrigin="anonymous"
          className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
        />
        <div className="absolute left-0 top-0 bg-lime-400 px-2 py-1 text-black" style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em" }}>
          {piece.year}
        </div>
        <div
          className="absolute right-0 top-0 bg-black/80 px-2 py-1 text-fuchsia-400 uppercase tracking-widest"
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

export function Gallery() {
  const [type, setType] = useState("all")
  const [year, setYear] = useState("all")
  const [crew, setCrew] = useState("all")

  const crews = useMemo(() => ["all", ...Array.from(new Set(PIECES.map((p) => p.crew)))], [])
  const years = useMemo(
    () => ["all", ...Array.from(new Set(PIECES.map((p) => String(p.year)))).sort((a, b) => +b - +a)],
    [],
  )

  const filtered = useMemo(
    () =>
      PIECES.filter(
        (p) =>
          (type === "all" || p.type === type) &&
          (year === "all" || String(p.year) === year) &&
          (crew === "all" || p.crew === crew),
      ).sort((a, b) => b.year - a.year),
    [type, year, crew],
  )

  return (
    <section className="border-b border-lime-400/20 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <div className="mb-16 grid grid-cols-2 gap-6 md:grid-cols-4">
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
              <div className="mt-1 text-white/50 tracking-wider" style={{ ...MONO, fontSize: 11 }}>
                {s.v}
              </div>
            </div>
          ))}
        </div>

        <div className="border-b border-white/10 pb-4 mb-10">
          <div className="text-lime-400 tracking-[0.4em]" style={{ ...MONO, fontSize: 11 }}>
            01 / АРХИВ
          </div>
          <h2 className="mt-2 text-white" style={{ ...IMPACT, fontSize: "clamp(40px,6vw,72px)", lineHeight: 1, textTransform: "uppercase" }}>
            Галерея
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 mb-6">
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

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 mb-6">
          {[
            { label: "Год", value: year, set: setYear, options: years },
            { label: "Команда", value: crew, set: setCrew, options: crews },
          ].map(({ label, value, set, options }) => (
            <label key={label} className="flex flex-col gap-1">
              <span className="text-white/40 tracking-widest" style={{ ...MONO, fontSize: 10 }}>
                {label.toUpperCase()}
              </span>
              <select
                value={value}
                onChange={(e) => set(e.target.value)}
                className="appearance-none border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
                style={{ ...MONO, fontSize: 13 }}
              >
                {options.map((o) => (
                  <option key={o} value={o} className="bg-black">
                    {o === "all" ? "— все —" : o}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>

        <div className="mb-4 text-white/40" style={{ ...MONO, fontSize: 12 }}>
          найдено: {filtered.length}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <PieceCard key={p.id} piece={p} />
          ))}
        </div>
      </div>
    </section>
  )
}
