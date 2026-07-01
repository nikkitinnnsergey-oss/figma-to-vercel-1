"use client"

import { useRouter } from "next/navigation"
import { signOut } from "@/lib/auth-client"

export function AdminBadgeSignOut() {
  const router = useRouter()
  return (
    <button
      onClick={async () => {
        await signOut()
        router.refresh()
      }}
      className="text-xs tracking-wider text-white/70 transition hover:text-fuchsia-400"
      style={{ fontFamily: "'Courier New', monospace" }}
    >
      ВЫЙТИ
    </button>
  )
}
