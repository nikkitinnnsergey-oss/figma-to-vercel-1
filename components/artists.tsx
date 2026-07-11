"use client"

import { useMemo, useState, useEffect } from "react"
import Link from "next/link"
import { PIECES, MONO, IMPACT, splitArtists, artistCrewPairs, crewsInCell, UNKNOWN_AUTHOR, type Piece } from "@/lib/pieces-data"
import { SectionTitle } from "@/components/gallery"
import { AdminAddCrewTile, AdminAddArtistTile, AdminAddPieceButton, AdminArtistControls } from "@/components/admin-inline"

// Имена-заглушки для неизвестных авторов/команд ("?", "__" и т.п.). Их видят
// только админы — обычным пользователям такие карточки не показываем.
function isPlaceholderName(name: string) {
  const n = name.trim()
  return n === "" || n === "?" || /^[_—-]+$/.test(n)
}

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
    // Курируемые художники из БД показываются даже без работ.
    ;(artistNames ?? []).forEach((name) => {
      map.set(name, { count: 0, crews: new Set<string>(), years: [] })
    })
    items.forEach((p) => {
      // Работа может числиться за несколькими художниками — учитываем каждого
      // и добавляем ему только его команду (связь по позиции).
      artistCrewPairs(p.artist, p.crew).forEach(({ artist: name, crew }) => {
        const e = map.get(name) ?? { count: 0, crews: new Set<string>(), years: [] }
        e.count++
        // У художника может быть несколько команд в одной ячейке ("SAR, WPC").
        crewsInCell(crew).forEach((c) => e.crews.add(c))
        if (p.crew2 && p.crew2 !== "—") e.crews.add(p.crew2)
        e.years.push(p.year)
        map.set(name, e)
      })
    })
    return Array.from(map.entries())
      // Художников-заглушки ("?", "__") видят только админы.
      .filter(([name]) => isAdmin || !isPlaceholderName(name))
  }, [items, artistNames, isAdmin])

  // Перемешиваем один раз после гидрации (только на клиенте),
  // чтобы порядок был разным при каждой загрузке страницы.
  // SSR и первый рендер используют исходный порядок — без hydration mismatch.
  const [shuffledList, setShuffledList] = useState(list)
  useEffect(() => {
    setShuffledList([...list].sort(() => 0.5 - Math.random()))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section id="artists" className="border-b border-lime-400/20 bg-black">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="02 / writers" title="Художники" />
        {isAdmin && (
          <div className="mt-6">
            <AdminAddPieceButton crewOptions={crewNames} artistOptions={artistNames ?? []} />
          </div>
        )}
          <div className="mt-10 grid grid-cols-1 gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {shuffledList.slice(0, 9).map(([name, info]) => {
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
                  href={`/gallery?artist=${encodeURIComponent(name)}`}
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
        <div className="mt-12 flex justify-center">
          <Link
            href="/artists"
            className="inline-flex items-center gap-3 border border-lime-400/30 bg-transparent px-8 py-4 text-white transition hover:border-lime-400 hover:text-lime-400"
            style={{ ...MONO, letterSpacing: "0.15em" }}
          >
            СМОТРЕТЬ ЕЩЁ
          </Link>
        </div>
      </div>
    </section>
  )
}

// Запасной список команд на случай, если БД недоступна.
const FALLBACK_CREWS = ["KGM", "DKS", "CTS", "INTRO", "AGRES", "TK5", "SHADE", "SAR", "NOWE", "WSK", "NOMS"]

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
  // Список формируется исключительно из тегов загруженных фотографий — без
  // курируемых записей и без заглушек с нулевыми счётчиками.
  items.forEach((p) => {
      // Собираем художников по каждой команде в рамках работы (связь по позиции).
      const byCrew = new Map<string, string[]>()
      artistCrewPairs(p.artist, p.crew).forEach(({ artist, crew }) => {
        // Разворачиваем несколько команд одного художника в отдельные записи.
        crewsInCell(crew).forEach((name) => {
          const arr = byCrew.get(name) ?? []
          if (artist) arr.push(artist)
          byCrew.set(name, arr)
        })
      })
      // Устаревшее второе поле команды — без привязки к конкретному художнику.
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
    return Array.from(map.entries())
      // Команды-заглушки ("?", "__") видят только админы.
      .filter(([name]) => isAdmin || !isPlaceholderName(name))
      .sort((a, b) => a[0].localeCompare(b[0], "ru"))
  }, [items, crewNames, isAdmin])

  return (
    <section id="crews" className="border-b border-lime-400/20 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="03 / crews" title="Команды:" />
        {isAdmin && (
          <div className="mt-6">
            <AdminAddPieceButton crewOptions={crewNames ?? []} artistOptions={artistNames} />
          </div>
        )}
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {list.map(([name, info]) => (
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
              <Link
                href={`/gallery?crew=${encodeURIComponent(name)}`}
                className="block p-8"
              >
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
      </div>
    </section>
  )
}

function Row({ k, v }: { k: string; v: string | number }) {
  return (
    <div className="flex justify-between border-b border-white/10 pb-1">
      <dt>{k}</dt>
      <dd className="text-white">{v}</dd>
    </div>
  )
}
