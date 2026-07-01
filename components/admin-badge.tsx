import { headers } from "next/headers"
import Link from "next/link"
import { auth } from "@/lib/auth"
import { AdminBadgeSignOut } from "@/components/admin-badge-signout"

export async function AdminBadge() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return null

  return (
    <div
      className="fixed right-4 top-4 z-[100] flex items-center gap-3 rounded-full border border-lime-400/40 bg-black/80 px-4 py-2 backdrop-blur"
      style={{ fontFamily: "'Courier New', monospace" }}
    >
      <span className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-lime-400" />
        <span className="text-xs tracking-wider text-lime-400">
          ADMIN · {session.user.name || session.user.email}
        </span>
      </span>
      <Link href="/admin" className="text-xs tracking-wider text-white/70 transition hover:text-lime-400">
        ПАНЕЛЬ
      </Link>
      <AdminBadgeSignOut />
    </div>
  )
}
