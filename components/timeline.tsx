import Link from "next/link"
import { displayPairs, crewsInCell, typeLabels, type Piece } from "@/lib/pieces-data"
import { AdminPieceControls } from "@/components/admin-inline"

// Подпись «Художник (Команда)» — тот же формат, что в остальных разделах:
// художник белым, команды лаймовым в скобках, ссылки ведут на фильтры таймлайна.
// displayPairs чистит мусорные данные (повторные "unknown author",
// плейсхолдеры в поле команд), чтобы художники и команды не путались.
export function PieceMeta({ piece }: { piece: Piece }) {
  const pairs = displayPairs(piece.artist, piece.crew)
  return (
    <>
      {pairs.map((pair, index) => {
        const crews = crewsInCell(pair.crew)
        return (
          <span key={`${pair.artist}-${index}`}>
            {index > 0 ? " · " : ""}
            {pair.artist ? (
              <Link
                href={`/timeline?artist=${encodeURIComponent(pair.artist)}`}
                className="hover:text-lime-400 hover:underline"
              >
                {pair.artist}
              </Link>
            ) : null}
            {crews.length > 0 ? (
              <span className="text-lime-400">
                {pair.artist ? " (" : ""}
                {crews.map((crew, crewIndex) => (
                  <span key={crew}>
                    {crewIndex > 0 ? ", " : ""}
                    <Link href={`/timeline?crew=${encodeURIComponent(crew)}`} className="hover:text-lime-300 hover:underline">
                      {crew}
                    </Link>
                  </span>
                ))}
                {pair.artist ? ")" : ""}
              </span>
            ) : null}
          </span>
        )
      })}
    </>
  )
}

// Карточка работы с полным набором данных: год, тип(ы), художники и команды.
// Под админом поверх фото появляются кнопки редактирования/удаления тегов —
// те же AdminPieceControls, что и в остальных разделах сайта.
export function EraPieceCard({
  piece,
  href,
  isAdmin = false,
  crewNames = [],
  artistNames = [],
}: {
  piece: Piece
  href: string
  isAdmin?: boolean
  crewNames?: string[]
  artistNames?: string[]
}) {
  return (
    <article className="group flex flex-col border border-white/10 bg-black transition hover:border-lime-400/60">
      <div className="relative aspect-[4/3] overflow-hidden bg-white/5">
        <Link href={href} className="block h-full w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={piece.image || "/placeholder.svg"}
            alt={piece.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            loading="lazy"
          />
        </Link>
        {piece.year ? (
          <span className="pointer-events-none absolute left-0 top-0 bg-lime-400 px-2 py-1 font-mono text-[11px] tracking-[0.1em] text-black">
            {piece.year}
          </span>
        ) : null}
        <span className="pointer-events-none absolute right-0 top-0 bg-black/80 px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-fuchsia-400">
          {typeLabels(piece.type) || piece.type}
        </span>
        {isAdmin && <AdminPieceControls piece={piece} crewOptions={crewNames} artistOptions={artistNames} />}
      </div>
      <div className="flex flex-col gap-1 p-3">
        <p className="font-mono text-xs text-white/60">
          <PieceMeta piece={piece} />
          {piece.year ? ` · ${piece.year}` : ""}
        </p>
        {piece.location ? <p className="font-mono text-[11px] text-white/40">{piece.location}</p> : null}
      </div>
    </article>
  )
}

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
  isAdmin = false,
  crewNames = [],
  artistNames = [],
}: {
  items: Piece[]
  eras: Era[]
  filterQuery?: string
  isAdmin?: boolean
  crewNames?: string[]
  artistNames?: string[]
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
                        <EraPieceCard
                          key={item.id}
                          piece={item}
                          href={eraHref}
                          isAdmin={isAdmin}
                          crewNames={crewNames}
                          artistNames={artistNames}
                        />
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
