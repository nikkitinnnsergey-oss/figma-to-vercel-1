"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { verifyInvite } from "@/app/actions/invite"

const MONO = { fontFamily: "'Courier New', monospace" }

export function AdminAuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [name, setName] = useState("")
  const [invite, setInvite] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === "sign-up") {
        const res = await verifyInvite(invite)
        if (!res.ok) {
          setError(res.error ?? "Ошибка")
          setLoading(false)
          return
        }
        const { error } = await authClient.signUp.email({ email, password, name: name || email })
        if (error) {
          setError(error.message ?? "Не удалось зарегистрироваться")
          setLoading(false)
          return
        }
      } else {
        const { error } = await authClient.signIn.email({ email, password, rememberMe: true })
        if (error) {
          setError(error.message ?? "Неверный email или пароль")
          setLoading(false)
          return
        }
      }
      router.push("/admin")
      router.refresh()
    } catch {
      setError("Что-то пошло не так")
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4">
      {mode === "sign-up" && (
        <label className="flex flex-col gap-1">
          <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
            ИНВАЙТ-КОД
          </span>
          <input
            value={invite}
            onChange={(e) => setInvite(e.target.value)}
            required
            className="border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
            style={{ ...MONO, fontSize: 13 }}
          />
        </label>
      )}
      {mode === "sign-up" && (
        <label className="flex flex-col gap-1">
          <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
            ИМЯ
          </span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
            style={{ ...MONO, fontSize: 13 }}
          />
        </label>
      )}
      <label className="flex flex-col gap-1">
        <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
          EMAIL
        </span>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
          style={{ ...MONO, fontSize: 13 }}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
          ПАРОЛЬ
        </span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          className="border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
          style={{ ...MONO, fontSize: 13 }}
        />
      </label>

      {error && (
        <p className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-400" style={{ ...MONO, fontSize: 12 }}>
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300 disabled:opacity-50"
        style={{ ...MONO, letterSpacing: "0.2em" }}
      >
        {loading ? "..." : mode === "sign-up" ? "СОЗДАТЬ АДМИНА" : "ВОЙТИ"}
      </button>

      <p className="text-center text-white/40" style={{ ...MONO, fontSize: 12 }}>
        {mode === "sign-up" ? (
          <a href="/admin/sign-in" className="hover:text-lime-400">
            уже есть аккаунт? войти
          </a>
        ) : (
          <a href="/admin/sign-up" className="hover:text-lime-400">
            регистрация по инвайту
          </a>
        )}
      </p>
    </form>
  )
}
