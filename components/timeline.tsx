import Link from "next/link"
import type { Piece } from "@/lib/pieces-data"

export type Era = {
  id: number
  slug: string
  label: string
  startYear: number
  endYear: number | null
  editorialText: string
  sortOrder: number
}

function belongsToEra(year: number, era: Era) {
  return year >= era.startYear && (era.endYear === null || year <= era.endYear)
}

export function Timeline({
  items,
  eras,
  filterQuery = "",
}: {
  items: Piece[]
  eras: Era[]
  filterQuery?: string
}) {
  return (
    <section id="timeline" className="border-t border-white/10 bg-black px-4 py-16 text-white md:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-12">
        <header className="flex flex-col gap-3 border-b border-lime-400 pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-xs tracking-[0.25em] text-lime-400">АРХИВ ГОРЬКОВСКОГО НАПРАВЛЕНИЯ</p>
            <h2 className="font-sans text-4xl font-black uppercase tracking-tight md:text-6xl">Таймлайн / Эпохи</h2>
          </div>
          <p className="max-w-md font-mono text-sm leading-relaxed text-white/50">
            Двадцать лет граффити-культуры, собранные в документальную хронологию.
          </p>
        </header>

        <div className="flex flex-col gap-16">
          {eras.map((era, index) => {
            const eraItems = items.filter((item) => belongsToEra(item.year, era))
            const eraHref = `/timeline/${era.slug}${filterQuery}`
            return (
              <article id={era.slug} key={era.id} className="scroll-mt-24 border-t border-white/15 pt-6">
                <div className="grid gap-8 lg:grid-cols-[minmax(220px,0.7fr)_minmax(0,2fr)]">
                  <div className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
                    <span className="font-mono text-xs text-lime-400">0{index + 1} / 06</span>
                    <Link href={eraHref} className="group flex flex-col gap-4">
                      <h3 className="text-balance font-sans text-4xl font-black uppercase leading-none transition group-hover:text-lime-400 md:text-5xl">{era.label}</h3>
                      <p className="font-mono text-sm leading-relaxed text-white/55">{era.editorialText}</p>
                    </Link>
                    <p className="font-mono text-xs text-white/30">{eraItems.length} РАБОТ</p>
                    <Link href={eraHref} className="w-fit border border-lime-400 px-4 py-2 font-mono text-xs text-lime-400 transition hover:bg-lime-400 hover:text-black">
                      ОТКРЫТЬ ЭПОХУ →
                    </Link>
                  </div>

                  {eraItems.length > 0 ? (
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                      {eraItems.slice(0, 12).map((item) => (
                        <Link key={item.id} href={eraHref} className="group flex flex-col gap-2">
                          <div className="aspect-[4/3] overflow-hidden border border-white/10 bg-white/5 transition group-hover:border-lime-400">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={item.image} alt={item.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" loading="lazy" />
                          </div>
                          <p className="truncate font-mono text-xs text-white/60">{item.artist} · {item.year}</p>
                        </Link>
                      ))}
                      {eraItems.length > 12 && (
                        <Link href={eraHref} className="col-span-2 flex min-h-24 items-center justify-center border border-dashed border-lime-400/50 font-mono text-xs text-lime-400 transition hover:bg-lime-400 hover:text-black md:col-span-3">
                          ПОКАЗАТЬ ЕЩЁ {eraItems.length - 12} РАБОТ →
                        </Link>
                      )}
                    </div>
                  ) : (
                    <div className="flex min-h-48 items-center justify-center border border-dashed border-white/15 font-mono text-xs text-white/30">
                      РАБОТЫ ЭТОЙ ЭПОХИ ПОКА НЕ ДОБАВЛЕНЫ
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
