import { Header } from "@/components/header"
import { Timeline } from "@/components/timeline"
import { Footer } from "@/components/about"
import { getEras, getGalleryItems } from "@/app/actions/public"

export const dynamic = "force-dynamic"

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ artist?: string; crew?: string }>
}) {
  const [items, eras] = await Promise.all([getGalleryItems(), getEras()])
  const { artist, crew } = await searchParams
  const filteredItems = items.filter((item) => {
    const matchesArtist = !artist || item.artist.split(",").map((value) => value.trim()).includes(artist)
    const matchesCrew = !crew || [item.crew, item.crew2].some((value) => value?.split(",").map((part) => part.trim()).includes(crew))
    return matchesArtist && matchesCrew
  })

  return (
    <main className="min-h-screen bg-black text-white">
      <Header />
      <Timeline items={filteredItems} eras={eras} />
      <Footer />
    </main>
  )
}
