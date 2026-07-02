import { Header } from "@/components/header"
import { Crews } from "@/components/artists"
import { Footer } from "@/components/about"
import { getGalleryItems, getCrewNames, getArtistNames } from "@/app/actions/public"
import { getAdmin } from "@/lib/require-admin"

export const dynamic = "force-dynamic"

export default async function CrewsPage() {
  const [items, crewNames, artistNames, admin] = await Promise.all([
    getGalleryItems(),
    getCrewNames(),
    getArtistNames(),
    getAdmin(),
  ])
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Crews items={items} crewNames={crewNames} artistNames={artistNames} isAdmin={!!admin} />
      <Footer />
    </div>
  )
}
