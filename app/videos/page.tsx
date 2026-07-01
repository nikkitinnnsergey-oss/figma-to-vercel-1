import { Header } from "@/components/header"
import { Videos } from "@/components/videos"
import { Footer } from "@/components/about"

export default function VideosPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Videos />
      <Footer />
    </div>
  )
}
