import { Header } from "@/components/header"
import { Hero } from "@/components/hero"
import { Gallery } from "@/components/gallery"
import { Artists } from "@/components/artists"
import { Submit } from "@/components/submit"
import { About, Footer } from "@/components/about"
import { getGalleryItems, getCrewNames, getArtistNames } from "@/app/actions/public"
import { getAdmin } from "@/lib/require-admin"

export const dynamic = "force-dynamic"

export default async function HomePage() {
  const [items, crewNames, artistNames, admin] = await Promise.all([
    getGalleryItems(),
    getCrewNames(),
    getArtistNames(),
    getAdmin(),
  ])
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Hero items={items} />
      <Gallery items={items} isAdmin={!!admin} crewNames={crewNames} artistNames={artistNames} />
      <Artists items={items} artistNames={artistNames} crewNames={crewNames} isAdmin={!!admin} />
      <Submit isAdmin={!!admin} crewNames={crewNames} artistNames={artistNames} />
      <About />
      <Footer />
    </div>
  )
}
