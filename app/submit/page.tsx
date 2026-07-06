import { Header } from "@/components/header"
import { Submit } from "@/components/submit"
import { Footer } from "@/components/about"
import { getCrewNames, getArtistNames } from "@/app/actions/public"
import { getAdmin } from "@/lib/require-admin"

export const dynamic = "force-dynamic"

export default async function SubmitPage() {
  const [crewNames, artistNames, admin] = await Promise.all([
    getCrewNames(),
    getArtistNames(),
    getAdmin(),
  ])
  return (
    <div className="min-h-screen bg-black text-white">
      <Header />
      <Submit isAdmin={!!admin} crewNames={crewNames} artistNames={artistNames} />
      <Footer />
    </div>
  )
}
