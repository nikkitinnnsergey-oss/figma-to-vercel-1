import Link from "next/link"
import { notFound } from "next/navigation"
import { Header } from "@/components/header"
import { Footer } from "@/components/about"
import { getEras, getGalleryItems } from "@/app/actions/public"

export const dynamic = "force-dynamic"

const PAGE_SIZE = 16

export default async function EraPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string; artist?: string; crew?: string }>
}) {
  const [{ slug }, query, eras, items] = await Promise.all([
    params,
    searchParams,
    getEras(),
    getGalleryItems(),
  ])
  const era = eras.find((entry) => entry.slug === slug) ?? notFound()
  const selectedArtist = query.artist
  const selectedCrew = query.crew

  const filtered = items.filter((item) => {
    const inEra = item.year >= era.startYear && (era.endYear === null || item.year <= era.endYear)
    const matchesArtist = !selectedArtist || item.artist.split(",").map((value) => value.trim()).includes(selectedArtist)
    const matchesCrew = !selectedCrew || [item.crew, item.crew2].some((value) => value?.split(",").map((part) => part.trim()).includes(selectedCrew))
    return inEra && matchesArtist && matchesCrew
  })
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const requestedPage = Number.parseInt(query.page ?? "1", 10)
  const currentPage = Math.min(Math.max(Number.isNaN(requestedPage) ? 1 : requestedPage, 1), pageCount)
  const visibleItems = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function pageHref(page: number) {
    const params = new URLSearchParams()
    if (query.artist) params.set("artist", query.artist)
    if (query.crew) params.set("crew", query.crew)
    if (page > 1) params.set("page", String(page))
    const suffix = params.toString()
    return `/timeline/${era.slug}${suffix ? `?${suffix}` : ""}`
  }

  return (
    <main className="min-h-screen bg-black text-white">
      <Header />
      <section className="border-t border-white/10 px-4 py-16 md:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-10">
          <Link href="/timeline" className="w-fit font-mono text-xs text-white/45 transition hover:text-lime-400">
            ← ВСЕ ЭПОХИ
          </Link>
          <header className="grid gap-6 border-b border-lime-400 pb-8 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="font-mono text-xs tracking-[0.25em] text-lime-400">ЭПОХА / АРХИВ</p>
              <h1 className="mt-3 text-balance font-sans text-5xl font-black uppercase leading-none md:text-7xl">{era.label}</h1>
              <p className="mt-4 font-mono text-xs text-white/35">{filtered.length} РАБОТ</p>
            </div>
            <p className="max-w-2xl font-mono text-sm leading-relaxed text-white/55">{era.editorialText}</p>
          </header>

          {visibleItems.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {visibleItems.map((item) => (
                <article key={item.id} className="group flex flex-col gap-2">
                  <div className="aspect-[4/3] overflow-hidden border border-white/10 bg-white/5 transition group-hover:border-lime-400">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.image} alt={item.title} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" loading="lazy" />
                  </div>
                  <p className="truncate font-mono text-xs text-white/60">{item.artist} · {item.year}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="flex min-h-64 items-center justify-center border border-dashed border-white/15 font-mono text-xs text-white/30">
              РАБОТЫ ЭТОЙ ЭПОХИ ПОКА НЕ ДОБАВЛЕНЫ
            </div>
          )}

          {pageCount > 1 && (
            <nav aria-label="Страницы эпохи" className="flex items-center justify-center gap-4 border-t border-white/10 pt-8">
              {currentPage > 1 ? (
                <Link href={pageHref(currentPage - 1)} className="border border-white/20 px-4 py-2 font-mono text-xs hover:border-lime-400 hover:text-lime-400">← НАЗАД</Link>
              ) : <span className="px-4 py-2" />}
              <span className="font-mono text-xs text-white/45">СТРАНИЦА {currentPage} / {pageCount}</span>
              {currentPage < pageCount ? (
                <Link href={pageHref(currentPage + 1)} className="border border-white/20 px-4 py-2 font-mono text-xs hover:border-lime-400 hover:text-lime-400">ДАЛЬШЕ →</Link>
              ) : <span className="px-4 py-2" />}
            </nav>
          )}
        </div>
      </section>
      <Footer />
    </main>
  )
}
