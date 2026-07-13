import { redirect } from "next/navigation"
import { getAdmin } from "@/lib/require-admin"
import { listSubmissions, listDrafts, listArchive, getEntityRegistry } from "@/app/actions/admin"
import { listFeedback } from "@/app/actions/feedback"
import { getPieces, getVideos, getCrewNames, getArtistNames, getEras } from "@/app/actions/public"
import { AdminDashboard } from "@/components/admin-dashboard"

export const dynamic = "force-dynamic"

export default async function AdminPage() {
  const admin = await getAdmin()
  if (!admin) redirect("/admin/sign-in")

  const [subs, pieces, videos, feedback, drafts, crewNames, artistNames, eras, archive, artistRegistry, crewRegistry] =
    await Promise.all([
      listSubmissions(),
      getPieces(),
      getVideos(),
      listFeedback(),
      listDrafts(),
      getCrewNames(),
      getArtistNames(),
      getEras(),
      listArchive(),
      getEntityRegistry("artist"),
      getEntityRegistry("crew"),
    ])

  return (
    <AdminDashboard
      admin={{ name: admin.name, email: admin.email }}
      subs={subs}
      pieces={pieces}
      videos={videos}
      feedback={feedback}
      drafts={drafts}
      crewNames={crewNames}
      artistNames={artistNames}
      eras={eras}
      artistRegistry={artistRegistry}
      crewRegistry={crewRegistry}
      archive={archive}
    />
  )
}
