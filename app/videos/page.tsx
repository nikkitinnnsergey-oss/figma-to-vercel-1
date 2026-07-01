import { Header } from "@/components/header"
import { Videos } from "@/components/videos"
import { Footer } from "@/components/about"
import { getVideoItems } from "@/app/actions/public"

export const dynamic = "force-dynamic"

export default async function VideosPage() {
  const items = await getVideoItems()
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Videos items={items} />
      <Footer />
    </div>
  )
}
