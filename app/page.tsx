import { Hero } from "@/components/hero"
import { Gallery } from "@/components/gallery"
import { Artists } from "@/components/artists"

export default function HomePage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <Hero />
      <Gallery />
      <Artists />
    </div>
  )
}
