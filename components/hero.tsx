"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { HERO_IMAGES, MONO, IMPACT, splitTypes, type Piece } from "@/lib/pieces-data"
import { thumb } from "@/lib/img"
import { artistCrewPairs } from "@/lib/pieces-data"

// Pick up to MAX_SLIDES pieces that visually complement the hero text.
// Priority 1: train pieces (FREIGHT / WHOLECAR / PANEL) — wide, horizontal,
//             thematically "Gorkovskoe direction / rail archive".
// Priority 2: large wall pieces (PIECE).
// Excluded: TAG, THROW-UP — too small to work as atmospheric backgrounds.
const MAX_SLIDES = 12
const INTERVAL_MS = 4500

const TRAIN_TYPES = new Set(["freight", "wholecar", "panel"])
const WALL_TYPES = new Set(["piece"])

// A piece "is" a category if ANY of its (possibly multiple) types match.
const hasAnyType = (p: Piece, set: Set<string>) => splitTypes(p.type).some((t) => set.has(t))

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => 0.5 - Math.random())
}

function toSlide(p: Piece) {
  const pairs = artistCrewPairs(p.artist, p.crew)
  const name = pairs
    .filter((pair) => pair.artist && pair.artist !== "—")
    .map((pair) => pair.artist)
    .slice(0, 3)
    .join(", ")
  return { src: p.image ?? "", artist: name, year: p.year ?? 0 }
}

function buildSlides(items: Piece[]): { src: string; artist: string; year: number }[] {
  const withImages = items.filter((p) => p.image && !p.image.includes("placeholder"))
  if (withImages.length === 0) {
    return HERO_IMAGES.map((src) => ({ src, artist: "", year: 0 }))
  }

  const trains = shuffle(withImages.filter((p) => hasAnyType(p, TRAIN_TYPES)))
  const walls  = shuffle(withImages.filter((p) => hasAnyType(p, WALL_TYPES)))

  // Fill up to MAX_SLIDES: trains first, then walls, then anything else if still short.
  const pool: Piece[] = []
  const used = new Set<string>()
  const add = (ps: Piece[]) => { for (const p of ps) { if (pool.length >= MAX_SLIDES) break; if (!used.has(p.id)) { used.add(p.id); pool.push(p) } } }

  add(trains)
  add(walls)
  // Fallback: add any remaining piece types if the archive is small.
  if (pool.length < 4) {
    add(shuffle(withImages.filter((p) => !hasAnyType(p, TRAIN_TYPES) && !hasAnyType(p, WALL_TYPES))))
  }

  return (pool.length > 0 ? pool : withImages.slice(0, MAX_SLIDES)).map(toSlide)
}

export function Hero({ items = [] }: { items?: Piece[] }) {
  // Build slides once on mount (client-only) to avoid SSR mismatch from Math.random
  const [slides, setSlides] = useState<{ src: string; artist: string; year: number }[]>([])
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(false)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    setSlides(buildSlides(items))
  }, [items])

  const advance = useCallback(() => {
    setCurrent((p) => (p + 1) % (slides.length || 1))
  }, [slides.length])

  useEffect(() => {
    if (slides.length === 0 || paused) return
    timerRef.current = setInterval(advance, INTERVAL_MS)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [slides.length, paused, advance])

  const goTo = (i: number) => {
    setCurrent(i)
    // Reset timer after manual navigation
    if (timerRef.current) clearInterval(timerRef.current)
    if (!paused) timerRef.current = setInterval(advance, INTERVAL_MS)
  }

  const slide = slides[current]

  return (
    <section
      className="relative overflow-hidden border-b border-lime-400/30 bg-black min-h-[80vh] flex items-center"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Slides */}
      {slides.map((s, i) => (
        <div
          key={s.src + i}
          aria-hidden={i !== current}
          className="absolute inset-0 transition-opacity duration-700"
          style={{ opacity: i === current ? 1 : 0, pointerEvents: i === current ? "auto" : "none" }}
        >
          <img
            src={thumb(s.src, 1200)}
            alt=""
            crossOrigin="anonymous"
            decoding="async"
            className="h-full w-full object-cover opacity-40"
          />
        </div>
      ))}

      {/* Scanlines overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, transparent, transparent 38px, rgba(132,204,22,0.06) 38px, rgba(132,204,22,0.06) 40px)",
        }}
      />

      {/* Main content */}
      <div className="relative mx-auto max-w-7xl px-6 py-24 md:py-36 z-10 w-full">
        <div className="mb-6 inline-flex items-center gap-3 border border-lime-400/40 bg-black/60 px-3 py-1">
          <span className="h-2 w-2 animate-pulse rounded-full bg-lime-400" />
          <span className="tracking-[0.4em] text-lime-400" style={{ ...MONO, fontSize: 11 }}>
            ARCHIVE · 2001 — 2026
          </span>
        </div>
        <h1
          className="text-white"
          style={{ ...IMPACT, fontSize: "clamp(48px,10vw,140px)", lineHeight: 0.9, letterSpacing: "-0.02em", textTransform: "uppercase" }}
        >
          Горьковское
          <br />
          <span className="text-lime-400">направ</span>
          <span className="text-fuchsia-500">ление</span>
        </h1>
        <p className="mt-8 max-w-2xl text-white/90 bg-black/50 p-4 border-l-2 border-lime-400 backdrop-blur-sm" style={MONO}>
          Архив граффити вдоль Горьковского направления Московской железной дороги. От Курского вокзала до Петушков —
          четверть века уличного искусства, поездов, депо и перегонов. Работы художников, команд, хроника и видео.
        </p>
      </div>

      {/* Bottom bar: slide credit + dot indicators */}
      {slides.length > 1 && (
        <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center justify-between px-6 py-4 bg-gradient-to-t from-black/70 to-transparent">
          {/* Credit */}
          <div style={{ ...MONO, fontSize: 11 }} className="text-white/50 tracking-widest truncate max-w-xs">
            {slide?.artist ? (
              <>
                <span className="text-lime-400/80">{slide.artist}</span>
                {slide.year ? <span className="ml-2">{slide.year}</span> : null}
              </>
            ) : null}
          </div>

          {/* Dot indicators */}
          <div className="flex items-center gap-2 shrink-0">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => goTo(i)}
                aria-label={`Слайд ${i + 1}`}
                className="transition-all duration-300 rounded-full bg-white/30 hover:bg-lime-400/80"
                style={{
                  width: i === current ? 20 : 6,
                  height: 6,
                  background: i === current ? "rgba(163,230,53,0.9)" : "rgba(255,255,255,0.25)",
                }}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
