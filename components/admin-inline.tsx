"use client"

import type React from "react"
import { useState, useTransition, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Plus, Pencil, Trash2, X, Upload } from "lucide-react"
import { MONO, IMPACT, TYPES, LOCATIONS, type Piece } from "@/lib/pieces-data"
import { addPiece, updatePiece, deletePiece, addCrew, addArtist } from "@/app/actions/admin"

// Uploads a file through the server (/api/admin-upload) with XHR so we can
// report real upload progress. Returns the stored blob pathname.
function uploadViaServer(file: File, onProgress: (pct: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", "/api/admin-upload")
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      try {
        const res = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300 && res.pathname) resolve(res.pathname)
        else reject(new Error(res.error || "Ошибка загрузки"))
      } catch {
        reject(new Error("Ошибка загрузки"))
      }
    }
    xhr.onerror = () => reject(new Error("Сетевая ошибка при загрузке"))
    const fd = new FormData()
    fd.set("file", file)
    xhr.send(fd)
  })
}

// ---------- Shared modal shell ----------
function Modal({
  title,
  onClose,
  children,
  size = "default",
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  size?: "default" | "wide"
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/90 p-4 py-10"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`w-full border border-lime-400/40 bg-zinc-950 p-6 ${size === "wide" ? "max-w-3xl" : "max-w-lg"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-white" style={{ ...IMPACT, fontSize: 24, letterSpacing: "0.02em" }}>
            {title.toUpperCase()}
          </h3>
          <button
            onClick={onClose}
            aria-label="Закрыть"
            className="flex h-9 w-9 items-center justify-center border border-white/20 text-white transition hover:border-lime-400 hover:text-lime-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

const inputCls =
  "w-full border border-white/20 bg-black px-3 py-2 text-white placeholder:text-white/30 focus:border-lime-400 focus:outline-none"

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
        {label.toUpperCase()}
      </span>
      {children}
    </label>
  )
}

// ---------- Piece form fields (shared by add & edit) ----------
function PieceFields({
  defaults,
  crewOptions,
  artistOptions,
}: {
  defaults?: Partial<Piece> & { crew?: string; artist?: string }
  crewOptions: string[]
  artistOptions: string[]
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" style={MONO}>
      <Field label="Художник *">
        <input
          name="artist"
          required
          list="admin-artist-options"
          defaultValue={defaults?.artist ?? ""}
          className={inputCls}
          style={{ fontSize: 13 }}
        />
        <datalist id="admin-artist-options">
          {artistOptions.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
      </Field>
      <Field label="Команда">
        <input
          name="crew"
          list="admin-crew-options"
          defaultValue={defaults?.crew === "—" ? "" : (defaults?.crew ?? "")}
          className={inputCls}
          style={{ fontSize: 13 }}
        />
        <datalist id="admin-crew-options">
          {crewOptions.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <Field label="Год">
        <input
          name="year"
          type="number"
          min={1990}
          max={2100}
          defaultValue={defaults?.year || ""}
          className={inputCls}
          style={{ fontSize: 13 }}
        />
      </Field>
      <Field label="Тип">
        <select name="type" defaultValue={defaults?.type ?? "train"} className={inputCls} style={{ fontSize: 13 }}>
          {TYPES.filter((t) => t.id !== "all").map((t) => (
            <option key={t.id} value={t.id} className="bg-black">
              {t.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Локация">
          <input
            name="location"
            list="admin-location-options"
            defaultValue={defaults?.location ?? ""}
            className={inputCls}
            style={{ fontSize: 13 }}
          />
          <datalist id="admin-location-options">
            {LOCATIONS.map((loc) => (
              <option key={loc} value={loc} />
            ))}
          </datalist>
        </Field>
      </div>
    </div>
  )
}

// ---------- Add pieces (multi-file upload, per-photo metadata) ----------
const MAX_UPLOADS = 10

type UploadItem = {
  id: string
  file: File
  artist: string
  crew: string
  year: string
  type: string
  location: string
  status: "idle" | "uploading" | "done" | "error"
  progress: number
}

// A single photo row: preview thumbnail + its own metadata fields.
function UploadCard({
  item,
  index,
  crewOptions,
  artistOptions,
  onChange,
  onRemove,
  disabled,
}: {
  item: UploadItem
  index: number
  crewOptions: string[]
  artistOptions: string[]
  onChange: (id: string, patch: Partial<UploadItem>) => void
  onRemove: (id: string) => void
  disabled: boolean
}) {
  const [preview, setPreview] = useState("")
  useEffect(() => {
    const url = URL.createObjectURL(item.file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [item.file])

  const smallInput =
    "w-full border border-white/20 bg-black px-2 py-1.5 text-white placeholder:text-white/30 focus:border-lime-400 focus:outline-none"

  return (
    <div className="flex gap-3 border border-white/10 bg-black/40 p-3">
      <div className="relative h-24 w-24 shrink-0 overflow-hidden border border-white/10 bg-black">
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview || "/placeholder.svg"} alt={`Превью ${index + 1}`} className="h-full w-full object-cover" />
        )}
        <span
          className="absolute left-1 top-1 bg-lime-400 px-1.5 text-black"
          style={{ ...MONO, fontSize: 10, letterSpacing: "0.1em" }}
        >
          {index + 1}
        </span>
        {item.status === "done" && (
          <span className="absolute inset-0 flex items-center justify-center bg-lime-400/20 text-lime-400" style={{ ...MONO, fontSize: 11 }}>
            ГОТОВО
          </span>
        )}
        {item.status === "uploading" && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-black/40" aria-hidden>
            <span className="block h-full bg-lime-400" style={{ width: `${item.progress}%`, transition: "width 0.2s ease-out" }} />
          </span>
        )}
      </div>

      <div className="grid flex-1 grid-cols-2 gap-2" style={MONO}>
        <input
          value={item.artist}
          onChange={(e) => onChange(item.id, { artist: e.target.value })}
          list="admin-artist-options"
          placeholder="ХУДОЖНИК *"
          disabled={disabled}
          className={smallInput}
          style={{ fontSize: 12 }}
        />
        <input
          value={item.crew}
          onChange={(e) => onChange(item.id, { crew: e.target.value })}
          list="admin-crew-options"
          placeholder="КОМАНДА"
          disabled={disabled}
          className={smallInput}
          style={{ fontSize: 12 }}
        />
        <input
          value={item.year}
          onChange={(e) => onChange(item.id, { year: e.target.value })}
          type="number"
          min={1990}
          max={2100}
          placeholder="ГОД"
          disabled={disabled}
          className={smallInput}
          style={{ fontSize: 12 }}
        />
        <select
          value={item.type}
          onChange={(e) => onChange(item.id, { type: e.target.value })}
          disabled={disabled}
          className={smallInput}
          style={{ fontSize: 12 }}
        >
          {TYPES.filter((t) => t.id !== "all").map((t) => (
            <option key={t.id} value={t.id} className="bg-black">
              {t.label}
            </option>
          ))}
        </select>
        <input
          value={item.location}
          onChange={(e) => onChange(item.id, { location: e.target.value })}
          list="admin-location-options"
          placeholder="ЛОКАЦИЯ"
          disabled={disabled}
          className={`${smallInput} col-span-2`}
          style={{ fontSize: 12 }}
        />
      </div>

      <button
        type="button"
        aria-label={`Убрать фото ${index + 1}`}
        onClick={() => onRemove(item.id)}
        disabled={disabled}
        className="flex h-7 w-7 shrink-0 items-center justify-center self-start border border-white/20 text-white/60 transition hover:border-red-500 hover:text-red-400 disabled:opacity-40"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function AdminAddPieceButton({
  defaultCrew,
  defaultArtist,
  crewOptions,
  artistOptions,
  variant = "default",
  label = "ДОБАВИТЬ ФОТО",
}: {
  defaultCrew?: string
  defaultArtist?: string
  crewOptions: string[]
  artistOptions: string[]
  variant?: "default" | "overlay"
  label?: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<UploadItem[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function addFiles(fileList: FileList | null) {
    if (!fileList) return
    const incoming = Array.from(fileList).map((file) => ({
      id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      artist: defaultArtist ?? "",
      crew: defaultCrew ?? "",
      year: "",
      type: "train",
      location: "",
      status: "idle" as const,
      progress: 0,
    }))
    // Show the most recent MAX_UPLOADS photos.
    setItems((prev) => [...prev, ...incoming].slice(-MAX_UPLOADS))
    setError(null)
  }

  function patchItem(id: string, patch: Partial<UploadItem>) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)))
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((it) => it.id !== id))
  }

  function reset() {
    setItems([])
    setError(null)
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (items.length === 0) {
      setError("Выберите хотя бы одно фото")
      return
    }
    if (items.some((it) => !it.artist.trim())) {
      setError("У каждого фото укажите художника")
      return
    }
    setBusy(true)
    setError(null)
    try {
      for (const it of items) {
        if (it.status === "done") continue
        patchItem(it.id, { status: "uploading", progress: 0 })
        const pathname = await uploadViaServer(it.file, (pct) => patchItem(it.id, { progress: pct }))
        const fd = new FormData()
        fd.set("artist", it.artist.trim())
        fd.set("crew", it.crew.trim())
        fd.set("year", it.year)
        fd.set("type", it.type)
        fd.set("location", it.location.trim())
        fd.set("blobPathname", pathname)
        await addPiece(fd)
        patchItem(it.id, { status: "done", progress: 100 })
      }
      setOpen(false)
      reset()
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {variant === "overlay" ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setOpen(true)
          }}
          className="inline-flex items-center gap-1.5 border border-lime-400/60 bg-black/80 px-3 py-1.5 text-lime-400 backdrop-blur transition hover:bg-lime-400 hover:text-black"
          style={{ ...MONO, fontSize: 11, letterSpacing: "0.12em" }}
        >
          <Plus className="h-3.5 w-3.5" /> {label}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 border border-lime-400 bg-lime-400/10 px-4 py-2 text-lime-400 transition hover:bg-lime-400 hover:text-black"
          style={{ ...MONO, fontSize: 12, letterSpacing: "0.15em" }}
        >
          <Plus className="h-4 w-4" /> {label}
        </button>
      )}

      {open && (
        <Modal
          title="Добавить фото"
          size="wide"
          onClose={() => {
            if (busy) return
            setOpen(false)
            reset()
          }}
        >
          {/* Shared option lists for all photo rows. */}
          <datalist id="admin-artist-options">
            {artistOptions.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
          <datalist id="admin-crew-options">
            {crewOptions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <datalist id="admin-location-options">
            {LOCATIONS.map((loc) => (
              <option key={loc} value={loc} />
            ))}
          </datalist>

          <form onSubmit={onSubmit} className="space-y-4">
            <label
              className="flex cursor-pointer flex-col items-center gap-2 border border-dashed border-white/30 p-5 text-white/60 transition hover:border-lime-400 hover:text-lime-400"
              style={MONO}
            >
              <Upload className="h-6 w-6" />
              <span style={{ fontSize: 12 }}>выбрать файлы (jpg / png / webp)</span>
              <span style={{ fontSize: 10 }} className="text-white/30">
                {`до ${MAX_UPLOADS} фото — данные заполняются для каждого отдельно`}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  addFiles(e.target.files)
                  e.target.value = ""
                }}
              />
            </label>

            {items.length > 0 && (
              <div className="flex items-center justify-between" style={{ ...MONO, fontSize: 11 }}>
                <span className="text-white/50">{`фото: ${items.length} / ${MAX_UPLOADS}`}</span>
                <button
                  type="button"
                  onClick={reset}
                  disabled={busy}
                  className="text-white/40 underline transition hover:text-white disabled:opacity-40"
                >
                  очистить всё
                </button>
              </div>
            )}

            <div className="max-h-[45vh] space-y-2 overflow-y-auto">
              {items.map((it, i) => (
                <UploadCard
                  key={it.id}
                  item={it}
                  index={i}
                  crewOptions={crewOptions}
                  artistOptions={artistOptions}
                  onChange={patchItem}
                  onRemove={removeItem}
                  disabled={busy}
                />
              ))}
            </div>

            {error && (
              <p className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-400" style={{ ...MONO, fontSize: 12 }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || items.length === 0}
              className="w-full bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ ...MONO, letterSpacing: "0.2em", fontSize: 13 }}
            >
              {busy ? "ЗАГРУЗКА..." : items.length > 1 ? `ОПУБЛИКОВАТЬ (${items.length})` : "ОПУБЛИКОВАТЬ"}
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}

// ---------- Edit / delete controls on a piece card ----------
export function AdminPieceControls({
  piece,
  crewOptions,
  artistOptions,
}: {
  piece: Piece
  crewOptions: string[]
  artistOptions: string[]
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const numericId = Number.parseInt(piece.id, 10)
  // Seed demo data has non-numeric ids and does not exist in the DB.
  if (Number.isNaN(numericId)) return null

  function onDelete(e: React.MouseEvent) {
    e.stopPropagation()
    if (!confirm(`Удалить работу «${piece.title}»?`)) return
    startTransition(async () => {
      await deletePiece(numericId)
      router.refresh()
    })
  }

  async function onEditSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const fd = new FormData(e.currentTarget)
    try {
      await updatePiece(numericId, fd)
      setEditing(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка сохранения")
    }
  }

  return (
    <>
      <div className="absolute bottom-2 right-2 z-10 flex gap-1">
        <button
          type="button"
          aria-label={`Редактировать ${piece.title}`}
          onClick={(e) => {
            e.stopPropagation()
            setEditing(true)
          }}
          className="flex h-8 w-8 items-center justify-center border border-lime-400/60 bg-black/80 text-lime-400 transition hover:bg-lime-400 hover:text-black"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label={`Удалить ${piece.title}`}
          disabled={isPending}
          onClick={onDelete}
          className="flex h-8 w-8 items-center justify-center border border-red-500/60 bg-black/80 text-red-400 transition hover:bg-red-500 hover:text-white disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {editing && (
        <Modal title="Редактировать" onClose={() => setEditing(false)}>
          <form onSubmit={onEditSubmit} className="space-y-4">
            <PieceFields defaults={piece} crewOptions={crewOptions} artistOptions={artistOptions} />
            {error && (
              <p className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-400" style={{ ...MONO, fontSize: 12 }}>
                {error}
              </p>
            )}
            <button
              type="submit"
              className="w-full bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300"
              style={{ ...MONO, letterSpacing: "0.2em", fontSize: 13 }}
            >
              СОХРАНИТЬ
            </button>
          </form>
        </Modal>
      )}
    </>
  )
}

// ---------- Add crew / artist tiles ----------
function AddNameTile({
  label,
  placeholder,
  action,
}: {
  label: string
  placeholder: string
  action: (name: string) => Promise<void>
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [isPending, startTransition] = useTransition()

  function submit() {
    const trimmed = name.trim()
    if (!trimmed) return
    startTransition(async () => {
      await action(trimmed)
      setName("")
      setOpen(false)
      router.refresh()
    })
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-40 flex-col items-center justify-center gap-2 border border-dashed border-lime-400/40 bg-black p-8 text-lime-400/70 transition hover:border-lime-400 hover:text-lime-400"
        style={{ ...MONO, fontSize: 12, letterSpacing: "0.15em" }}
      >
        <Plus className="h-6 w-6" />
        {label}
      </button>
    )
  }

  return (
    <div className="flex min-h-40 flex-col justify-center gap-3 border border-lime-400 bg-black p-8">
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !(e.nativeEvent as KeyboardEvent).isComposing && e.keyCode !== 229) {
            e.preventDefault()
            submit()
          }
          if (e.key === "Escape") setOpen(false)
        }}
        placeholder={placeholder}
        className={inputCls}
        style={{ ...MONO, fontSize: 14 }}
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={isPending || !name.trim()}
          onClick={submit}
          className="flex-1 bg-lime-400 px-4 py-2 text-black transition hover:bg-lime-300 disabled:opacity-50"
          style={{ ...MONO, fontSize: 12, letterSpacing: "0.15em" }}
        >
          {isPending ? "..." : "ДОБАВИТЬ"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="border border-white/20 px-4 py-2 text-white/60 transition hover:border-white/50 hover:text-white"
          style={{ ...MONO, fontSize: 12 }}
        >
          ОТМЕНА
        </button>
      </div>
    </div>
  )
}

export function AdminAddCrewTile() {
  return <AddNameTile label="НОВАЯ КОМАНДА" placeholder="Название команды" action={addCrew} />
}

export function AdminAddArtistTile() {
  return <AddNameTile label="НОВЫЙ ХУДОЖНИК" placeholder="Имя художника" action={addArtist} />
}
