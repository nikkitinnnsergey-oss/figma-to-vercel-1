import { Header } from "@/components/header"
import { Gallery } from "@/components/gallery"
import { Footer } from "@/components/about"

export default function GalleryPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Gallery />
      <Footer />
    </div>
  )
}
