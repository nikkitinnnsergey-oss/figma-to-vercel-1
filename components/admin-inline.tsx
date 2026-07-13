"use client"

import type React from "react"
import { useState, useTransition, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { Plus, Pencil, Trash2, X, Upload } from "lucide-react"
import { MONO, IMPACT, LOCATIONS, MAX_ARTISTS, DEFAULT_TYPE, artistCrewPairs, joinPairs, isAtmosphere, type Piece } from "@/lib/pieces-data"
import { TypeMultiSelect } from "@/components/type-select"
import { ZoomableImage } from "@/components/zoomable-image"
import { isSupportedImageFile, prepareImageForUpload } from "@/lib/image-file"
import {
  updatePiece,
  deletePiece,
  addCrew,
  addArtist,
  renameArtist,
  deleteArtistByName,
  createDraft,
  listDrafts,
  updateDraft,
  deleteDraft,
  publishDraft,
} from "@/app/actions/admin"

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

// ---------- Reusable paired artist + crew input (up to MAX_ARTISTS) ----------
// Each row is a pair: an artist input (name="artist") next to its crew input
// (name="crew"). A native <form> collects them via formData.getAll("artist")
// and formData.getAll("crew"), which stay index-aligned so художник и его
// команда связаны по позиции (Kabel ↔ SAR). The first two rows are always
// visible; further rows are added on demand (spoiler) and can be collapsed.
// Collapsed extra rows stay mounted (just hidden) so they still submit.
export function ArtistCrewFields({
  artistDefaults = [],
  crewDefaults = [],
  artistOptions = [],
  crewOptions = [],
  inputClassName,
  inputStyle,
  artistListId = "admin-artist-options",
  crewListId = "admin-crew-options",
  renderLists = false,
  onChange,
  onBlur,
  disabled,
}: {
  artistDefaults?: string[]
  crewDefaults?: string[]
  artistOptions?: string[]
  crewOptions?: string[]
  inputClassName: string
  inputStyle?: React.CSSProperties
  artistListId?: string
  crewListId?: string
  renderLists?: boolean
  onChange?: (artists: string[], crews: string[]) => void
  onBlur?: () => void
  disabled?: boolean
}) {
  const [rows, setRows] = useState<{ artist: string; crew: string }[]>(() => {
    const n = Math.max(artistDefaults.length, crewDefaults.length)
    const init: { artist: string; crew: string }[] = []
    for (let i = 0; i < n; i++) init.push({ artist: artistDefaults[i] ?? "", crew: crewDefaults[i] ?? "" })
    while (init.length < 2) init.push({ artist: "", crew: "" })
    return init
  })
  const [expanded, setExpanded] = useState(rows.length > 2)

  function apply(next: { artist: string; crew: string }[]) {
    setRows(next)
    // Report aligned arrays: keep rows that have an artist OR a crew —
    // joinPairs хранит «только команду» через placeholder "—".
    const artists: string[] = []
    const crews: string[] = []
    next.forEach((r) => {
      const a = r.artist.trim()
      const c = r.crew.trim()
      if (!a && !c) return
      artists.push(a)
      crews.push(c)
    })
    onChange?.(artists, crews)
  }
  function setAt(i: number, patch: Partial<{ artist: string; crew: string }>) {
    const next = rows.slice()
    next[i] = { ...next[i], ...patch }
    apply(next)
  }
  function addRow() {
    if (rows.length >= MAX_ARTISTS) return
    apply([...rows, { artist: "", crew: "" }])
    setExpanded(true)
  }
  function removeRow(i: number) {
    const next = rows.filter((_, idx) => idx !== i)
    while (next.length < 2) next.push({ artist: "", crew: "" })
    apply(next)
    onBlur?.()
  }

  const extraFilled = rows.slice(2).filter((r) => r.artist.trim() || r.crew.trim()).length

  const renderRow = (i: number) => (
    <div key={i} className="flex items-center gap-2">
      <input
        name="artist"
        value={rows[i]?.artist ?? ""}
        onChange={(e) => setAt(i, { artist: e.target.value })}
        onBlur={onBlur}
        list={artistListId}
        placeholder={i === 0 ? "ХУДОЖНИК *" : `ХУДОЖНИК ${i + 1}`}
        disabled={disabled}
        className={`${inputClassName} flex-1`}
        style={inputStyle}
      />
      <input
        name="crew"
        value={rows[i]?.crew ?? ""}
        onChange={(e) => setAt(i, { crew: e.target.value })}
        onClick={(e) => {
          // Chromium supports showPicker() for inputs backed by a datalist.
          // Keep the native fallback for browsers where it is unavailable.
          try {
            e.currentTarget.showPicker?.()
          } catch {
            // The normal datalist interaction remains available.
          }
        }}
        onBlur={onBlur}
        list={crewListId}
        placeholder={i === 0 ? "КОМАНДА" : `КОМАНДА ${i + 1}`}
        disabled={disabled}
        className={`${inputClassName} flex-1`}
        style={inputStyle}
      />
      {i >= 2 && (
        <button
          type="button"
          aria-label={`Убрать строку ${i + 1}`}
          onClick={() => removeRow(i)}
          disabled={disabled}
          className="flex h-7 w-7 shrink-0 items-center justify-center border border-white/20 text-white/60 transition hover:border-red-500 hover:text-red-400 disabled:opacity-40"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )

  const linkCls = "text-lime-400/70 transition hover:text-lime-400 disabled:opacity-40"

  return (
    <div className="flex flex-col gap-2">
      {renderRow(0)}
      {renderRow(1)}
      <div className={expanded ? "flex flex-col gap-2" : "hidden"}>{rows.slice(2).map((_, idx) => renderRow(idx + 2))}</div>
      <div className="flex flex-wrap items-center gap-4" style={{ ...MONO, fontSize: 11 }}>
        <span className="text-white/35">
          УЧАСТНИКОВ: {rows.filter((row) => row.artist.trim()).length}/{MAX_ARTISTS}
        </span>
        {rows.length > 2 && (
          <button type="button" onClick={() => setExpanded((v) => !v)} className={linkCls}>
            {expanded ? "скрыть" : `показать ещё${extraFilled ? ` (${extraFilled})` : ""}`}
          </button>
        )}
        {rows.length < MAX_ARTISTS && (
          <button type="button" onClick={addRow} disabled={disabled} className={linkCls}>
            + добавить художника
          </button>
        )}
      </div>
      {renderLists && (
        <>
          <datalist id={artistListId}>
            {artistOptions.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
          <datalist id={crewListId}>
            {crewOptions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </>
      )}
    </div>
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
  // Восстанавливаем пары «художник → команда» из сохранённых значений.
  const pairs = artistCrewPairs(defaults?.artist, defaults?.crew)
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" style={MONO}>
      <div className="sm:col-span-2">
        <Field label="Художники и команды *">
          <ArtistCrewFields
            artistDefaults={pairs.map((p) => p.artist)}
            crewDefaults={pairs.map((p) => p.crew)}
            artistOptions={artistOptions}
            crewOptions={crewOptions}
            inputClassName={inputCls}
            inputStyle={{ fontSize: 13 }}
            artistListId="admin-artist-options"
            crewListId="admin-crew-options"
            renderLists
          />
        </Field>
      </div>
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
      <Field label="Тип (можно выбрать несколько)">
        <TypeMultiSelect name="type" defaultValue={defaults?.type ?? DEFAULT_TYPE} />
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
const MAX_UPLOADS = 20

type UploadItem = {
  key: string
  draftId: number | null
  previewUrl: string
  artist: string
  crew: string
  crew2: string
  year: string
  type: string
  location: string
  status: "uploading" | "saved" | "error"
  progress: number
  saveState: "saved" | "saving" | "error"
}

// A single photo row: preview thumbnail + its own metadata fields.
// Edits are persisted to the draft on blur so nothing is lost on close.
function UploadCard({
  item,
  index,
  onChange,
  onCommit,
  onRemove,
  disabled,
}: {
  item: UploadItem
  index: number
  onChange: (key: string, patch: Partial<UploadItem>) => void
  onCommit: (key: string) => void
  onRemove: (key: string) => void
  disabled: boolean
}) {
  const smallInput =
    "w-full border border-white/20 bg-black px-2 py-1.5 text-white placeholder:text-white/30 focus:border-lime-400 focus:outline-none disabled:opacity-60"
  const busy = disabled || item.status === "uploading"
  // Toggles the full-screen preview when the thumbnail is clicked.
  const [zoom, setZoom] = useState(false)

  return (
    <div className="flex gap-3 border border-white/10 bg-black/40 p-3">
      <button
        type="button"
        onClick={() => item.previewUrl && item.status !== "uploading" && setZoom(true)}
        disabled={!item.previewUrl || item.status === "uploading"}
        aria-label={`Открыть фото ${index + 1}`}
        title="Открыть фото"
        className="group relative h-24 w-24 shrink-0 cursor-zoom-in overflow-hidden border border-white/10 bg-black disabled:cursor-default"
      >
        {item.previewUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.previewUrl || "/placeholder.svg"}
            alt={`Превью ${index + 1}`}
            className="h-full w-full object-contain transition group-hover:opacity-80"
          />
        )}
        <span
          className="absolute left-1 top-1 bg-lime-400 px-1.5 text-black"
          style={{ ...MONO, fontSize: 10, letterSpacing: "0.1em" }}
        >
          {index + 1}
        </span>
        {item.status === "saved" && (
          <span
            className="absolute right-1 top-1 bg-black/70 px-1.5 text-lime-400"
            style={{ ...MONO, fontSize: 9, letterSpacing: "0.1em" }}
          >
            ЧЕРНОВИК
          </span>
        )}
        {item.status === "uploading" && (
          <>
            <span
              className="absolute inset-0 flex items-center justify-center bg-black/60 text-lime-400"
              style={{ ...MONO, fontSize: 15, letterSpacing: "0.05em" }}
            >
              {`${item.progress}%`}
            </span>
            <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/50" aria-hidden>
              <span
                className="block h-full bg-lime-400"
                style={{ width: `${item.progress}%`, transition: "width 0.2s ease-out" }}
              />
            </span>
          </>
        )}
      </button>

      {zoom && item.previewUrl && (
        <div
          className="fixed inset-0 z-[60] flex flex-col bg-black"
          role="dialog"
          aria-modal="true"
          aria-label={`Фото ${index + 1}`}
          onClick={() => setZoom(false)}
        >
          <div className="flex items-center justify-end border-b border-white/10 px-6 py-4">
            <button
              type="button"
              onClick={() => setZoom(false)}
              aria-label="Закрыть"
              className="flex h-10 w-10 shrink-0 items-center justify-center border border-white/20 text-white transition hover:border-lime-400 hover:text-lime-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <ZoomableImage src={item.previewUrl} alt={`Фото ${index + 1}`} />
        </div>
      )}

      <div className="flex flex-1 flex-col gap-2" style={MONO}>
        <div className="flex items-center justify-between gap-2" style={{ fontSize: 9, letterSpacing: "0.1em" }}>
          <span className="text-white/30">ДАННЫЕ ФОТО</span>
          {item.draftId != null && (
            <span
              className={
                item.saveState === "error"
                  ? "text-red-400"
                  : item.saveState === "saving"
                    ? "text-lime-400"
                    : "text-white/40"
              }
              role="status"
              aria-live="polite"
            >
              {item.saveState === "error" ? "ОШИБКА СОХРАНЕНИЯ" : item.saveState === "saving" ? "СОХРАНЕНИЕ..." : "СОХРАНЕНО В АРХИВ"}
            </span>
          )}
        </div>
        {(() => {
          const pairs = artistCrewPairs(item.artist, item.crew)
          return (
            <ArtistCrewFields
              key={`artists-${item.key}`}
              artistDefaults={pairs.map((p) => p.artist)}
              crewDefaults={pairs.map((p) => p.crew)}
              inputClassName={smallInput}
              inputStyle={{ fontSize: 12 }}
              artistListId="admin-artist-options"
              crewListId="admin-crew-options"
              disabled={busy}
              onChange={(artists, crews) => {
                const joined = joinPairs(artists, crews)
                onChange(item.key, { artist: joined.artist, crew: joined.crew })
              }}
              onBlur={() => onCommit(item.key)}
            />
          )
        })()}
        <div className="grid grid-cols-2 gap-2">
        <input
          value={item.year}
          onChange={(e) => onChange(item.key, { year: e.target.value })}
          onBlur={() => onCommit(item.key)}
          type="number"
          min={1990}
          max={2100}
          placeholder="ГОД"
          disabled={busy}
          className={smallInput}
          style={{ fontSize: 12 }}
        />
        <div className="sm:col-span-2">
          <span className="mb-1 block tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
            ТИП (можно выбрать несколько)
          </span>
          <TypeMultiSelect
            size="sm"
            value={item.type}
            onChange={(next) => {
              onChange(item.key, { type: next })
              onCommit(item.key)
            }}
            disabled={busy}
          />
        </div>
        <input
          value={item.location}
          onChange={(e) => onChange(item.key, { location: e.target.value })}
          onBlur={() => onCommit(item.key)}
          list="admin-location-options"
          placeholder="ЛОКАЦИЯ"
          disabled={busy}
          className={`${smallInput} col-span-2`}
          style={{ fontSize: 12 }}
        />
        </div>
      </div>

      <button
        type="button"
        aria-label={`Удалить фото ${index + 1}`}
        onClick={() => onRemove(item.key)}
        disabled={busy}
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
  open: controlledOpen,
  onOpenChange,
}: {
  defaultCrew?: string
  defaultArtist?: string
  crewOptions: string[]
  artistOptions: string[]
  variant?: "default" | "overlay" | "hidden"
  label?: string
  // Optional controlled mode: let a parent open/close the modal (e.g. clicking
  // a draft thumbnail in the admin dashboard). With variant="hidden" no trigger
  // button is rendered — only the modal.
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const router = useRouter()
  const [openState, setOpenState] = useState(false)
  const open = controlledOpen ?? openState
  const setOpen = (value: boolean) => {
    if (onOpenChange) onOpenChange(value)
    else setOpenState(value)
  }
  const [items, setItems] = useState<UploadItem[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  // Tracks the current upload batch so we can show "залито X из N" while files
  // are still going up. Cleared once every file in the batch finishes.
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null)
  const [dragActive, setDragActive] = useState(false)
  // Synchronous guard against double-submit publishing every draft twice.
  const publishingRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  // Keep the latest values outside React's render cycle so blur/close always
  // persists the final keystroke, even before the next render completes.
  const itemsRef = useRef<UploadItem[]>([])
  const saveTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const saveQueuesRef = useRef(new Map<string, Promise<void>>())
  const editVersionsRef = useRef(new Map<string, number>())

  useEffect(() => {
    itemsRef.current = items
  }, [items])

  // Build a FormData payload from an item's metadata.
  function itemFormData(it: UploadItem) {
    const fd = new FormData()
    fd.set("artist", it.artist.trim())
    fd.set("crew", it.crew.trim())
    fd.set("crew2", it.crew2.trim())
    fd.set("year", it.year)
    fd.set("type", it.type)
    fd.set("location", it.location.trim())
    return fd
  }

  // When the modal opens, load any drafts left over from a previous session.
  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    setError(null)
    listDrafts()
      .then((drafts) => {
        if (!active) return
        const restored: UploadItem[] = drafts.slice(0, MAX_UPLOADS).map((d) => ({
          key: `draft-${d.id}`,
          draftId: d.id,
          previewUrl: d.imageUrl,
          artist: d.artist,
          crew: d.crew,
          crew2: d.crew2,
          year: d.year,
          type: d.type,
          location: d.location,
          status: "saved",
          progress: 100,
          saveState: "saved",
        }))
        itemsRef.current = restored
        setItems(restored)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Не удалось загрузить черновики")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [open])

  // Browsers fire visibilitychange when a tab is closed, backgrounded or the
  // user navigates away. Start an immediate server flush while the page is
  // still alive; normal typing is already covered by the debounce above.
  useEffect(() => {
    if (!open) return
    const saveBeforeLeaving = () => {
      if (document.visibilityState === "hidden") void flushSaves().catch(() => {})
    }
    document.addEventListener("visibilitychange", saveBeforeLeaving)
    return () => document.removeEventListener("visibilitychange", saveBeforeLeaving)
  }, [open])

  function applyItemPatch(key: string, patch: Partial<UploadItem>) {
    const next = itemsRef.current.map((it) => (it.key === key ? { ...it, ...patch } : it))
    itemsRef.current = next
    setItems(next)
  }

  function patchItem(key: string, patch: Partial<UploadItem>) {
    applyItemPatch(key, patch)
    const metadataChanged = ["artist", "crew", "crew2", "year", "type", "location"].some((field) => field in patch)
    if (!metadataChanged) return

    editVersionsRef.current.set(key, (editVersionsRef.current.get(key) ?? 0) + 1)
    applyItemPatch(key, { saveState: "saving" })
    scheduleSave(key)
  }

  function scheduleSave(key: string) {
    const previous = saveTimersRef.current.get(key)
    if (previous) clearTimeout(previous)
    saveTimersRef.current.set(
      key,
      setTimeout(() => {
        saveTimersRef.current.delete(key)
        void persistItem(key)
      }, 450),
    )
  }

  // Serialize writes per card. A slow response can never overwrite a newer edit,
  // and the status only changes to "saved" for the latest known version.
  function persistItem(key: string): Promise<void> {
    const timer = saveTimersRef.current.get(key)
    if (timer) clearTimeout(timer)
    saveTimersRef.current.delete(key)

    const item = itemsRef.current.find((it) => it.key === key)
    if (!item || item.draftId == null || item.status === "uploading") return Promise.resolve()
    const version = editVersionsRef.current.get(key) ?? 0
    const payload = itemFormData(item)
    applyItemPatch(key, { saveState: "saving" })

    const previous = saveQueuesRef.current.get(key) ?? Promise.resolve()
    const current = previous
      .catch(() => {})
      .then(() => updateDraft(item.draftId as number, payload))
      .then(() => {
        if ((editVersionsRef.current.get(key) ?? 0) === version) {
          applyItemPatch(key, { saveState: "saved" })
        }
      })
      .catch((err) => {
        applyItemPatch(key, { saveState: "error" })
        setError(err instanceof Error ? err.message : "Не удалось сохранить данные черновика")
        throw err
      })
      .finally(() => {
        if (saveQueuesRef.current.get(key) === current) saveQueuesRef.current.delete(key)
      })
    saveQueuesRef.current.set(key, current)
    return current
  }

  async function flushSaves() {
    const keys = itemsRef.current.filter((it) => it.draftId != null).map((it) => it.key)
    await Promise.all(keys.map((key) => persistItem(key)))
  }

  // Upload each selected file to Blob and immediately persist it as a draft,
  // so it survives even if the admin never hits "publish".
  async function addFiles(fileList: FileList | null) {
    if (!fileList) return
    setError(null)
    const files = Array.from(fileList)
    const supported = files.filter(isSupportedImageFile)
    if (supported.length !== files.length) {
      setError("Поддерживаются JPEG, PNG, WEBP и HEIC")
    }
    // Only upload as many as fit in the remaining slots.
    const available = Math.max(0, MAX_UPLOADS - items.length)
    const toUpload = supported.slice(0, available)
    if (supported.length > available) {
      setError(`Можно загрузит�� не больше ${MAX_UPLOADS} фото за один раз`)
    }
    if (toUpload.length === 0) return
    // Grow the batch total (a second selection while uploading just adds to it).
    setBatch((prev) => ({ done: prev?.done ?? 0, total: (prev?.total ?? 0) + toUpload.length }))
    for (const file of toUpload) {
      const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`
      let uploadFile: File
      try {
        uploadFile = await prepareImageForUpload(file)
      } catch {
        setError(`Не удалось обработать файл «${file.name}»`)
        setBatch((prev) => {
          if (!prev) return null
          const done = prev.done + 1
          return done >= prev.total ? null : { ...prev, done }
        })
        continue
      }
      const previewUrl = URL.createObjectURL(uploadFile)
      const draftItem: UploadItem = {
        key,
        draftId: null,
        previewUrl,
        artist: defaultArtist ?? "",
  crew: defaultCrew ?? "",
  crew2: "",
  year: "",
  type: DEFAULT_TYPE,
  location: "",
  status: "uploading",
        progress: 0,
        saveState: "saving",
      }
      const nextItems = [...itemsRef.current, draftItem].slice(-MAX_UPLOADS)
      itemsRef.current = nextItems
      setItems(nextItems)
      try {
        const pathname = await uploadViaServer(uploadFile, (pct) => patchItem(key, { progress: pct }))
        const fd = itemFormData(draftItem)
        fd.set("blobPathname", pathname)
        const draft = await createDraft(fd)
        applyItemPatch(key, { draftId: draft.id, status: "saved", progress: 100, saveState: "saved" })
      } catch (err) {
        patchItem(key, { status: "error" })
        setError(err instanceof Error ? err.message : "Ошибка загрузки")
      } finally {
        // Advance the batch counter; clear it once the whole batch is done.
        setBatch((prev) => {
          if (!prev) return null
          const done = prev.done + 1
          return done >= prev.total ? null : { ...prev, done }
        })
      }
    }
  }

  // Blur bypasses the debounce and persists the latest value immediately.
  function commitItem(key: string) {
    void persistItem(key).catch(() => {
      // The card shows the error and keeps the local value for a retry.
    })
  }

  async function removeItem(key: string) {
    const it = itemsRef.current.find((x) => x.key === key)
    const timer = saveTimersRef.current.get(key)
    if (timer) clearTimeout(timer)
    saveTimersRef.current.delete(key)
    const next = itemsRef.current.filter((x) => x.key !== key)
    itemsRef.current = next
    setItems(next)
    if (it?.previewUrl.startsWith("blob:")) URL.revokeObjectURL(it.previewUrl)
    if (it?.draftId != null) {
      try {
        await deleteDraft(it.draftId)
      } catch {
        /* ignore — row may already be gone */
      }
    }
  }

  async function clearAll() {
    const currentItems = itemsRef.current
    const drafts = currentItems.filter((it) => it.draftId != null)
    saveTimersRef.current.forEach(clearTimeout)
    saveTimersRef.current.clear()
    currentItems.forEach((it) => it.previewUrl.startsWith("blob:") && URL.revokeObjectURL(it.previewUrl))
    itemsRef.current = []
    setItems([])
    setBatch(null)
    setError(null)
    await Promise.all(drafts.map((it) => deleteDraft(it.draftId as number).catch(() => {})))
  }

  // Closing first flushes the final keystroke, then keeps every draft in the
  // server archive so reopening the modal restores the whole session.
  async function closeModal() {
    if (busy) return
    try {
      await flushSaves()
    } catch {
      setError("Не удалось сохранить данные. Окно оставлено открытым — попробуйте ещё раз.")
      return
    }
    const currentItems = itemsRef.current
    currentItems.forEach((it) => it.previewUrl.startsWith("blob:") && URL.revokeObjectURL(it.previewUrl))
    itemsRef.current = []
    setItems([])
    setBatch(null)
    setError(null)
    setOpen(false)
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const currentItems = itemsRef.current
    if (currentItems.length === 0) {
      setError("Выберите хотя бы одно фото")
      return
    }
    if (currentItems.some((it) => it.status === "uploading")) {
      setError("Дождитесь окончания загрузки файлов")
      return
    }
    if (currentItems.some((it) => !it.artist.trim() && !isAtmosphere(it.type))) {
      setError("Укажите художника или выберите тег ATMOSPHERE")
      return
    }
    if (currentItems.some((it) => it.draftId == null)) {
      setError("Некоторые фото не сохранились — уберите их и попробуйте снова")
      return
    }
    if (publishingRef.current) return
    publishingRef.current = true
    setBusy(true)
    setError(null)
    try {
      // Persist the latest keystroke and wait for all queued writes before each
      // draft is atomically moved into the public gallery.
      await flushSaves()
      for (const it of currentItems) {
        await updateDraft(it.draftId as number, itemFormData(it))
        await publishDraft(it.draftId as number)
      }
      currentItems.forEach((it) => it.previewUrl.startsWith("blob:") && URL.revokeObjectURL(it.previewUrl))
      itemsRef.current = []
      setItems([])
      setOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка публикации")
    } finally {
      setBusy(false)
      publishingRef.current = false
    }
  }

  return (
    <>
      {variant === "hidden" ? null : variant === "overlay" ? (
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
          onClose={closeModal}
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
            {(() => {
              const dropDisabled = busy || loading || batch !== null || items.length >= MAX_UPLOADS
              return (
            <label
              onDragOver={(e) => {
                if (dropDisabled) return
                e.preventDefault()
                setDragActive(true)
              }}
              onDragLeave={(e) => {
                e.preventDefault()
                setDragActive(false)
              }}
              onDrop={(e) => {
                e.preventDefault()
                setDragActive(false)
                if (dropDisabled) return
                addFiles(e.dataTransfer.files)
              }}
              className={`flex cursor-pointer flex-col items-center gap-2 border border-dashed p-5 transition ${
                dragActive
                  ? "border-lime-400 bg-lime-400/10 text-lime-400"
                  : "border-white/30 text-white/60 hover:border-lime-400 hover:text-lime-400"
              }`}
              style={MONO}
            >
              <Upload className="h-6 w-6" />
              <span style={{ fontSize: 12 }}>
                {dragActive ? "отпустите файлы здесь" : "выбрать файлы или перетащить сюда (jpeg / png / webp / heic)"}
              </span>
              <span style={{ fontSize: 10 }} className="text-white/30">
                {`до ${MAX_UPLOADS} фото — сохраняются как черновики, пока не опубликованы`}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
                multiple
                className="sr-only"
                disabled={dropDisabled}
                onChange={(e) => {
                  addFiles(e.target.files)
                  e.target.value = ""
                }}
              />
            </label>
              )
            })()}

            {loading && (
              <p className="text-white/40" style={{ ...MONO, fontSize: 11 }}>
                загрузка черновиков...
              </p>
            )}

            {items.length > 0 && (
              <div className="flex items-center justify-between" style={{ ...MONO, fontSize: 11 }}>
                <span className={batch ? "text-lime-400" : "text-white/50"}>
                  {batch ? `залито ${batch.done} из ${batch.total}` : `фото: ${items.length} / ${MAX_UPLOADS}`}
                </span>
                <button
                  type="button"
                  onClick={clearAll}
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
                  key={it.key}
                  item={it}
                  index={i}
                  onChange={patchItem}
                  onCommit={commitItem}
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
              disabled={busy || loading || items.length === 0}
              className="w-full bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ ...MONO, letterSpacing: "0.2em", fontSize: 13 }}
            >
              {busy ? "ПУБЛИКАЦИЯ..." : items.length > 1 ? `ОПУБЛИКОВАТЬ (${items.length})` : "ОПУБЛИКОВАТЬ"}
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
          aria-label={`Ред��ктировать ${piece.title}`}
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

// Rename / delete controls shown on an artist card (admin only). Operates by
// name and, on the server, updates both the directory and every piece.
export function AdminArtistControls({ name, count }: { name: string; count: number }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function onRename() {
    const next = value.trim()
    if (!next || next === name) {
      setEditing(false)
      return
    }
    setError(null)
    startTransition(async () => {
      try {
        await renameArtist(name, next)
        setEditing(false)
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : "Ошибка переименования")
      }
    })
  }

  function onDelete(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    const warn =
      count > 0
        ? `Удалить художника «${name}»? У него ${count} работ(ы) — они останутся, но без этого автора (одиночные станут «?»).`
        : `Удалить художника «${name}»?`
    if (!confirm(warn)) return
    startTransition(async () => {
      await deleteArtistByName(name)
      router.refresh()
    })
  }

  return (
    <>
      <div className="absolute bottom-3 right-3 z-10 flex gap-1 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          aria-label={`Переименовать ${name}`}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setValue(name)
            setEditing(true)
          }}
          className="flex h-8 w-8 items-center justify-center border border-lime-400/60 bg-black/80 text-lime-400 transition hover:bg-lime-400 hover:text-black"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label={`Удалить ${name}`}
          disabled={isPending}
          onClick={onDelete}
          className="flex h-8 w-8 items-center justify-center border border-red-500/60 bg-black/80 text-red-400 transition hover:bg-red-500 hover:text-white disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {editing && (
        <Modal title="Переименовать художника" onClose={() => setEditing(false)}>
          <div className="space-y-4">
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !(e.nativeEvent as KeyboardEvent).isComposing && e.keyCode !== 229) {
                  e.preventDefault()
                  onRename()
                }
                if (e.key === "Escape") setEditing(false)
              }}
              placeholder="Имя художника"
              className={inputCls}
              style={{ ...MONO, fontSize: 14 }}
            />
            {error && (
              <p className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-400" style={{ ...MONO, fontSize: 12 }}>
                {error}
              </p>
            )}
            <button
              type="button"
              disabled={isPending || !value.trim() || value.trim() === name}
              onClick={onRename}
              className="w-full bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300 disabled:opacity-50"
              style={{ ...MONO, letterSpacing: "0.2em", fontSize: 13 }}
            >
              {isPending ? "..." : "СОХРАНИТЬ"}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
