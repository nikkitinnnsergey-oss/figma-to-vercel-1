"use client"

import type React from "react"

import { useState, useEffect, useCallback, useRef } from "react"
import { SectionTitle } from "./gallery"
import { Upload, Link as LinkIcon, ImagePlus, Video as VideoIcon, Trash2, CheckCircle2, X, Pencil } from "lucide-react"
import {
  createSubmission,
  getMySubmissions,
  withdrawSubmission,
  type MySubmission,
} from "@/app/actions/public"
import { upload } from "@vercel/blob/client"
import { LOCATIONS, joinPairs, artistCrewPairs } from "@/lib/pieces-data"
import { AdminAddPieceButton, ArtistCrewFields } from "@/components/admin-inline"
import exifr from "exifr"

const MONO = { fontFamily: "'Courier New', monospace" }
const STORAGE_KEY = "gorky-my-submissions"
const MAX_FILES = 10
const MAX_SIZE = 20 * 1024 * 1024

type Ref = { id: number; token: string }

// Per-photo metadata — каждое фото описывается отдельно.
type PhotoMeta = {
  artist: string
  crew: string
  year: string
  type: string
  location: string
  note: string
}

const EMPTY_META: PhotoMeta = { artist: "", crew: "", year: "", type: "train", location: "", note: "" }

// A file the visitor picked, already prepared for upload (HEIC converted to JPEG).
type Prepared = PhotoMeta & {
  key: string
  originalName: string // name shown to the user
  uploadFile: File // the file actually uploaded (JPEG if converted)
  previewUrl: string // object URL for the thumbnail
  exif: string // EXIF extracted from the original file
}

function isHeic(file: File) {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
}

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

// A small circular loading icon. Fills up like a ring when a numeric value is
// given (upload progress), otherwise spins indeterminately.
function ProgressRing({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" aria-hidden />
  }
  return (
    <span
      className="relative h-4 w-4 shrink-0 rounded-full"
      style={{ background: `conic-gradient(currentColor ${value * 3.6}deg, rgba(0,0,0,0.2) 0deg)` }}
      aria-hidden
    >
      <span className="absolute inset-[3px] rounded-full bg-lime-400" />
    </span>
  )
}

export function Submit({
  isAdmin = false,
  crewNames = [],
  artistNames = [],
}: {
  isAdmin?: boolean
  crewNames?: string[]
  artistNames?: string[]
} = {}) {
  const [mode, setMode] = useState<"photo" | "video">("photo")
  const [files, setFiles] = useState<Prepared[]>([])
  const [preparing, setPreparing] = useState(false)
  const [busy, setBusy] = useState(false)
  // Synchronous lock against double-submit. `busy` state alone is not enough
  // because a second submit can fire before React re-renders and disables the
  // button — that raced through and uploaded/created every photo twice.
  const submittingRef = useRef(false)
  const [progress, setProgress] = useState(0)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [mine, setMine] = useState<MySubmission[]>([])

  const refreshMine = useCallback(async () => {
    const refs = readRefs()
    try {
      // The server also matches by the session cookie, so uploads persist for
      // the session even when localStorage is unavailable (e.g. in an iframe).
      const rows = await getMySubmissions(refs)
      setMine(rows)
      // Keep localStorage in sync as a best-effort mirror of what still exists.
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

  // Clean up preview object URLs when the component unmounts.
  useEffect(() => {
    return () => {
      files.forEach((f) => URL.revokeObjectURL(f.previewUrl))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function prepareFile(file: File): Promise<Prepared> {
    // Read EXIF from the ORIGINAL file first (conversion strips metadata).
    const exif = await extractMeta(file)
    let uploadFile = file
    if (isHeic(file)) {
      // Browsers can't render HEIC, so convert to JPEG for preview + display.
      const heic2any = (await import("heic2any")).default
      const converted = (await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 })) as Blob
      const newName = file.name.replace(/\.(heic|heif)$/i, ".jpg")
      uploadFile = new File([converted], newName, { type: "image/jpeg" })
    }
    return {
      ...EMPTY_META,
      key: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      originalName: file.name,
      uploadFile,
      previewUrl: URL.createObjectURL(uploadFile),
      exif,
    }
  }

  async function addFiles(incoming: File[]) {
    setError(null)
    const images = incoming.filter((f) => f.type.startsWith("image/") || isHeic(f))
    if (images.length === 0) return

    const remaining = MAX_FILES - files.length
    if (remaining <= 0) {
      setError(`Можно загрузить не более ${MAX_FILES} файлов`)
      return
    }

    const tooBig = images.find((f) => f.size > MAX_SIZE)
    if (tooBig) {
      setError(`Файл "${tooBig.name}" больше 20 МБ`)
    }
    const accepted = images.filter((f) => f.size <= MAX_SIZE).slice(0, remaining)
    if (images.length > remaining) {
      setError(`Можно загрузить не более ${MAX_FILES} файлов — добавлены первые ${remaining}`)
    }
    if (accepted.length === 0) return

    setPreparing(true)
    try {
      const prepared: Prepared[] = []
      for (const file of accepted) {
        try {
          prepared.push(await prepareFile(file))
        } catch {
          setError(`Не удалось обработать файл "${file.name}"`)
        }
      }
      setFiles((p) => [...p, ...prepared])
    } finally {
      setPreparing(false)
    }
  }

  function removeFile(key: string) {
    setFiles((p) => {
      const target = p.find((f) => f.key === key)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return p.filter((f) => f.key !== key)
    })
    setEditingKey((cur) => (cur === key ? null : cur))
  }

  function patchPhoto(key: string, patch: Partial<PhotoMeta>) {
    setFiles((p) => p.map((f) => (f.key === key ? { ...f, ...patch } : f)))
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    addFiles(Array.from(e.dataTransfer.files))
  }

  async function handleWithdraw(id: number) {
    if (!confirm("Отозвать эту работу? Её удалят из очереди на модерацию.")) return
    const refs = readRefs()
    // Token from localStorage if present; otherwise the server verifies via session cookie.
    const token = refs.find((r) => r.id === id)?.token
    try {
      await withdrawSubmission(id, token)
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
    // Ignore a second submit while one is already in flight (double click /
    // double tap). Checked synchronously so no upload loop can start twice.
    if (submittingRef.current) return
    submittingRef.current = true
    setBusy(true)
    setProgress(0)
    setMsg(null)
    setError(null)
    try {
      // Контакт общий для всех фото — это контакт загрузившего.
      const contact = (formData.get("contact") as string) || undefined

      const newRefs: Ref[] = []

      if (mode === "photo") {
        if (files.length === 0) throw new Error("Загрузите изображение")
        // У каждого фото должен быть указан хотя бы художник.
        const missing = files.find((f) => !f.artist.trim())
        if (missing) {
          setEditingKey(missing.key)
          throw new Error("У каждого фото укажите художника — нажмите на превью, чтобы заполнить данные")
        }
        // Upload each prepared file and create one submission per photo,
        // используя его собственные метаданные.
        for (let i = 0; i < files.length; i++) {
          const f = files[i]
          const blob = await upload(`submissions/${f.uploadFile.name}`, f.uploadFile, {
            access: "private",
            handleUploadUrl: "/api/upload",
            // Aggregate progress across all files: completed files + current file's fraction.
            onUploadProgress: ({ percentage }) => {
              setProgress(Math.round(((i + percentage / 100) / files.length) * 100))
            },
          })
          const res = await createSubmission({
            kind: "photo",
            artist: f.artist.trim() || undefined,
            crew: f.crew.trim() || undefined,
            year: f.year || undefined,
            type: f.type || undefined,
            location: f.location.trim() || undefined,
            note: f.note.trim() || undefined,
            contact,
            blobPathname: blob.pathname,
            meta: f.exif,
          })
          if (res?.id && res?.token) newRefs.push({ id: res.id, token: res.token })
        }
      } else {
        const pair = joinPairs(
          formData.getAll("artist").map((v) => String(v)),
          formData.getAll("crew").map((v) => String(v)),
        )
        const res = await createSubmission({
          kind: "video",
          artist: pair.artist || undefined,
          crew: pair.crew || undefined,
          year: (formData.get("year") as string) || undefined,
          type: (formData.get("type") as string) || undefined,
          location: (formData.get("location") as string) || undefined,
          note: (formData.get("note") as string) || undefined,
          contact,
          videoUrl: (formData.get("videoUrl") as string) || undefined,
        })
        if (res?.id && res?.token) newRefs.push({ id: res.id, token: res.token })
      }

      // Remember these submissions on this device so the visitor can track/withdraw them.
      if (newRefs.length > 0) {
        writeRefs([...newRefs, ...readRefs()])
        await refreshMine()
      }

      const count = newRefs.length
      const noun = mode === "video" ? "Видео" : count > 1 ? `${count} фотографий` : "Фотография"
      setMsg("Отправлено на модерацию. Спасибо!")
      setToast(`${noun} отправлено на модерацию`)
      files.forEach((f) => URL.revokeObjectURL(f.previewUrl))
      setFiles([])
      ;(document.getElementById("submit-form") as HTMLFormElement | null)?.reset()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка отправки")
    } finally {
      setBusy(false)
      setProgress(0)
      submittingRef.current = false
    }
  }

  return (
    <section id="submit" className="border-b border-lime-400/20 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="05 / contribute" title="Загрузить" />
        <p className="mt-4 max-w-2xl text-white/60" style={MONO}>
          Есть чем поделиться? Залейте фото или приложите ссылку на{" "}
          <span style={{ fontFamily: "monospace" }}>YouTube / Vimeo / Яндекс.Диск</span> — после модерации мы опубликуем
          ваш материал.
        </p>
        <p
          className="mt-3 inline-block max-w-2xl rounded bg-white/5 px-3 py-1.5 text-amber-400/30"
          style={{ ...MONO, fontSize: 12 }}
        >
          Принимаются работы, сделанные только на горьковском направлении.
        </p>

        {isAdmin && (
          <div className="mt-8 border border-lime-400/40 bg-black p-5">
            <div className="text-lime-400" style={{ ...MONO, fontSize: 11, letterSpacing: "0.3em" }}>
              АДМИН · ПУБЛИКАЦИЯ НАПРЯМУЮ
            </div>
            <p className="mt-2 text-white/50" style={{ ...MONO, fontSize: 12 }}>
              Загрузите фото сразу в архив, минуя модерацию.
            </p>
            <div className="mt-4">
              <AdminAddPieceButton crewOptions={crewNames} artistOptions={artistNames} />
            </div>
          </div>
        )}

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
              <div className="space-y-4">
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={onDrop}
                  className="flex aspect-[16/9] cursor-pointer flex-col items-center justify-center border-2 border-dashed border-white/20 bg-black p-10 text-center transition hover:border-lime-400"
                >
                  <Upload className="h-10 w-10 text-lime-400" />
                  <div className="mt-4 text-white" style={{ fontFamily: "'Impact', sans-serif", fontSize: 28 }}>
                    ПЕРЕТАЩИТЕ ФАЙЛЫ
                  </div>
                  <div className="mt-1 text-white/40" style={{ ...MONO, fontSize: 12 }}>
                    jpg · png · webp · heic · до 20мб · до {MAX_FILES} шт.
                  </div>
                  <input
                    type="file"
                    accept="image/*,.heic,.heif"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      addFiles(Array.from(e.target.files ?? []))
                      e.target.value = ""
                    }}
                  />
                  {preparing && (
                    <div className="mt-4 text-lime-400" style={{ ...MONO, fontSize: 12 }}>
                      обработка файлов…
                    </div>
                  )}
                  {files.length > 0 && !preparing && (
                    <div className="mt-4 text-lime-400" style={{ ...MONO, fontSize: 12 }}>
                      выбрано: {files.length} / {MAX_FILES}
                    </div>
                  )}
                </label>

                {files.length > 0 && (
                  <>
                    <p className="text-white/40" style={{ ...MONO, fontSize: 11 }}>
                      Нажмите на фото, чтобы заполнить его данные (художник, команда, год, тип, локация).
                    </p>
                    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
                      {files.map((f) => {
                        const filled = Boolean(f.artist.trim())
                        return (
                          <div
                            key={f.key}
                            className={`group relative aspect-square overflow-hidden border bg-black ${
                              filled ? "border-lime-400/50" : "border-white/10"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setEditingKey(f.key)}
                              className="block h-full w-full cursor-pointer"
                              aria-label={`Редактировать данные ${f.originalName}`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={f.previewUrl || "/placeholder.svg"} alt={f.originalName} className="h-full w-full object-cover transition group-hover:opacity-70" />
                              <span className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100">
                                <Pencil className="h-5 w-5 text-lime-400" />
                              </span>
                            </button>
                            <span
                              className={`absolute left-1 top-1 px-1.5 py-0.5 ${
                                filled ? "bg-lime-400 text-black" : "bg-black/80 text-amber-400"
                              }`}
                              style={{ ...MONO, fontSize: 9, letterSpacing: "0.05em" }}
                            >
                              {filled ? "готово" : "заполнить"}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeFile(f.key)}
                              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center bg-black/80 text-red-400 opacity-0 transition hover:text-red-300 group-hover:opacity-100"
                              aria-label={`Удалить ${f.originalName}`}
                            >
                              <X className="h-4 w-4" />
                            </button>
                            <div className="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1 py-0.5 text-white/70" style={{ ...MONO, fontSize: 9 }}>
                              {f.artist.trim() || f.originalName}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </>
                )}
              </div>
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
            {mode === "video" && (
              <>
                <div className="flex flex-col gap-1">
                  <span className="flex items-center gap-1 tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
                    ХУДОЖНИКИ / ТЕГИ И КОМАНДЫ
                  </span>
                  <ArtistCrewFields
                    inputClassName="w-full border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
                    inputStyle={{ ...MONO, fontSize: 13 }}
                    artistListId="submit-artist-options"
                    crewListId="submit-crew-options"
                    artistOptions={artistNames}
                    crewOptions={crewNames}
                    renderLists
                  />
                </div>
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
                  <Input name="location" placeholder="ст. Реутово" list="submit-location-options" />
                  <datalist id="submit-location-options">
                    {LOCATIONS.map((loc) => (
                      <option key={loc} value={loc} />
                    ))}
                  </datalist>
                </Field>
                <Field label="Комментарий">
                  <textarea
                    name="note"
                    rows={2}
                    className="w-full border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
                    style={{ ...MONO, fontSize: 13 }}
                  />
                </Field>
              </>
            )}
            {mode === "photo" && (
              <p className="text-white/40" style={{ ...MONO, fontSize: 11 }}>
                Данные каждой работы (художник, команда, год, тип, локация) запол��яются по клику на её превью слева.
              </p>
            )}
            <Field label="Контакт (необязательно)">
              <Input name="contact" placeholder="telegram / email" />
            </Field>
            <button
              type="submit"
              disabled={busy || preparing}
              className="relative w-full overflow-hidden bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300 disabled:cursor-not-allowed"
              style={{ ...MONO, letterSpacing: "0.2em" }}
            >
              <span className="relative z-10 flex items-center justify-center gap-3">
                {(busy || preparing) && <ProgressRing value={busy && mode === "photo" ? progress : null} />}
                {busy
                  ? mode === "photo"
                    ? `ЗАГРУЗКА ${progress}%`
                    : "ОТПРАВКА..."
                  : preparing
                    ? "ОБРАБОТКА..."
                    : "ОТПРАВИТЬ НА МОДЕРАЦИЮ"}
              </span>
              {busy && mode === "photo" && (
                <span className="absolute inset-x-0 bottom-0 h-1 bg-black/20" aria-hidden>
                  <span
                    className="block h-full bg-black"
                    style={{ width: `${progress}%`, transition: "width 0.2s ease-out" }}
                  />
                </span>
              )}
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

      {editingKey &&
        (() => {
          const editing = files.find((f) => f.key === editingKey)
          const index = files.findIndex((f) => f.key === editingKey)
          if (!editing) return null
          return (
            <PhotoEditor
              key={editing.key}
              photo={editing}
              index={index}
              total={files.length}
              artistNames={artistNames}
              crewNames={crewNames}
              onPatch={(patch) => patchPhoto(editing.key, patch)}
              onClose={() => setEditingKey(null)}
            />
          )
        })()}
    </section>
  )
}

// Полноэкранный редактор данных ОДНОГО фото: превью + поля метаданных.
function PhotoEditor({
  photo,
  index,
  total,
  artistNames,
  crewNames,
  onPatch,
  onClose,
}: {
  photo: Prepared
  index: number
  total: number
  artistNames: string[]
  crewNames: string[]
  onPatch: (patch: Partial<PhotoMeta>) => void
  onClose: () => void
}) {
  const inputCls =
    "w-full border border-white/20 bg-black px-3 py-2 text-white placeholder:text-white/30 focus:border-lime-400 focus:outline-none"
  const pairs = artistCrewPairs(photo.artist, photo.crew)
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black"
      role="dialog"
      aria-modal="true"
      aria-label={`Данные фото ${index + 1}`}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
        <span className="truncate text-lime-400" style={{ ...MONO, fontSize: 12, letterSpacing: "0.15em" }}>
          ФОТО {index + 1} / {total} · {photo.originalName}
        </span>
        <button
          onClick={onClose}
          aria-label="Готово"
          className="ml-4 flex items-center gap-2 border border-lime-400 bg-lime-400 px-4 py-2 text-black transition hover:bg-lime-300"
          style={{ ...MONO, fontSize: 11, letterSpacing: "0.15em" }}
        >
          <CheckCircle2 className="h-4 w-4" /> ГОТОВО
        </button>
      </div>
      <div className="flex flex-1 flex-col overflow-y-auto lg:flex-row">
        <div className="flex min-h-[240px] flex-1 items-center justify-center bg-black p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.previewUrl || "/placeholder.svg"}
            alt={photo.originalName}
            className="max-h-[70vh] w-auto max-w-full object-contain"
          />
        </div>
        <div className="w-full space-y-4 border-t border-white/10 p-6 lg:w-96 lg:border-l lg:border-t-0" style={MONO}>
          <div className="flex flex-col gap-1">
            <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
              ХУДОЖНИКИ / ТЕГИ И КОМАНДЫ
            </span>
            <ArtistCrewFields
              artistDefaults={pairs.map((p) => p.artist)}
              crewDefaults={pairs.map((p) => p.crew)}
              inputClassName={inputCls}
              inputStyle={{ fontSize: 13 }}
              artistListId="submit-artist-options"
              crewListId="submit-crew-options"
              artistOptions={artistNames}
              crewOptions={crewNames}
              renderLists
              onChange={(artists, crews) => {
                const joined = joinPairs(artists, crews)
                onPatch({ artist: joined.artist, crew: joined.crew })
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                ГОД
              </span>
              <input
                value={photo.year}
                onChange={(e) => onPatch({ year: e.target.value })}
                type="number"
                placeholder="2025"
                className={inputCls}
                style={{ fontSize: 13 }}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                ТИП
              </span>
              <select
                value={photo.type}
                onChange={(e) => onPatch({ type: e.target.value })}
                className={inputCls}
                style={{ fontSize: 13 }}
              >
                <option value="train">train</option>
                <option value="wall">wall</option>
                <option value="wholecar">wholecar</option>
                <option value="throwup">throw-up</option>
                <option value="tag">tag</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
              ЛОКАЦИЯ
            </span>
            <input
              value={photo.location}
              onChange={(e) => onPatch({ location: e.target.value })}
              list="editor-location-options"
              placeholder="ст. Реутово"
              className={inputCls}
              style={{ fontSize: 13 }}
            />
            <datalist id="editor-location-options">
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1">
            <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
              КОММЕНТАРИЙ
            </span>
            <textarea
              value={photo.note}
              onChange={(e) => onPatch({ note: e.target.value })}
              rows={2}
              className={inputCls}
              style={{ fontSize: 13 }}
            />
          </label>
        </div>
      </div>
    </div>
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
