import { Header } from "@/components/header"
import { Artists, Crews } from "@/components/artists"
import { Footer } from "@/components/about"

export default function ArtistsPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Artists />
      <Crews />
      <Footer />
    </div>
  )
}
