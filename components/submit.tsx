"use client"

import type React from "react"

import { useState, useEffect, useCallback } from "react"
import { SectionTitle } from "./gallery"
import { Upload, Link as LinkIcon, ImagePlus, Video as VideoIcon, Trash2, CheckCircle2, X } from "lucide-react"
import {
  createSubmission,
  getMySubmissions,
  withdrawSubmission,
  type MySubmission,
} from "@/app/actions/public"
import { upload } from "@vercel/blob/client"
import exifr from "exifr"

const MONO = { fontFamily: "'Courier New', monospace" }
const STORAGE_KEY = "gorky-my-submissions"

type Ref = { id: number; token: string }

function readRefs(): Ref[] {
  if (typeof window === "undefined") return []
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")
  } catch {
    return []
  }
}

function writeRefs(refs: Ref[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(refs))
}

export function Submit() {
  const [mode, setMode] = useState<"photo" | "video">("photo")
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [mine, setMine] = useState<MySubmission[]>([])

  const refreshMine = useCallback(async () => {
    const refs = readRefs()
    if (refs.length === 0) {
      setMine([])
      return
    }
    try {
      const rows = await getMySubmissions(refs)
      setMine(rows)
      // Drop refs that no longer exist server-side (e.g. removed by admin).
      const alive = new Set(rows.map((r) => r.id))
      const pruned = refs.filter((r) => alive.has(r.id))
      if (pruned.length !== refs.length) writeRefs(pruned)
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    refreshMine()
  }, [refreshMine])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    const dropped = Array.from(e.dataTransfer.files)
    setFiles((p) => [...p, ...dropped])
  }

  async function handleWithdraw(id: number) {
    const refs = readRefs()
    const ref = refs.find((r) => r.id === id)
    if (!ref) return
    if (!confirm("Отозвать эту работу? Её удалят из очереди на модерацию.")) return
    try {
      await withdrawSubmission(id, ref.token)
      writeRefs(refs.filter((r) => r.id !== id))
      setMine((prev) => prev.filter((r) => r.id !== id))
      setToast("Работа отозвана")
    } catch {
      setToast("Не удалось отозвать работу")
    }
  }

  async function extractMeta(file: File): Promise<string> {
    let exif: Record<string, unknown> = {}
    try {
      exif = (await exifr.parse(file, { tiff: true, exif: true, gps: true })) || {}
    } catch {
      exif = {}
    }
    const pick = (v: unknown) => (v instanceof Date ? v.toISOString() : (v ?? null))
    return JSON.stringify({
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || null,
      width: pick(exif.ExifImageWidth ?? exif.ImageWidth),
      height: pick(exif.ExifImageHeight ?? exif.ImageHeight),
      cameraMake: pick(exif.Make),
      cameraModel: pick(exif.Model),
      lens: pick(exif.LensModel),
      dateTaken: pick(exif.DateTimeOriginal ?? exif.CreateDate ?? exif.ModifyDate),
      iso: pick(exif.ISO),
      fNumber: pick(exif.FNumber),
      exposureTime: pick(exif.ExposureTime),
      focalLength: pick(exif.FocalLength),
      gpsLat: pick(exif.latitude),
      gpsLng: pick(exif.longitude),
    })
  }

  async function action(formData: FormData) {
    setBusy(true)
    setMsg(null)
    setError(null)
    try {
      let blobPathname: string | undefined
      let meta: string | undefined

      if (mode === "photo") {
        const file = files[0]
        if (!file) throw new Error("Загрузите изображение")
        if (file.size > 20 * 1024 * 1024) throw new Error("Файл больше 20 МБ")
        // Read EXIF in the browser from the original file (no compression).
        meta = await extractMeta(file)
        // Upload the original file straight to Blob, bypassing the server action body limit.
        const blob = await upload(`submissions/${file.name}`, file, {
          access: "private",
          handleUploadUrl: "/api/upload",
        })
        blobPathname = blob.pathname
      }

      const res = await createSubmission({
        kind: mode,
        title: (formData.get("title") as string) || "",
        artist: (formData.get("artist") as string) || undefined,
        crew: (formData.get("crew") as string) || undefined,
        year: (formData.get("year") as string) || undefined,
        type: (formData.get("type") as string) || undefined,
        location: (formData.get("location") as string) || undefined,
        note: (formData.get("note") as string) || undefined,
        contact: (formData.get("contact") as string) || undefined,
        videoUrl: (formData.get("videoUrl") as string) || undefined,
        blobPathname,
        meta,
      })
      // Remember this submission on this device so the visitor can track/withdraw it.
      if (res?.id && res?.token) {
        writeRefs([{ id: res.id, token: res.token }, ...readRefs()])
        await refreshMine()
      }
      setMsg("Отправлено на модерацию. Спасибо!")
      setToast("Фотография отправлена на модерацию")
      setFiles([])
      ;(document.getElementById("submit-form") as HTMLFormElement | null)?.reset()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка отправки")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="submit" className="border-b border-lime-400/20 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="05 / contribute" title="Загрузить" />
        <p className="mt-4 max-w-2xl text-white/60" style={MONO}>
          Снимали работу на направлении? Залейте фото или приложите ссылку на YouTube / Vimeo / Яндекс.Диск — модерация и
          публикация в архиве.
        </p>

        <div className="mt-8 flex gap-2">
          <button
            type="button"
            onClick={() => setMode("photo")}
            className={`flex items-center gap-2 border px-4 py-2 tracking-widest transition ${
              mode === "photo"
                ? "border-lime-400 bg-lime-400 text-black"
                : "border-white/20 text-white/70 hover:border-lime-400"
            }`}
            style={{ ...MONO, fontSize: 11 }}
          >
            <ImagePlus className="h-4 w-4" /> ФОТО
          </button>
          <button
            type="button"
            onClick={() => setMode("video")}
            className={`flex items-center gap-2 border px-4 py-2 tracking-widest transition ${
              mode === "video"
                ? "border-fuchsia-500 bg-fuchsia-500 text-black"
                : "border-white/20 text-white/70 hover:border-fuchsia-500"
            }`}
            style={{ ...MONO, fontSize: 11 }}
          >
            <VideoIcon className="h-4 w-4" /> ВИДЕО
          </button>
        </div>

        <form id="submit-form" action={action} className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {mode === "photo" ? (
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
                className="flex aspect-[16/9] cursor-pointer flex-col items-center justify-center border-2 border-dashed border-white/20 bg-black p-10 text-center transition hover:border-lime-400"
              >
                <Upload className="h-10 w-10 text-lime-400" />
                <div className="mt-4 text-white" style={{ fontFamily: "'Impact', sans-serif", fontSize: 28 }}>
                  ПЕРЕТАЩИТЕ ФАЙЛ
                </div>
                <div className="mt-1 text-white/40" style={{ ...MONO, fontSize: 12 }}>
                  jpg · png · webp · до 20мб
                </div>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                />
                {files.length > 0 && (
                  <div className="mt-4 text-lime-400" style={{ ...MONO, fontSize: 12 }}>
                    выбрано: {files[0].name}
                  </div>
                )}
              </label>
            ) : (
              <div className="space-y-3">
                <Field label="Ссылка YouTube / Vimeo / Яндекс.Диск" icon={<LinkIcon className="h-3 w-3" />}>
                  <input
                    name="videoUrl"
                    required
                    type="url"
                    placeholder="https://youtube.com/..."
                    className="w-full border border-white/20 bg-black px-3 py-3 text-white focus:border-fuchsia-500 focus:outline-none"
                    style={{ ...MONO, fontSize: 13 }}
                  />
                </Field>
                <p className="text-white/40" style={{ ...MONO, fontSize: 11 }}>
                  Видео принимаются только ссылками на внешние ресурсы.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <Field label="Название работы">
              <Input name="title" placeholder="Burner Реутово" required />
            </Field>
            <Field label="Художник / тег">
              <Input name="artist" placeholder="ZEKS" />
            </Field>
            <Field label="Команда">
              <Input name="crew" placeholder="GRK" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Год">
                <Input name="year" placeholder="2025" type="number" />
              </Field>
              <Field label="Тип">
                <select
                  name="type"
                  className="w-full border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
                  style={{ ...MONO, fontSize: 13 }}
                >
                  <option value="train">train</option>
                  <option value="wall">wall</option>
                  <option value="wholecar">wholecar</option>
                  <option value="throwup">throw-up</option>
                  <option value="tag">tag</option>
                </select>
              </Field>
            </div>
            <Field label="Локация">
              <Input name="location" placeholder="ст. Реутово" />
            </Field>
            <Field label="Контакт (необязательно)">
              <Input name="contact" placeholder="telegram / email" />
            </Field>
            <Field label="Комментарий">
              <textarea
                name="note"
                rows={2}
                className="w-full border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
                style={{ ...MONO, fontSize: 13 }}
              />
            </Field>
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300 disabled:opacity-50"
              style={{ ...MONO, letterSpacing: "0.2em" }}
            >
              {busy ? "ОТПРАВКА..." : "ОТПРАВИТЬ НА МОДЕРАЦИЮ"}
            </button>
            {msg && (
              <p className="border border-lime-400/40 bg-lime-400/10 px-3 py-2 text-lime-400" style={{ ...MONO, fontSize: 12 }}>
                {msg}
              </p>
            )}
            {error && (
              <p className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-400" style={{ ...MONO, fontSize: 12 }}>
                {error}
              </p>
            )}
          </div>
        </form>

        {mine.length > 0 && (
          <div className="mt-16 border-t border-white/10 pt-10">
            <div className="mb-4 tracking-widest text-white/40" style={{ ...MONO, fontSize: 11 }}>
              МОИ ЗАГРУЗКИ · {mine.length}
            </div>
            <p className="mb-6 max-w-2xl text-white/40" style={{ ...MONO, fontSize: 11 }}>
              Список сохраняется на этом устройстве. Вы можете отозвать свою работу, пока она не опубликована.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mine.map((s) => (
                <div key={s.id} className="flex gap-3 border border-white/10 bg-black p-3">
                  <div className="h-20 w-20 shrink-0 overflow-hidden border border-white/10 bg-zinc-900">
                    {s.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={s.imageUrl || "/placeholder.svg"}
                        alt={s.title}
                        crossOrigin="anonymous"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-full items-center justify-center text-white/30"
                        style={{ ...MONO, fontSize: 10 }}
                      >
                        ВИДЕО
                      </div>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="truncate text-white" style={{ ...MONO, fontSize: 13 }}>
                        {s.title}
                      </div>
                      <StatusBadge status={s.status} />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleWithdraw(s.id)}
                      className="mt-2 flex items-center gap-1 self-start text-red-400 hover:text-red-300"
                      style={{ ...MONO, fontSize: 11 }}
                    >
                      <Trash2 className="h-3 w-3" /> отозвать
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {toast && (
        <div
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 border border-lime-400 bg-black px-5 py-3 text-lime-400 shadow-lg"
          style={{ ...MONO, fontSize: 13 }}
          role="status"
        >
          <CheckCircle2 className="h-4 w-4" />
          {toast}
          <button onClick={() => setToast(null)} className="ml-2 text-white/40 hover:text-white" aria-label="Закрыть">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </section>
  )
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    pending: { label: "на модерации", cls: "border-yellow-500/40 bg-yellow-500/10 text-yellow-400" },
    approved: { label: "опубликовано", cls: "border-lime-400/40 bg-lime-400/10 text-lime-400" },
    rejected: { label: "отклонено", cls: "border-red-500/40 bg-red-500/10 text-red-400" },
  }
  const s = map[status] ?? map.pending
  return (
    <span className={`mt-1 inline-block border px-2 py-0.5 ${s.cls}`} style={{ ...MONO, fontSize: 10 }}>
      {s.label}
    </span>
  )
}

function Field({ label, icon, children }: { label: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center gap-1 tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
        {icon} {label.toUpperCase()}
      </span>
      {children}
    </label>
  )
}

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="w-full border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
      style={{ ...MONO, fontSize: 13 }}
    />
  )
}
