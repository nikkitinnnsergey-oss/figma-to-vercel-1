import { redirect } from "next/navigation"
import { getAdmin } from "@/lib/require-admin"
import { listSubmissions } from "@/app/actions/admin"
import { getPieces, getVideos } from "@/app/actions/public"
import { AdminDashboard } from "@/components/admin-dashboard"

export const dynamic = "force-dynamic"

export default async function AdminPage() {
  const admin = await getAdmin()
  if (!admin) redirect("/admin/sign-in")

  const [subs, pieces, videos] = await Promise.all([listSubmissions(), getPieces(), getVideos()])

  return <AdminDashboard admin={{ name: admin.name, email: admin.email }} subs={subs} pieces={pieces} videos={videos} />
}
