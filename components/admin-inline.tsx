"use client"

import type React from "react"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Plus, Pencil, Trash2, X, Upload } from "lucide-react"
import { MONO, IMPACT, TYPES, type Piece } from "@/lib/pieces-data"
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
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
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
        className="w-full max-w-lg border border-lime-400/40 bg-zinc-950 p-6"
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
          <input name="location" defaultValue={defaults?.location ?? ""} className={inputCls} style={{ fontSize: 13 }} />
        </Field>
      </div>
    </div>
  )
}

// ---------- Add pieces (multi-file upload) ----------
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
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (files.length === 0) {
      setError("Выберите хотя бы один файл")
      return
    }
    setBusy(true)
    setError(null)
    setProgress(0)
    try {
      const formData = new FormData(e.currentTarget)
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        const pathname = await uploadViaServer(f, (pct) => {
          setProgress(Math.round(((i + pct / 100) / files.length) * 100))
        })
        const fd = new FormData()
        // Общие метаданные применяются ко всем загруженным фото сразу.
        for (const key of ["artist", "crew", "year", "type", "location"]) {
          fd.set(key, (formData.get(key) as string) ?? "")
        }
        fd.set("blobPathname", pathname)
        await addPiece(fd)
      }
      setOpen(false)
      setFiles([])
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка загрузки")
    } finally {
      setBusy(false)
      setProgress(0)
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
        <Modal title="Добавить фото" onClose={() => !busy && setOpen(false)}>
          <form onSubmit={onSubmit} className="space-y-4">
            <label
              className="flex cursor-pointer flex-col items-center gap-2 border border-dashed border-white/30 p-6 text-white/60 transition hover:border-lime-400 hover:text-lime-400"
              style={MONO}
            >
              <Upload className="h-6 w-6" />
              <span style={{ fontSize: 12 }}>
                {files.length > 0 ? `выбрано: ${files.length}` : "выбрать файлы (jpg / png / webp)"}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              />
            </label>

            {files.length > 1 && (
              <p className="text-lime-400/80" style={{ ...MONO, fontSize: 11 }}>
                {`эти данные применятся ко всем ${files.length} фото`}
              </p>
            )}

            <PieceFields
              defaults={{ crew: defaultCrew, artist: defaultArtist }}
              crewOptions={crewOptions}
              artistOptions={artistOptions}
            />

            {error && (
              <p className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-400" style={{ ...MONO, fontSize: 12 }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="relative w-full overflow-hidden bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300 disabled:cursor-not-allowed"
              style={{ ...MONO, letterSpacing: "0.2em", fontSize: 13 }}
            >
              <span className="relative z-10">{busy ? `ЗАГРУЗКА ${progress}%` : "ОПУБЛИКОВАТЬ"}</span>
              {busy && (
                <span className="absolute inset-x-0 bottom-0 h-1 bg-black/20" aria-hidden>
                  <span
                    className="block h-full bg-black"
                    style={{ width: `${progress}%`, transition: "width 0.2s ease-out" }}
                  />
                </span>
              )}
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
