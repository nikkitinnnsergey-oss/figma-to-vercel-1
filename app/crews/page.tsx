import { Header } from "@/components/header"
import { Crews } from "@/components/artists"
import { Footer } from "@/components/about"

export default function CrewsPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Crews />
      <Footer />
    </div>
  )
}
