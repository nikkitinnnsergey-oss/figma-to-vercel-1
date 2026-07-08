"use client"

import { useState, useEffect } from "react"
import { HERO_IMAGES, MONO, IMPACT } from "@/lib/pieces-data"
import { thumb } from "@/lib/img"

export function Hero() {
  const [current, setCurrent] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setCurrent((p) => (p + 1) % HERO_IMAGES.length), 4000)
    return () => clearInterval(t)
  }, [])

  return (
    <section className="relative overflow-hidden border-b border-lime-400/30 bg-black min-h-[80vh] flex items-center">
      <div
        className="absolute inset-0 flex"
        style={{
          width: `${HERO_IMAGES.length * 100}%`,
          transform: `translateX(-${current * (100 / HERO_IMAGES.length)}%)`,
          transition: "transform 0.7s cubic-bezier(0.77,0,0.18,1)",
        }}
      >
        {HERO_IMAGES.map((src, i) => (
          <div key={i} className="relative opacity-40" style={{ width: `${100 / HERO_IMAGES.length}%`, flexShrink: 0 }}>
            <img src={thumb(src, 1200)} alt="" crossOrigin="anonymous" decoding="async" className="h-full w-full object-cover absolute inset-0" />
          </div>
        ))}
      </div>
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, transparent, transparent 38px, rgba(132,204,22,0.06) 38px, rgba(132,204,22,0.06) 40px)",
        }}
      />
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
    </section>
  )
}
