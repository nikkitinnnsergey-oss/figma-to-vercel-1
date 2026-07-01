import { Header } from "@/components/header"
import { Hero } from "@/components/hero"
import { Gallery } from "@/components/gallery"
import { Artists } from "@/components/artists"
import { Submit } from "@/components/submit"
import { About, Footer } from "@/components/about"

export default function HomePage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Hero />
      <Gallery />
      <Artists />
      <Submit />
      <About />
      <Footer />
    </div>
  )
}
