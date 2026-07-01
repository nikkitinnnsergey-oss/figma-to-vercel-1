import { Header } from "@/components/header"
import { Crews } from "@/components/artists"
import { Footer } from "@/components/about"
import { getGalleryItems } from "@/app/actions/public"

export const dynamic = "force-dynamic"

export default async function CrewsPage() {
  const items = await getGalleryItems()
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Crews items={items} />
      <Footer />
    </div>
  )
}
