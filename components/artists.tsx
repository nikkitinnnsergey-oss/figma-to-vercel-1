"use client"

import { useMemo } from "react"
import { PIECES, MONO, IMPACT } from "@/lib/pieces-data"

export function Artists() {
  const list = useMemo(() => {
    const map = new Map<string, { count: number; crews: Set<string>; years: number[] }>()
    PIECES.forEach((p) => {
      const e = map.get(p.artist) ?? { count: 0, crews: new Set<string>(), years: [] }
      e.count++
      e.crews.add(p.crew)
      e.years.push(p.year)
      map.set(p.artist, e)
    })
    return Array.from(map.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 9)
  }, [])

  return (
    <section className="border-b border-lime-400/20 bg-black">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <div className="border-b border-white/10 pb-4 mb-10">
          <div className="text-lime-400 tracking-[0.4em]" style={{ ...MONO, fontSize: 11 }}>
            02 / WRITERS
          </div>
          <h2 className="mt-2 text-white" style={{ ...IMPACT, fontSize: "clamp(40px,6vw,72px)", lineHeight: 1, textTransform: "uppercase" }}>
            Художники
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {list.map(([name, info]) => {
            const min = Math.min(...info.years)
            const max = Math.max(...info.years)
            return (
              <div key={name} className="group bg-black p-6 transition hover:bg-zinc-900 cursor-pointer">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-white group-hover:text-lime-400 transition" style={{ ...IMPACT, fontSize: 40, letterSpacing: "0.02em" }}>
                    {name}
                  </h3>
                  <span className="text-fuchsia-500" style={MONO}>
                    ×{info.count}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between text-white/50" style={{ ...MONO, fontSize: 12 }}>
                  <span>
                    crew:{" "}
                    {Array.from(info.crews).map((c, i) => (
                      <span key={c}>
                        {i > 0 && <span className="text-white/30"> · </span>}
                        <span className="text-lime-400">{c}</span>
                      </span>
                    ))}
                  </span>
                  <span>{min === max ? min : `${min}—${max}`}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
