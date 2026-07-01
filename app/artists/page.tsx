import { Header } from "@/components/header"
import { Artists, Crews } from "@/components/artists"
import { Footer } from "@/components/about"
import { getGalleryItems } from "@/app/actions/public"

export const dynamic = "force-dynamic"

export default async function ArtistsPage() {
  const items = await getGalleryItems()
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Artists items={items} />
      <Crews items={items} />
      <Footer />
    </div>
  )
}
