"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import {
  approveSubmission,
  rejectSubmission,
  deleteSubmission,
  addPiece,
  addVideo,
  deletePiece,
  deleteVideo,
} from "@/app/actions/admin"

const MONO = { fontFamily: "'Courier New', monospace" }
const IMPACT = { fontFamily: "'Impact', 'Arial Black', sans-serif" }

type Sub = {
  id: number
  kind: string
  title: string
  artist: string | null
  crew: string | null
  year: number | null
  type: string | null
  location: string | null
  note: string | null
  imageUrl: string | null
  videoUrl: string | null
  contact: string | null
  status: string
}
type Piece = { id: number; title: string; artist: string; year: number | null; imageUrl: string; type: string }
type Video = { id: number; title: string; author: string; platform: string; url: string }

type Tab = "pending" | "add" | "content"

export function AdminDashboard({
  admin,
  subs,
  pieces,
  videos,
}: {
  admin: { name: string; email: string }
  subs: Sub[]
  pieces: Piece[]
  videos: Video[]
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>("pending")
  const [isPending, startTransition] = useTransition()
  const pending = subs.filter((s) => s.status === "pending")

  function run(fn: () => Promise<unknown>) {
    startTransition(async () => {
      await fn()
      router.refresh()
    })
  }

  async function signOut() {
    await authClient.signOut()
    router.push("/admin/sign-in")
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-lime-400/20 px-6 py-4">
        <div>
          <div style={IMPACT} className="text-2xl">
            АДМИНКА
          </div>
          <div className="text-white/40" style={{ ...MONO, fontSize: 11 }}>
            {admin.name} · {admin.email}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a href="/" className="border border-white/20 px-4 py-2 hover:border-lime-400" style={{ ...MONO, fontSize: 11 }}>
            НА САЙТ
          </a>
          <button
            onClick={signOut}
            className="border border-white/20 px-4 py-2 hover:border-red-500 hover:text-red-400"
            style={{ ...MONO, fontSize: 11 }}
          >
            ВЫЙТИ
          </button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2 border-b border-white/10 px-6 py-4">
        <TabBtn active={tab === "pending"} onClick={() => setTab("pending")}>
          НА МОДЕРАЦИИ ({pending.length})
        </TabBtn>
        <TabBtn active={tab === "add"} onClick={() => setTab("add")}>
          ДОБАВИТЬ
        </TabBtn>
        <TabBtn active={tab === "content"} onClick={() => setTab("content")}>
          КОНТЕНТ ({pieces.length + videos.length})
        </TabBtn>
      </div>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {tab === "pending" && (
          <div className="space-y-4">
            {pending.length === 0 && (
              <p className="text-white/40" style={MONO}>
                Новых заявок нет.
              </p>
            )}
            {pending.map((s) => (
              <div key={s.id} className="grid grid-cols-1 gap-4 border border-white/15 p-4 md:grid-cols-[200px_1fr_auto]">
                <div className="aspect-video overflow-hidden border border-white/10 bg-zinc-900">
                  {s.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.imageUrl || "/placeholder.svg"} alt={s.title} crossOrigin="anonymous" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-white/30" style={{ ...MONO, fontSize: 11 }}>
                      {s.kind === "video" ? "ВИДЕО" : "нет фото"}
                    </div>
                  )}
                </div>
                <div className="space-y-1" style={MONO}>
                  <div className="text-lg text-white" style={IMPACT}>
                    {s.title}
                  </div>
                  <div className="text-sm text-white/60">
                    {[s.artist, s.crew, s.year, s.type, s.location].filter(Boolean).join(" · ")}
                  </div>
                  {s.videoUrl && (
                    <a href={s.videoUrl} target="_blank" rel="noreferrer" className="block text-sm text-lime-400 hover:underline">
                      {s.videoUrl}
                    </a>
                  )}
                  {s.note && <p className="text-sm text-white/50">{s.note}</p>}
                  {s.contact && <p className="text-xs text-white/40">контакт: {s.contact}</p>}
                  <span className="inline-block bg-yellow-500/20 px-2 py-0.5 text-xs text-yellow-400">
                    {s.kind.toUpperCase()}
                  </span>
                </div>
                <div className="flex gap-2 md:flex-col">
                  <button
                    disabled={isPending}
                    onClick={() => run(() => approveSubmission(s.id))}
                    className="bg-lime-400 px-4 py-2 text-black hover:bg-lime-300 disabled:opacity-50"
                    style={{ ...MONO, fontSize: 11 }}
                  >
                    ОДОБРИТЬ
                  </button>
                  <button
                    disabled={isPending}
                    onClick={() => run(() => rejectSubmission(s.id))}
                    className="border border-white/20 px-4 py-2 hover:border-red-500 hover:text-red-400 disabled:opacity-50"
                    style={{ ...MONO, fontSize: 11 }}
                  >
                    ОТКЛОНИТЬ
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "add" && (
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            <AddPieceForm onDone={() => run(async () => {})} />
            <AddVideoForm onDone={() => run(async () => {})} />
          </div>
        )}

        {tab === "content" && (
          <div className="space-y-10">
            <div>
              <h2 className="mb-4 text-xl" style={IMPACT}>
                РАБОТЫ ({pieces.length})
              </h2>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {pieces.map((p) => (
                  <div key={p.id} className="group relative border border-white/10">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.imageUrl || "/placeholder.svg"} alt={p.title} crossOrigin="anonymous" className="aspect-square w-full object-cover" />
                    <div className="p-2" style={{ ...MONO, fontSize: 11 }}>
                      <div className="truncate text-white">{p.title}</div>
                      <div className="truncate text-white/40">{p.artist}</div>
                    </div>
                    <button
                      disabled={isPending}
                      onClick={() => run(() => deletePiece(p.id))}
                      className="absolute right-1 top-1 bg-red-500/80 px-2 py-1 text-black opacity-0 transition group-hover:opacity-100"
                      style={{ ...MONO, fontSize: 10 }}
                    >
                      УДАЛИТЬ
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h2 className="mb-4 text-xl" style={IMPACT}>
                ВИДЕО ({videos.length})
              </h2>
              <div className="space-y-2">
                {videos.map((v) => (
                  <div key={v.id} className="flex items-center justify-between border border-white/10 px-4 py-3" style={MONO}>
                    <div>
                      <div className="text-white">{v.title}</div>
                      <div className="text-xs text-white/40">
                        {v.author} · {v.platform} · {v.url}
                      </div>
                    </div>
                    <button
                      disabled={isPending}
                      onClick={() => run(() => deleteVideo(v.id))}
                      className="border border-white/20 px-3 py-1 hover:border-red-500 hover:text-red-400"
                      style={{ fontSize: 11 }}
                    >
                      УДАЛИТЬ
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 tracking-widest transition ${
        active ? "bg-lime-400 text-black" : "border border-white/20 text-white/70 hover:border-lime-400"
      }`}
      style={{ ...MONO, fontSize: 11 }}
    >
      {children}
    </button>
  )
}

function AddPieceForm({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function action(formData: FormData) {
    setBusy(true)
    setMsg(null)
    try {
      await addPiece(formData)
      setMsg("Работа добавлена")
      onDone()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Ошибка")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form action={action} className="space-y-3">
      <h2 className="text-xl" style={IMPACT}>
        ДОБАВИТЬ РАБОТУ
      </h2>
      <AdminInput name="title" label="Название" required />
      <AdminInput name="artist" label="Художник" required />
      <AdminInput name="crew" label="Команда" />
      <div className="grid grid-cols-2 gap-3">
        <AdminInput name="year" label="Год" type="number" />
        <label className="flex flex-col gap-1">
          <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
            ТИП
          </span>
          <select name="type" className="border border-white/20 bg-black px-3 py-2 text-white" style={{ ...MONO, fontSize: 13 }}>
            <option value="train">train</option>
            <option value="wall">wall</option>
            <option value="wholecar">wholecar</option>
            <option value="throwup">throw-up</option>
            <option value="tag">tag</option>
          </select>
        </label>
      </div>
      <AdminInput name="location" label="Локация" />
      <AdminInput name="imageUrl" label="Ссылка на изображение (или файл ниже)" />
      <label className="flex flex-col gap-1">
        <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
          ФАЙЛ
        </span>
        <input name="file" type="file" accept="image/*" className="text-white/70" style={{ ...MONO, fontSize: 12 }} />
      </label>
      <AdminInput name="note" label="Комментарий" />
      <button
        type="submit"
        disabled={busy}
        className="w-full bg-lime-400 px-6 py-3 text-black hover:bg-lime-300 disabled:opacity-50"
        style={{ ...MONO, letterSpacing: "0.15em" }}
      >
        {busy ? "..." : "ДОБАВИТЬ"}
      </button>
      {msg && (
        <p className="text-lime-400" style={{ ...MONO, fontSize: 12 }}>
          {msg}
        </p>
      )}
    </form>
  )
}

function AddVideoForm({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function action(formData: FormData) {
    setBusy(true)
    setMsg(null)
    try {
      await addVideo(formData)
      setMsg("Видео добавлено")
      onDone()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Ошибка")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form action={action} className="space-y-3">
      <h2 className="text-xl" style={IMPACT}>
        ДОБАВИТЬ ВИДЕО
      </h2>
      <AdminInput name="title" label="Название" required />
      <AdminInput name="author" label="Автор / команда" required />
      <AdminInput name="year" label="Год" type="number" />
      <AdminInput name="url" label="Ссылка (YouTube / Vimeo / Яндекс.Диск / др.)" required />
      <AdminInput name="thumbnail" label="Ссылка на превью (необязательно)" />
      <button
        type="submit"
        disabled={busy}
        className="w-full bg-fuchsia-500 px-6 py-3 text-black hover:bg-fuchsia-400 disabled:opacity-50"
        style={{ ...MONO, letterSpacing: "0.15em" }}
      >
        {busy ? "..." : "ДОБАВИТЬ"}
      </button>
      {msg && (
        <p className="text-fuchsia-400" style={{ ...MONO, fontSize: 12 }}>
          {msg}
        </p>
      )}
    </form>
  )
}

function AdminInput({
  name,
  label,
  type = "text",
  required,
}: {
  name: string
  label: string
  type?: string
  required?: boolean
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
        {label.toUpperCase()}
      </span>
      <input
        name={name}
        type={type}
        required={required}
        className="border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
        style={{ ...MONO, fontSize: 13 }}
      />
    </label>
  )
}
