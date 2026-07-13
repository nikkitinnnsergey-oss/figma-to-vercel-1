"use client"

import { useMemo, useState, useEffect } from "react"
import Link from "next/link"
import { PIECES, MONO, IMPACT, splitArtists, artistCrewPairs, crewsInCell, type Piece } from "@/lib/pieces-data"
import { SectionTitle, GalleryGrid } from "@/components/gallery"
import { AdminAddCrewTile, AdminAddArtistTile, AdminAddPieceButton, AdminArtistControls } from "@/components/admin-inline"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isPlaceholderName(name: string) {
  const n = name.trim()
  return n === "" || n === "?" || /^[_—-]+$/.test(n)
}

const INITIAL_ROWS = 2
const COLS = 3
const INITIAL_VISIBLE = INITIAL_ROWS * COLS // 6

// ---------------------------------------------------------------------------
// Artists section
// ---------------------------------------------------------------------------

export function Artists({
  items = PIECES,
  artistNames,
  crewNames = [],
  isAdmin = false,
}: {
  items?: Piece[]
  artistNames?: string[]
  crewNames?: string[]
  isAdmin?: boolean
}) {
  const list = useMemo(() => {
    const map = new Map<string, { count: number; crews: Set<string>; years: number[] }>()
    ;(artistNames ?? []).forEach((name) => {
      map.set(name, { count: 0, crews: new Set<string>(), years: [] })
    })
    items.forEach((p) => {
      artistCrewPairs(p.artist, p.crew).forEach(({ artist: name, crew }) => {
        const e = map.get(name) ?? { count: 0, crews: new Set<string>(), years: [] }
        e.count++
        crewsInCell(crew).forEach((c) => e.crews.add(c))
        if (p.crew2 && p.crew2 !== "—") e.crews.add(p.crew2)
        e.years.push(p.year)
        map.set(name, e)
      })
    })
    return Array.from(map.entries()).filter(
      ([name]) => isAdmin || !isPlaceholderName(name),
    )
  }, [items, artistNames, isAdmin])

  // Shuffle after hydration — stable SSR, random on client.
  const [shuffled, setShuffled] = useState(list)
  useEffect(() => {
    setShuffled([...list].sort(() => 0.5 - Math.random()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? shuffled : shuffled.slice(0, INITIAL_VISIBLE)
  const hasMore = shuffled.length > INITIAL_VISIBLE

  // Фотографии художников в случайном порядке для галереи ниже.
  const [shuffledItems, setShuffledItems] = useState(items)
  useEffect(() => {
    setShuffledItems([...items].sort(() => 0.5 - Math.random()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [openPiece, setOpenPiece] = useState<Piece | null>(null)

  return (
    <section id="artists" className="border-b border-lime-400/20 bg-black">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="02 / writers" title="Художники" />

        {isAdmin && (
          <div className="mt-6">
            <AdminAddPieceButton crewOptions={crewNames} artistOptions={artistNames ?? []} />
          </div>
        )}

        {/* Grid of artist tiles */}
        <div className="mt-10 grid grid-cols-1 gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(([name, info]) => {
            const hasYears = info.years.length > 0
            const min = hasYears ? Math.min(...info.years) : 0
            const max = hasYears ? Math.max(...info.years) : 0
            return (
              <div key={name} className="group relative bg-black">
                {isAdmin && (
                  <div className="absolute right-3 top-3 z-10">
                    <AdminAddPieceButton
                      variant="overlay"
                      label="ФОТО"
                      defaultArtist={name}
                      crewOptions={crewNames}
                      artistOptions={artistNames ?? []}
                    />
                  </div>
                )}
                <Link
                  href={`/timeline?artist=${encodeURIComponent(name)}`}
                  className="block p-6 transition hover:bg-zinc-900"
                >
                  <div className="flex items-baseline justify-between">
                    <h3
                      className="text-white transition group-hover:text-lime-400"
                      style={{ ...IMPACT, fontSize: 40, letterSpacing: "0.02em" }}
                    >
                      {name}
                    </h3>
                    <span className="text-fuchsia-500" style={MONO}>
                      ×{info.count}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-white/50" style={{ ...MONO, fontSize: 12 }}>
                    <span>
                      {info.crews.size > 0 && "crew: "}
                      {Array.from(info.crews).map((c, i) => (
                        <span key={c}>
                          {i > 0 && <span className="text-white/30"> · </span>}
                          <span className="text-lime-400">{c}</span>
                        </span>
                      ))}
                    </span>
                    <span>{hasYears ? (min === max ? min : `${min}—${max}`) : ""}</span>
                  </div>
                </Link>
                {isAdmin && <AdminArtistControls name={name} count={info.count} />}
              </div>
            )
          })}
          {isAdmin && <AdminAddArtistTile />}
        </div>

        {/* "Show more" button */}
        {hasMore && !expanded && (
          <div className="mt-8 flex justify-center">
            <button
              onClick={() => setExpanded(true)}
              className="inline-flex items-center gap-3 border border-lime-400/30 bg-transparent px-8 py-4 text-white transition hover:border-lime-400 hover:text-lime-400"
              style={{ ...MONO, letterSpacing: "0.15em" }}
            >
              ЕЩЁ · {shuffled.length - INITIAL_VISIBLE}
            </button>
          </div>
        )}
        {expanded && (
          <div className="mt-8 flex justify-center">
            <button
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-3 border border-white/10 bg-transparent px-8 py-4 text-white/40 transition hover:border-white/30 hover:text-white/60"
              style={{ ...MONO, letterSpacing: "0.15em" }}
            >
              СВЕРНУТЬ
            </button>
          </div>
        )}

        {/* Photo gallery below in random order */}
        {shuffledItems.length > 0 && (
          <div className="mt-20 border-t border-white/10 pt-16">
            <div className="mb-8" style={{ ...MONO, fontSize: 10, letterSpacing: "0.4em", color: "rgba(255,255,255,0.3)" }}>
              ФОТОГРАФИИ
            </div>
            <GalleryGrid
              items={shuffledItems}
              onOpen={setOpenPiece}
              isAdmin={isAdmin}
              crewNames={crewNames}
              artistNames={artistNames ?? []}
            />
          </div>
        )}
      </div>

      {/* Lightbox */}
      {openPiece && (
        <ZoomableImageOverlay piece={openPiece} onClose={() => setOpenPiece(null)} />
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Crews section
// ---------------------------------------------------------------------------

export function Crews({
  items = PIECES,
  crewNames,
  artistNames = [],
  isAdmin = false,
}: {
  items?: Piece[]
  crewNames?: string[]
  artistNames?: string[]
  isAdmin?: boolean
}) {
  const list = useMemo(() => {
    const map = new Map<string, { count: number; artists: Set<string>; years: number[] }>()
    items.forEach((p) => {
      const byCrew = new Map<string, string[]>()
      artistCrewPairs(p.artist, p.crew).forEach(({ artist, crew }) => {
        crewsInCell(crew).forEach((name) => {
          const arr = byCrew.get(name) ?? []
          if (artist) arr.push(artist)
          byCrew.set(name, arr)
        })
      })
      if (p.crew2 && p.crew2 !== "—" && !byCrew.has(p.crew2)) {
        byCrew.set(p.crew2, splitArtists(p.artist))
      }
      byCrew.forEach((artistsInCrew, name) => {
        const e = map.get(name) ?? { count: 0, artists: new Set<string>(), years: [] }
        e.count++
        artistsInCrew.forEach((a) => e.artists.add(a))
        e.years.push(p.year)
        map.set(name, e)
      })
    })
    return Array.from(map.entries()).filter(
      ([name]) => isAdmin || !isPlaceholderName(name),
    )
  }, [items, crewNames, isAdmin])

  // Shuffle after hydration.
  const [shuffled, setShuffled] = useState(list)
  useEffect(() => {
    setShuffled([...list].sort(() => 0.5 - Math.random()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? shuffled : shuffled.slice(0, INITIAL_VISIBLE)
  const hasMore = shuffled.length > INITIAL_VISIBLE

  // Фотографии в случайном порядке для галереи ниже.
  const [shuffledItems, setShuffledItems] = useState(items)
  useEffect(() => {
    setShuffledItems([...items].sort(() => 0.5 - Math.random()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [openPiece, setOpenPiece] = useState<Piece | null>(null)

  return (
    <section id="crews" className="border-b border-lime-400/20 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="03 / crews" title="Команды:" />

        {isAdmin && (
          <div className="mt-6">
            <AdminAddPieceButton crewOptions={crewNames ?? []} artistOptions={artistNames} />
          </div>
        )}

        {/* Grid of crew tiles */}
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {visible.map(([name, info]) => (
            <div
              key={name}
              className="group relative overflow-hidden border border-lime-400/30 bg-black transition hover:border-lime-400"
            >
              {isAdmin && (
                <div className="absolute right-3 top-3 z-10">
                  <AdminAddPieceButton
                    variant="overlay"
                    label="ФОТО"
                    defaultCrew={name}
                    crewOptions={crewNames ?? []}
                    artistOptions={artistNames}
                  />
                </div>
              )}
              <Link href={`/timeline?crew=${encodeURIComponent(name)}`} className="block p-8">
                <div
                  className="pointer-events-none absolute -right-6 -top-6 text-lime-400/10 transition group-hover:text-lime-400/20"
                  style={{ ...IMPACT, fontSize: 200, lineHeight: 0.8 }}
                >
                  {name}
                </div>
                <div className="relative">
                  <div className="text-lime-400" style={{ ...MONO, fontSize: 10, letterSpacing: "0.4em" }}>
                    CREW
                  </div>
                  <h3
                    className="mt-2 text-white transition group-hover:text-lime-400"
                    style={{ ...IMPACT, fontSize: 64, lineHeight: 1 }}
                  >
                    {name}
                  </h3>
                  <dl className="mt-6 space-y-1 text-white/60" style={{ ...MONO, fontSize: 12 }}>
                    <Row k="фотографий" v={info.count} />
                  </dl>
                  <div
                    className="mt-6 flex items-center gap-2 text-lime-400 opacity-0 transition group-hover:opacity-100"
                    style={{ ...MONO, fontSize: 11, letterSpacing: "0.15em" }}
                  >
                    СМОТРЕТЬ РАБОТЫ →
                  </div>
                </div>
              </Link>
            </div>
          ))}
          {isAdmin && <AdminAddCrewTile />}
        </div>

        {/* "Show more" button */}
        {hasMore && !expanded && (
          <div className="mt-8 flex justify-center">
            <button
              onClick={() => setExpanded(true)}
              className="inline-flex items-center gap-3 border border-lime-400/30 bg-transparent px-8 py-4 text-white transition hover:border-lime-400 hover:text-lime-400"
              style={{ ...MONO, letterSpacing: "0.15em" }}
            >
              ЕЩЁ · {shuffled.length - INITIAL_VISIBLE}
            </button>
          </div>
        )}
        {expanded && (
          <div className="mt-8 flex justify-center">
            <button
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-3 border border-white/10 bg-transparent px-8 py-4 text-white/40 transition hover:border-white/30 hover:text-white/60"
              style={{ ...MONO, letterSpacing: "0.15em" }}
            >
              СВЕРНУТЬ
            </button>
          </div>
        )}

        {/* Photo gallery below in random order */}
        {shuffledItems.length > 0 && (
          <div className="mt-20 border-t border-white/10 pt-16">
            <div className="mb-8" style={{ ...MONO, fontSize: 10, letterSpacing: "0.4em", color: "rgba(255,255,255,0.3)" }}>
              ФОТОГРАФИИ
            </div>
            <GalleryGrid
              items={shuffledItems}
              onOpen={setOpenPiece}
              isAdmin={isAdmin}
              crewNames={crewNames ?? []}
              artistNames={artistNames}
            />
          </div>
        )}
      </div>

      {openPiece && (
        <ZoomableImageOverlay piece={openPiece} onClose={() => setOpenPiece(null)} />
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function Row({ k, v }: { k: string; v: string | number }) {
  return (
    <div className="flex justify-between border-b border-white/10 pb-1">
      <dt>{k}</dt>
      <dd className="text-white">{v}</dd>
    </div>
  )
}

// Lazy lightbox — wraps ZoomableImage without pulling it into the main bundle eagerly.
function ZoomableImageOverlay({ piece, onClose }: { piece: Piece; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute right-6 top-6 text-white/60 transition hover:text-white"
        style={{ ...MONO, fontSize: 13, letterSpacing: "0.1em" }}
      >
        ✕ ЗАКРЫТЬ
      </button>
      <img
        src={piece.image}
        alt={piece.title}
        className="max-h-[90vh] max-w-[90vw] object-contain"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  )
}
