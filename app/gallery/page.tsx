import { Header } from "@/components/header"
import { Gallery } from "@/components/gallery"
import { Footer } from "@/components/about"
import { getGalleryItems } from "@/app/actions/public"

export const dynamic = "force-dynamic"

export default async function GalleryPage() {
  const items = await getGalleryItems()
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Gallery items={items} />
      <Footer />
    </div>
  )
}
