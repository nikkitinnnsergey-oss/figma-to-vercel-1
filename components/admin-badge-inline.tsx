"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { signOut, useSession } from "@/lib/auth-client"

const MONO = { fontFamily: "'Courier New', monospace" }

// Inline admin controls rendered inside the site header flow (не fixed),
// поэтому панель не перекрывает разделы навигации.
export function AdminBadgeInline() {
  const { data: session, isPending } = useSession()
  const router = useRouter()

  if (isPending || !session?.user) return null

  return (
    <div
      className="flex items-center gap-3 rounded-full border border-lime-400/40 bg-black/80 px-4 py-2"
      style={MONO}
    >
      <span className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-lime-400" />
        <span className="hidden text-xs tracking-wider text-lime-400 sm:inline">
          ADMIN · {session.user.name || session.user.email}
        </span>
      </span>
      <Link href="/admin" className="text-xs tracking-wider text-white/70 transition hover:text-lime-400">
        ПАНЕЛЬ
      </Link>
      <button
        onClick={async () => {
          await signOut()
          router.refresh()
        }}
        className="text-xs tracking-wider text-white/70 transition hover:text-fuchsia-400"
      >
        ВЫЙТИ
      </button>
    </div>
  )
}
