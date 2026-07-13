import { Header } from "@/components/header"
import { Timeline } from "@/components/timeline"
import { Footer } from "@/components/about"
import { getEras, getGalleryItems, getCrewNames, getArtistNames } from "@/app/actions/public"
import { getAdmin } from "@/lib/require-admin"

export const dynamic = "force-dynamic"

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ artist?: string; crew?: string }>
}) {
  const [items, eras, crewNames, artistNames, admin] = await Promise.all([
    getGalleryItems(),
    getEras(),
    getCrewNames(),
    getArtistNames(),
    getAdmin(),
  ])
  const { artist, crew } = await searchParams
  const filteredItems = items.filter((item) => {
    const matchesArtist = !artist || item.artist.split(",").map((value) => value.trim()).includes(artist)
    const matchesCrew = !crew || [item.crew, item.crew2].some((value) => value?.split(",").map((part) => part.trim()).includes(crew))
    return matchesArtist && matchesCrew
  })
  const query = new URLSearchParams()
  if (artist) query.set("artist", artist)
  if (crew) query.set("crew", crew)
  const filterQuery = query.size > 0 ? `?${query.toString()}` : ""

  return (
    <main className="min-h-screen bg-black text-white">
      <Header />
      <Timeline
        items={filteredItems}
        eras={eras}
        filterQuery={filterQuery}
        isAdmin={!!admin}
        crewNames={crewNames}
        artistNames={artistNames}
      />
      <Footer />
    </main>
  )
}
