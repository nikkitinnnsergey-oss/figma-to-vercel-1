import { redirect } from "next/navigation"
import { getAdmin } from "@/lib/require-admin"
import { AdminAuthForm } from "@/components/admin-auth-form"

export default async function SignInPage() {
  const admin = await getAdmin()
  if (admin) redirect("/admin")

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-black px-6">
      <h1 className="mb-2 text-white" style={{ fontFamily: "'Impact', sans-serif", fontSize: 40 }}>
        АДМИНКА
      </h1>
      <p className="mb-8 tracking-widest text-white/40" style={{ fontFamily: "'Courier New', monospace", fontSize: 11 }}>
        АРХИВ · ГОРЬКОВСКОЕ НАПРАВЛЕНИЕ
      </p>
      <AdminAuthForm mode="sign-in" />
    </main>
  )
}
