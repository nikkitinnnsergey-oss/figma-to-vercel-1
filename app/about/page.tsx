import { Header } from "@/components/header"
import { About, Footer } from "@/components/about"

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <About />
      <Footer />
    </div>
  )
}
