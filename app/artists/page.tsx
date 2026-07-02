import { Header } from "@/components/header"
import { Artists, Crews } from "@/components/artists"
import { Footer } from "@/components/about"
import { getGalleryItems, getCrewNames, getArtistNames } from "@/app/actions/public"
import { getAdmin } from "@/lib/require-admin"

export const dynamic = "force-dynamic"

export default async function ArtistsPage() {
  const [items, crewNames, artistNames, admin] = await Promise.all([
    getGalleryItems(),
    getCrewNames(),
    getArtistNames(),
    getAdmin(),
  ])
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Artists items={items} artistNames={artistNames} crewNames={crewNames} isAdmin={!!admin} />
      <Crews items={items} crewNames={crewNames} artistNames={artistNames} isAdmin={!!admin} />
      <Footer />
    </div>
  )
}
