import { Header } from "@/components/header"
import { Hero } from "@/components/hero"
import { Gallery } from "@/components/gallery"
import { Artists } from "@/components/artists"
import { Submit } from "@/components/submit"
import { About, Footer } from "@/components/about"
import { getGalleryItems } from "@/app/actions/public"

export const dynamic = "force-dynamic"

export default async function HomePage() {
  const items = await getGalleryItems()
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Hero />
      <Gallery items={items} />
      <Artists items={items} />
      <Submit />
      <About />
      <Footer />
    </div>
  )
}
