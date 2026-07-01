import { auth } from "@/lib/auth"
import { headers } from "next/headers"

export async function getAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user ?? null
}

export async function requireAdmin() {
  const admin = await getAdmin()
  if (!admin) throw new Error("Unauthorized")
  return admin
}
