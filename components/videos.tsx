"use client"

import { useState } from "react"
import { VIDEOS, type Video } from "@/lib/pieces-data"
import { SectionTitle } from "@/components/gallery"
import { thumb } from "@/lib/img"
import { Play } from "lucide-react"

export function Videos({ items = VIDEOS }: { items?: Video[] }) {
  const [filter, setFilter] = useState<"all" | "youtube" | "vimeo" | "cloud" | "link">("all")
  const list = items.filter((v) => filter === "all" || v.platform === filter)
  const platforms = Array.from(new Set(items.map((v) => v.platform)))

  return (
    <section id="videos" className="border-b border-lime-400/20 bg-black">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="04 / motion" title="Видео" />

        <div className="mt-8 flex gap-2">
          {(["all", ...platforms] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f as typeof filter)}
              className={`border px-3 py-1.5 tracking-widest transition ${
                filter === f
                  ? "border-fuchsia-500 bg-fuchsia-500 text-black"
                  : "border-white/20 text-white/70 hover:border-fuchsia-500"
              }`}
              style={{ fontFamily: "'Courier New', monospace", fontSize: 11 }}
            >
              {f.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {list.map((v) => (
            <a
              key={v.id}
              href={v.url}
              target="_blank"
              rel="noreferrer"
              className="group relative overflow-hidden border border-white/10 bg-black transition hover:border-fuchsia-500/60"
            >
              <div className="relative aspect-video overflow-hidden">
                <img
                  src={thumb(v.thumbnail, 800)}
                  alt={v.title}
                  crossOrigin="anonymous"
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-fuchsia-500 text-black transition group-hover:scale-110">
                    <Play className="h-6 w-6 fill-current" />
                  </div>
                </div>
                <div
                  className="absolute right-3 top-3 flex items-center gap-1 bg-black/80 px-2 py-1 text-white"
                  style={{ fontFamily: "'Courier New', monospace", fontSize: 10 }}
                >
                  {v.platform.toUpperCase()}
                </div>
              </div>
              <div className="p-4">
                <h3
                  className="text-white"
                  style={{ fontFamily: "'Impact', sans-serif", fontSize: 24, letterSpacing: "0.02em" }}
                >
                  {v.title.toUpperCase()}
                </h3>
                <div
                  className="mt-2 flex justify-between text-white/60"
                  style={{ fontFamily: "'Courier New', monospace", fontSize: 12 }}
                >
                  <span>{v.author}</span>
                  <span>{v.year}</span>
                </div>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}
