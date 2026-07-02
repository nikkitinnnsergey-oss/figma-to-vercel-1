import { Header } from "@/components/header"
import { Gallery } from "@/components/gallery"
import { Footer } from "@/components/about"
import { getGalleryItems, getCrewNames, getArtistNames } from "@/app/actions/public"
import { getAdmin } from "@/lib/require-admin"

export const dynamic = "force-dynamic"

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ crew?: string; artist?: string }>
}) {
  const [items, crewNames, artistNames, admin] = await Promise.all([
    getGalleryItems(),
    getCrewNames(),
    getArtistNames(),
    getAdmin(),
  ])
  const { crew, artist } = await searchParams
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Gallery
        items={items}
        initialCrew={crew}
        initialArtist={artist}
        isAdmin={!!admin}
        crewNames={crewNames}
        artistNames={artistNames}
      />
      <Footer />
    </div>
  )
}
