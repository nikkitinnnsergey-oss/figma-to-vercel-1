import { Header } from "@/components/header"
import { Gallery } from "@/components/gallery"
import { Footer } from "@/components/about"
import { getGalleryItems } from "@/app/actions/public"

export const dynamic = "force-dynamic"

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ crew?: string; artist?: string }>
}) {
  const items = await getGalleryItems()
  const { crew, artist } = await searchParams
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Gallery items={items} initialCrew={crew} initialArtist={artist} />
      <Footer />
    </div>
  )
}
