"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import {
  approveSubmission,
  approveAllSubmissions,
  rejectSubmission,
  deleteSubmission,
  deleteAllSubmissions,
  updateSubmission,
  addVideo,
  deletePiece,
  deleteVideo,
  updatePiece,
  updateEra,
  publishDraft,
  deleteDraft,
  restoreArchived,
  deleteArchivedPermanently,
} from "@/app/actions/admin"
import { LOCATIONS, DEFAULT_TYPE, splitArtists, artistCrewPairs, joinPairs, pieceCrews, typeLabels, isAtmosphere } from "@/lib/pieces-data"
import { TypeMultiSelect } from "@/components/type-select"
import { markFeedbackRead, deleteFeedback } from "@/app/actions/feedback"
import { AdminAddPieceButton, ArtistCrewFields } from "@/components/admin-inline"
import { AdminDuplicates } from "@/components/admin-duplicates"
import type { RegistryEntry } from "@/app/actions/admin"
import { thumb } from "@/lib/img"

const MONO = { fontFamily: "'Courier New', monospace" }
const IMPACT = { fontFamily: "'Impact', 'Arial Black', sans-serif" }

type Sub = {
  id: number
  kind: string
  title: string
  artist: string | null
  crew: string | null
  crew2: string | null
  year: number | null
  type: string | null
  location: string | null
  note: string | null
  imageUrl: string | null
  videoUrl: string | null
  contact: string | null
  meta: string | null
  status: string
}

type Meta = {
  fileName?: string
  fileSize?: number
  mimeType?: string | null
  width?: number | null
  height?: number | null
  cameraMake?: string | null
  cameraModel?: string | null
  lens?: string | null
  dateTaken?: string | null
  iso?: number | null
  fNumber?: number | null
  exposureTime?: number | null
  focalLength?: number | null
  gpsLat?: number | null
  gpsLng?: number | null
}

function formatBytes(n?: number) {
  if (!n) return "—"
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function formatExposure(t?: number | null) {
  if (!t) return null
  return t >= 1 ? `${t}s` : `1/${Math.round(1 / t)}s`
}

type Piece = {
  id: number
  title: string
  artist: string
  crew?: string | null
  crew2?: string | null
  year: number | null
  location?: string | null
  note?: string | null
  imageUrl: string
  type: string
  meta?: string | null
  inSlideshow: boolean
  createdAt: Date | string
}
type Video = { id: number; title: string; author: string; platform: string; url: string }
type Feedback = {
  id: number
  message: string
  contact: string | null
  attachmentUrl: string | null
  attachmentName: string | null
  status: string
  createdAt: Date | string
}

type Draft = {
  id: number
  artist: string
  crew: string
  crew2: string
  year: string
  type: string
  location: string
  imageUrl: string
}

type ArchiveItem = {
  id: number
  kind: string
  kindLabel: string
  label: string
  imageUrl: string | null
  deletedAt: string
  daysLeft: number
}

type Era = {
  id: number
  slug: string
  label: string
  startYear: number
  endYear: number | null
  editorialText: string
  sortOrder: number
}

type Tab = "pending" | "drafts" | "add" | "content" | "eras" | "duplicates" | "feedback" | "archive"

// The editing window can target either a pending submission or a published piece.
type EditTarget = { mode: "submission"; data: Sub } | { mode: "piece"; data: Piece }

// Group pieces by a key (crew or artist), preserving order and bucketing empties.
function groupPieces(pieces: Piece[], by: "crew" | "artist", emptyLabel: string) {
  const groups = new Map<string, Piece[]>()
  const push = (key: string, p: Piece) => {
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(p)
  }
  for (const p of pieces) {
    if (by === "crew") {
      // A piece can belong to several crews (one per artist) — show it under each.
      const keys = pieceCrews(p)
      if (keys.length === 0) push(emptyLabel, p)
      else keys.forEach((key) => push(key, p))
    } else {
      // A piece can list several artists — show it under each of them.
      const keys = splitArtists(p.artist)
      if (keys.length === 0) push(emptyLabel, p)
      else keys.forEach((key) => push(key, p))
    }
  }
  // Alphabetical, but keep the "no crew/artist" bucket last.
  return [...groups.entries()].sort(([a], [b]) => {
    if (a === emptyLabel) return 1
    if (b === emptyLabel) return -1
    return a.localeCompare(b, "ru")
  })
}

export function AdminDashboard({
  admin,
  subs,
  pieces,
  videos,
  feedback = [],
  drafts = [],
  crewNames = [],
  artistNames = [],
  eras = [],
  artistRegistry = [],
  crewRegistry = [],
  archive = [],
}: {
  admin: { name: string; email: string }
  subs: Sub[]
  pieces: Piece[]
  videos: Video[]
  feedback?: Feedback[]
  drafts?: Draft[]
  crewNames?: string[]
  artistNames?: string[]
  eras?: Era[]
  artistRegistry?: RegistryEntry[]
  crewRegistry?: RegistryEntry[]
  archive?: ArchiveItem[]
}) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>("pending")
  const [isPending, startTransition] = useTransition()
  const [draftModalOpen, setDraftModalOpen] = useState(false)
  // Editing window (same "all parameters" modal) for a submission or a piece.
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null)
  const pending = subs.filter((s) => s.status === "pending")
  const unreadFeedback = feedback.filter((f) => f.status === "new").length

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
        <TabBtn active={tab === "drafts"} onClick={() => setTab("drafts")}>
          ЧЕРНОВИКИ ({drafts.length})
        </TabBtn>
        <TabBtn active={tab === "add"} onClick={() => setTab("add")}>
          ДОБАВИТЬ
        </TabBtn>
        <TabBtn active={tab === "content"} onClick={() => setTab("content")}>
          КОНТЕНТ ({pieces.length + videos.length})
        </TabBtn>
        <TabBtn active={tab === "eras"} onClick={() => setTab("eras")}>
          ЭПОХИ ({eras.length})
        </TabBtn>
        <TabBtn active={tab === "duplicates"} onClick={() => setTab("duplicates")}>
          ДУБЛИКАТЫ
        </TabBtn>
        <TabBtn active={tab === "feedback"} onClick={() => setTab("feedback")}>
          ОБРАЩЕНИЯ ({unreadFeedback})
        </TabBtn>
        <TabBtn active={tab === "archive"} onClick={() => setTab("archive")}>
          АРХИВ ({archive.length})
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
            {pending.length > 0 && (
              <div className="flex items-center justify-between gap-4 border border-lime-400/30 bg-lime-400/5 px-4 py-3">
                <span className="text-white/60" style={{ ...MONO, fontSize: 12 }}>
                  ��аявок на модерации: {pending.length}
                </span>
                <div className="flex gap-2">
                  <button
                    disabled={isPending}
                    onClick={() => {
                      if (confirm(`Одобрить все заявки (${pending.length})? Они появятся в галерее и видео.`)) {
                        run(() => approveAllSubmissions())
                      }
                    }}
                    className="bg-lime-400 px-4 py-2 text-black hover:bg-lime-300 disabled:opacity-50"
                    style={{ ...MONO, fontSize: 11 }}
                  >
                    ОДОБРИТЬ ВСЕ
                  </button>
                  <button
                    disabled={isPending}
                    onClick={() => {
                      if (confirm(`Удалить все заявки (${pending.length})? Их можно будет восстановить из архива.`)) {
                        run(() => deleteAllSubmissions())
                      }
                    }}
                    className="border border-white/20 px-4 py-2 hover:border-red-500 hover:text-red-400 disabled:opacity-50"
                    style={{ ...MONO, fontSize: 11 }}
                  >
                    УДАЛИТЬ ВСЕ
                  </button>
                </div>
              </div>
            )}
            {pending.map((s) => (
              <div key={s.id} className="grid grid-cols-1 gap-4 border border-white/15 p-4 md:grid-cols-[200px_1fr_auto]">
                {s.imageUrl ? (
                  <button
                    type="button"
                    onClick={() => setEditTarget({ mode: "submission", data: s })}
                    className="group relative aspect-video overflow-hidden border border-white/10 bg-zinc-900"
                    title="Открыть окно редактирования"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumb(s.imageUrl, 400)} alt={s.title} crossOrigin="anonymous" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    <span
                      className="absolute inset-0 flex items-center justify-center bg-black/60 text-lime-400 opacity-0 transition group-hover:opacity-100"
                      style={{ ...MONO, fontSize: 11 }}
                    >
                      ОТКРЫТЬ
                    </span>
                  </button>
                ) : (
                  <div className="flex aspect-video items-center justify-center border border-white/10 bg-zinc-900 text-white/30" style={{ ...MONO, fontSize: 11 }}>
                    {s.kind === "video" ? "ВИДЕО" : "нет фото"}
                  </div>
                )}
                <div className="space-y-1" style={MONO}>
                  <div className="text-lg text-white" style={IMPACT}>
                    {s.title}
                  </div>
                  <div className="text-sm text-white/60">
                    {[s.artist, s.crew, s.crew2, s.year, typeLabels(s.type), s.location].filter(Boolean).join(" · ")}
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
                    ОТК��ОНИТЬ
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "drafts" && (
          <div className="space-y-4">
            <p className="text-white/40" style={{ ...MONO, fontSize: 12 }}>
              Фото, загруженные, но не опубликованные до конца. Нажмите на фото, чтобы открыть окно загрузки
              со всеми параметрами, или доопубликуйте / удалите прямо здесь.
            </p>
            {drafts.length === 0 && (
              <p className="text-white/40" style={MONO}>
                Незавершённых загрузок нет.
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {drafts.map((d) => {
                const info = [d.artist, d.crew, d.crew2, d.year, typeLabels(d.type), d.location].filter(Boolean).join(" · ")
                return (
                  <div key={d.id} className="grid grid-cols-[120px_1fr] gap-3 border border-white/15 p-3">
                    <button
                      type="button"
                      onClick={() => setDraftModalOpen(true)}
                      aria-label={`Открыть окно загрузки — ${d.artist || "черновик"}`}
                      className="group relative aspect-square overflow-hidden border border-white/10 bg-zinc-900 transition hover:border-lime-400"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                  src={thumb(d.imageUrl, 400)}
                    alt={d.artist || "черновик"}
                    crossOrigin="anonymous"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition group-hover:opacity-70"
                      />
                      <span
                        className="absolute left-1 top-1 bg-black/70 px-1.5 text-lime-400"
                        style={{ ...MONO, fontSize: 9, letterSpacing: "0.1em" }}
                      >
                        ЧЕРНОВИК
                      </span>
                      <span
                        className="absolute inset-0 flex items-center justify-center bg-black/50 text-lime-400 opacity-0 transition group-hover:opacity-100"
                        style={{ ...MONO, fontSize: 10, letterSpacing: "0.1em" }}
                      >
                        ОТКРЫТЬ
                      </span>
                    </button>
                    <div className="flex flex-col justify-between gap-2" style={MONO}>
                      <div>
                        <div className="text-white" style={{ fontSize: 13 }}>
                          {d.artist || <span className="text-yellow-400">без художника</span>}
                        </div>
                        <div className="mt-1 text-white/50" style={{ fontSize: 11 }}>
                          {info || "нет данных"}
                        </div>
                        {!d.artist && !isAtmosphere(d.type) && (
                          <p className="mt-1 text-yellow-400/80" style={{ fontSize: 10 }}>
                            укажите художника или выберите ATMOSPHERE
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          disabled={isPending || (!d.artist && !isAtmosphere(d.type))}
                          onClick={() => run(() => publishDraft(d.id))}
                          className="flex-1 bg-lime-400 px-3 py-2 text-black hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
                          style={{ fontSize: 11 }}
                          title={d.artist || isAtmosphere(d.type) ? "Опубликовать" : "Укажите художника или выберите ATMOSPHERE"}
                        >
                          ОПУБЛИКОВАТЬ
                        </button>
                        <button
                          disabled={isPending}
                          onClick={() => run(() => deleteDraft(d.id))}
                          className="border border-white/20 px-3 py-2 hover:border-red-500 hover:text-red-400 disabled:opacity-50"
                          style={{ fontSize: 11 }}
                        >
                          УДАЛИТЬ
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Shared upload modal (same as gallery / artists / crews),
                opened by clicking a draft photo. It loads all drafts itself. */}
            <AdminAddPieceButton
              variant="hidden"
              open={draftModalOpen}
              onOpenChange={(next) => {
                setDraftModalOpen(next)
                // Sync the cards with any edits made inside the modal.
                if (!next) router.refresh()
              }}
              crewOptions={crewNames}
              artistOptions={artistNames}
            />
          </div>
        )}

        {tab === "add" && (
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            <section className="space-y-4">
              <h2 className="text-xl" style={IMPACT}>
                ДОБАВИТЬ РАБОТЫ
              </h2>
              <p className="text-white/50" style={{ ...MONO, fontSize: 12 }}>
                Выберите до 7 фотографий. Для каждого фото можно отдельно указать художника, команду, год, тип и локацию.
              </p>
              <AdminAddPieceButton
                label="ВЫБРАТЬ ДО 7 ФОТО"
                artistOptions={artistNames}
                crewOptions={crewNames}
              />
            </section>
            <AddVideoForm onDone={() => run(async () => {})} />
          </div>
        )}

        {tab === "duplicates" && <AdminDuplicates artistRegistry={artistRegistry} crewRegistry={crewRegistry} />}

        {tab === "eras" && (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-xl" style={IMPACT}>ТАЙМЛАЙН / ЭПОХИ</h2>
              <p className="mt-2 text-white/45" style={{ ...MONO, fontSize: 12 }}>
                Тексты появляются на главной странице и в разделе «Эпохи». Диапазоны лет зафиксированы.
              </p>
            </div>
            {eras.map((era) => (
              <EraEditor
                key={era.id}
                era={era}
                count={pieces.filter((piece) => piece.year !== null && piece.year >= era.startYear && (era.endYear === null || piece.year <= era.endYear)).length}
                onSave={(text) => run(() => updateEra(era.id, text))}
                disabled={isPending}
              />
            ))}
          </div>
        )}

        {tab === "content" && (
          <div className="space-y-10">
            <div className="space-y-10">
              <h2 className="text-xl" style={IMPACT}>
                РАБОТЫ ({pieces.length})
              </h2>
              <p className="text-white/40" style={{ ...MONO, fontSize: 12 }}>
                Каждая работа отображается один раз. Используйте фильтры, чтобы отобрать работы по команде,
                художнику, году или типу. Дубликаты отмечены красной рамкой.
              </p>

              <ContentPiecesGrid
                pieces={pieces}
                crewNames={crewNames}
                artistNames={artistNames}
                onOpen={(p) => setEditTarget({ mode: "piece", data: p })}
              />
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

        {tab === "feedback" && (
          <div className="space-y-4">
            {feedback.length === 0 && (
              <p className="text-white/40" style={MONO}>
                Обращений пока нет.
              </p>
            )}
            {feedback.map((f) => (
              <div
                key={f.id}
                className={`border p-4 ${f.status === "new" ? "border-lime-400/40" : "border-white/15"}`}
                style={MONO}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-white/40" style={{ fontSize: 11 }}>
                  <span>
                    {new Date(f.createdAt).toLocaleString("ru-RU")}
                    {f.status === "new" && <span className="ml-2 bg-lime-400/20 px-2 py-0.5 text-lime-400">НОВОЕ</span>}
                  </span>
                  <div className="flex gap-2">
                    {f.status === "new" && (
                      <button
                        disabled={isPending}
                        onClick={() => run(() => markFeedbackRead(f.id))}
                        className="border border-white/20 px-3 py-1 hover:border-lime-400 hover:text-lime-400 disabled:opacity-50"
                        style={{ fontSize: 10 }}
                      >
                        ПРОЧИТАНО
                      </button>
                    )}
                    <button
                      disabled={isPending}
                      onClick={() => run(() => deleteFeedback(f.id))}
                      className="border border-white/20 px-3 py-1 hover:border-red-500 hover:text-red-400 disabled:opacity-50"
                      style={{ fontSize: 10 }}
                    >
                      УДАЛИТЬ
                    </button>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-white/90" style={{ fontSize: 13 }}>
                  {f.message}
                </p>
                {f.contact && (
                  <p className="mt-2 text-white/50" style={{ fontSize: 12 }}>
                    контакт: <span className="text-lime-400">{f.contact}</span>
                  </p>
                )}
                {f.attachmentUrl && (
                  <a
                    href={`${f.attachmentUrl}&download=1`}
                    className="mt-2 inline-block text-lime-400 hover:underline"
                    style={{ fontSize: 12 }}
                  >
                    вложение: {f.attachmentName || "скачать файл"}
                  </a>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === "archive" && (
          <div className="space-y-4">
            <p className="text-white/40" style={{ ...MONO, fontSize: 12 }}>
              Удалённые элементы ��р��н��тся здесь 14 дней. Их можно восстановить или удалить навсегда.
              По истечении срока они удаляются автоматически.
            </p>
            {archive.length === 0 && (
              <p className="text-white/40" style={MONO}>
                Архив пуст.
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {archive.map((a) => (
                <div key={a.id} className="grid grid-cols-[96px_1fr] gap-3 border border-white/15 p-3">
                  <div className="relative aspect-square overflow-hidden border border-white/10 bg-zinc-900">
                    {a.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                  src={thumb(a.imageUrl, 200)}
                    alt={a.label}
                    crossOrigin="anonymous"
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center text-white/30"
                        style={{ ...MONO, fontSize: 10 }}
                      >
                        БЕЗ ФОТО
                      </div>
                    )}
                    <span
                      className="absolute left-1 top-1 bg-black/70 px-1.5 text-white/70"
                      style={{ ...MONO, fontSize: 9, letterSpacing: "0.1em" }}
                    >
                      {a.kindLabel.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex flex-col justify-between gap-2" style={MONO}>
                    <div>
                      <div className="truncate text-white" style={{ fontSize: 13 }}>
                        {a.label || a.kindLabel}
                      </div>
                      <div className="mt-1 text-white/40" style={{ fontSize: 11 }}>
                        удалено {new Date(a.deletedAt).toLocaleDateString("ru-RU")}
                      </div>
                      <div
                        className={a.daysLeft <= 3 ? "mt-1 text-red-400" : "mt-1 text-white/50"}
                        style={{ fontSize: 11 }}
                      >
                        {a.daysLeft > 0 ? `осталось ${a.daysLeft} дн.` : "удаляется сегодня"}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        disabled={isPending}
                        onClick={() => run(() => restoreArchived(a.id))}
                        className="flex-1 bg-lime-400 px-3 py-2 text-black hover:bg-lime-300 disabled:opacity-50"
                        style={{ fontSize: 11 }}
                      >
                        ВОССТАНОВИТЬ
                      </button>
                      <button
                        disabled={isPending}
                        onClick={() => {
                          if (confirm("Удалить навсегда? Это действие необратимо.")) {
                            run(() => deleteArchivedPermanently(a.id))
                          }
                        }}
                        className="border border-white/20 px-3 py-2 hover:border-red-500 hover:text-red-400 disabled:opacity-50"
                        style={{ fontSize: 11 }}
                      >
                        УДАЛИТЬ
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {editTarget && (
        <EditModal
          target={editTarget}
          crewOptions={crewNames}
          artistOptions={artistNames}
          onClose={(changed) => {
            setEditTarget(null)
            if (changed) router.refresh()
          }}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Thumbnail card — shared between PieceGroup and DuplicatesAlert
// ---------------------------------------------------------------------------
function EraEditor({
  era,
  count,
  onSave,
  disabled,
}: {
  era: Era
  count: number
  onSave: (text: string) => void
  disabled: boolean
}) {
  const [text, setText] = useState(era.editorialText)
  const changed = text.trim() !== era.editorialText

  return (
    <section className="grid gap-4 border border-white/15 p-4 md:grid-cols-[220px_1fr]">
      <div>
        <p className="text-3xl text-lime-400" style={IMPACT}>{era.label}</p>
        <p className="mt-2 text-white/35" style={{ ...MONO, fontSize: 11 }}>{count} РАБОТ</p>
        <a href={`/timeline#${era.slug}`} className="mt-4 inline-block text-white/50 underline hover:text-lime-400" style={{ ...MONO, fontSize: 10 }}>
          ОТКРЫТЬ НА САЙТЕ
        </a>
      </div>
      <div className="flex flex-col gap-3">
        <label className="text-white/45" style={{ ...MONO, fontSize: 10 }}>РЕДАКТОРСКИЙ ТЕКСТ</label>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={6}
          className="w-full resize-y border border-white/15 bg-white/[0.03] p-3 text-sm leading-relaxed text-white outline-none focus:border-lime-400"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-white/30" style={{ ...MONO, fontSize: 10 }}>{changed ? "ЕСТЬ НЕСОХРАНЁННЫЕ ИЗМЕНЕНИЯ" : "СОХРАНЕНО"}</span>
          <button
            type="button"
            disabled={disabled || !changed || !text.trim()}
            onClick={() => onSave(text.trim())}
            className="bg-lime-400 px-5 py-2 text-black hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
            style={{ ...MONO, fontSize: 11 }}
          >
            СОХРАНИТЬ
          </button>
        </div>
      </div>
    </section>
  )
}

function PieceThumb({
  piece,
  onOpen,
}: {
  piece: Piece
  onOpen: (p: Piece) => void
}) {
  return (
    <article
      className={`group relative block w-full border text-left transition ${
        piece.inSlideshow
          ? "border-lime-400 shadow-[0_0_0_1px_rgba(163,230,53,0.35)]"
          : "border-white/10 hover:border-lime-400/40"
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-900">
        <button
          type="button"
          onClick={() => onOpen(piece)}
          className="absolute inset-0 block w-full text-left"
          title="Открыть окно редактирования"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumb(piece.imageUrl, 400)}
            alt={piece.title}
            crossOrigin="anonymous"
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
          <span
            className="absolute inset-0 flex items-center justify-center bg-black/60 text-lime-400 opacity-0 transition group-hover:opacity-100"
            style={{ ...MONO, fontSize: 11 }}
          >
            ОТКРЫТЬ
          </span>
          {piece.inSlideshow && (
            <span className="absolute left-2 top-2 bg-lime-400 px-2 py-1 text-black" style={{ ...MONO, fontSize: 9 }}>
              В СЛАЙДШОУ
            </span>
          )}
        </button>
      </div>
      <button
        type="button"
        onClick={() => onOpen(piece)}
        className="block w-full p-2 text-left"
        style={{ ...MONO, fontSize: 11 }}
      >
        <div className="truncate text-white">
          {artistCrewPairs(piece.artist, piece.crew).map((pair, i) => (
            <span key={`${pair.artist}-${i}`}>
              {i > 0 ? " · " : ""}
              {pair.artist}
              {pair.crew ? <span className="text-lime-400">{` (${pair.crew})`}</span> : ""}
            </span>
          ))}
          {piece.year ? ` · ${piece.year}` : ""}
        </div>
      </button>
    </article>
  )
}

function ContentPiecesGrid({
  pieces,
  crewNames,
  artistNames,
  onOpen,
}: {
  pieces: Piece[]
  crewNames: string[]
  artistNames: string[]
  onOpen: (p: Piece) => void
}) {
  const [crew, setCrew] = useState("all")
  const [artist, setArtist] = useState("all")
  const [year, setYear] = useState("all")
  const [pieceType, setPieceType] = useState("all")

  const years = Array.from(new Set(pieces.map((p) => p.year).filter((v): v is number => Boolean(v)))).sort(
    (a, b) => b - a,
  )
  const types = Array.from(
    new Set(pieces.flatMap((p) => p.type.split(",").map((value) => value.trim()).filter(Boolean))),
  ).sort((a, b) => a.localeCompare(b, "ru"))

  const filtered = pieces.filter((p) => {
    const matchesCrew = crew === "all" || pieceCrews(p).includes(crew)
    const matchesArtist = artist === "all" || splitArtists(p.artist).includes(artist)
    const matchesYear = year === "all" || String(p.year) === year
    const matchesType = pieceType === "all" || p.type.split(",").map((v) => v.trim()).includes(pieceType)
    return matchesCrew && matchesArtist && matchesYear && matchesType
  })

  const dateGroups = Array.from(
    filtered.reduce((groups, piece) => {
      const date = new Date(piece.createdAt)
      const key = Number.isNaN(date.getTime()) ? "unknown" : date.toISOString().slice(0, 10)
      const current = groups.get(key) ?? []
      current.push(piece)
      groups.set(key, current)
      return groups
    }, new Map<string, Piece[]>()),
  ).sort(([a], [b]) => b.localeCompare(a))

  const formatUploadDate = (key: string) => {
    if (key === "unknown") return "ДАТА ЗАГРУЗКИ НЕИЗВЕСТНА"
    return new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${key}T00:00:00Z`)).toUpperCase()
  }

  const selectClass =
    "w-full border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 border border-white/10 bg-white/[0.02] p-4 sm:grid-cols-2 lg:grid-cols-4">
        <ContentFilter label="Команда" value={crew} onChange={setCrew} options={crewNames} className={selectClass} />
        <ContentFilter label="Художник" value={artist} onChange={setArtist} options={artistNames} className={selectClass} />
        <ContentFilter
          label="Год"
          value={year}
          onChange={setYear}
          options={years.map(String)}
          className={selectClass}
        />
        <ContentFilter label="Тип рисунка" value={pieceType} onChange={setPieceType} options={types} className={selectClass} />
      </div>

      <div className="flex items-center justify-between gap-4" style={{ ...MONO, fontSize: 11 }}>
        <span className="text-white/40">ПОКАЗАНО: {filtered.length} / {pieces.length}</span>
      </div>

      {filtered.length > 0 ? (
        <div className="flex flex-col gap-8">
          {dateGroups.map(([dateKey, group]) => (
            <section key={dateKey} className="flex flex-col gap-3">
              <div className="flex items-end justify-between gap-4 border-b border-white/15 pb-2" style={MONO}>
                <h3 className="text-sm tracking-widest text-white">{formatUploadDate(dateKey)}</h3>
                <span className="text-white/40" style={{ fontSize: 10 }}>
                  {group.length} ФОТО
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.map((piece) => (
                  <PieceThumb key={piece.id} piece={piece} onOpen={onOpen} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <p className="border border-white/10 px-4 py-8 text-center text-white/40" style={MONO}>
          ПО ЭТИМ ФИЛЬТРАМ РАБОТ НЕТ
        </p>
      )}
    </div>
  )
}

function ContentFilter({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: string[]
  className: string
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="tracking-widest text-white/40" style={{ ...MONO, fontSize: 10 }}>
        {label.toUpperCase()}
      </span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={className} style={{ ...MONO, fontSize: 12 }}>
        <option value="all">ВСЕ</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  )
}

// Shared editing window for both a pending submission and a published piece.
// Shows the photo, all editable parameters, EXIF metadata, download, and the
// relevant actions (approve/reject for submissions, delete for pieces).
function EditModal({
  target,
  crewOptions,
  artistOptions,
  onClose,
}: {
  target: EditTarget
  crewOptions: string[]
  artistOptions: string[]
  onClose: (changed: boolean) => void
}) {
  const data = target.data
  const isSubmission = target.mode === "submission"
  const imageUrl = data.imageUrl
  const title = data.title

  const initialPairs = artistCrewPairs(data.artist, data.crew)
  const [artistList, setArtistList] = useState<string[]>(initialPairs.map((p) => p.artist))
  const [crewList, setCrewList] = useState<string[]>(initialPairs.map((p) => p.crew))
  const [year, setYear] = useState(data.year != null ? String(data.year) : "")
  const [type, setType] = useState(data.type ?? DEFAULT_TYPE)
  const [location, setLocation] = useState(data.location ?? "")
  const [inSlideshow, setInSlideshow] = useState(
    target.mode === "piece" ? target.data.inSlideshow : false,
  )
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [isPending, startTransition] = useTransition()

  let meta: Meta = {}
  try {
    meta = data.meta ? (JSON.parse(data.meta) as Meta) : {}
  } catch {
    meta = {}
  }

  function buildFd() {
    const fd = new FormData()
    const pair = joinPairs(artistList, crewList)
    fd.set("artist", pair.artist)
    fd.set("crew", pair.crew)
    fd.set("year", year.trim())
    fd.set("type", type)
    fd.set("location", location.trim())
    if (!isSubmission) fd.set("inSlideshow", String(inSlideshow))
    return fd
  }

  async function persist() {
    const fd = buildFd()
    if (isSubmission) await updateSubmission(data.id, fd)
    else await updatePiece(data.id, fd)
  }

  function run(fn: () => Promise<void>) {
    startTransition(async () => {
      setError(null)
      try {
        await fn()
        onClose(true)
      } catch (e) {
        setError(e instanceof Error ? e.message : "Ошибка")
      }
    })
  }

  function onDelete() {
    if (!confirm(isSubmission ? "Удалить заявку?" : `Удалить работу «${title}»?`)) return
    run(() => (isSubmission ? deleteSubmission(data.id) : deletePiece(data.id)))
  }

  async function handleDownload() {
    if (!imageUrl) return
    setDownloading(true)
    try {
      const url = `${imageUrl}${imageUrl.includes("?") ? "&" : "?"}download=1`
      const res = await fetch(url)
      if (!res.ok) throw new Error("fetch failed")
      const blob = await res.blob()
      const objectUrl = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = objectUrl
      a.download = meta.fileName || title || "original"
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(objectUrl)
    } catch {
      alert("Не удалось скачать файл. Попроб��йте ещё раз.")
    } finally {
      setDownloading(false)
    }
  }

  const rows: [string, string | null][] = [
    ["Файл", meta.fileName ?? null],
    ["Размер файла", meta.fileSize ? formatBytes(meta.fileSize) : null],
    ["Формат", meta.mimeType ?? null],
    ["Разрешение", meta.width && meta.height ? `${meta.width} × ${meta.height} px` : null],
    ["Дата съёмки", meta.dateTaken ? new Date(meta.dateTaken).toLocaleString("ru-RU") : null],
    ["Камера", [meta.cameraMake, meta.cameraModel].filter(Boolean).join(" ") || null],
    ["Объектив", meta.lens ?? null],
    ["ISO", meta.iso != null ? String(meta.iso) : null],
    ["Диафрагма", meta.fNumber != null ? `f/${meta.fNumber}` : null],
    ["Выдержка", formatExposure(meta.exposureTime)],
    ["Фокусное", meta.focalLength != null ? `${meta.focalLength} мм` : null],
    ["GPS", meta.gpsLat != null && meta.gpsLng != null ? `${meta.gpsLat.toFixed(5)}, ${meta.gpsLng.toFixed(5)}` : null],
  ].filter(([, v]) => v) as [string, string | null][]

  const fieldCls =
    "w-full border border-white/20 bg-black px-3 py-2 text-white placeholder:text-white/30 focus:border-lime-400 focus:outline-none"

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
      onClick={() => onClose(false)}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-6xl flex-col gap-4 overflow-auto md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-1 flex-col gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl || "/placeholder.svg"}
            alt={title}
            crossOrigin="anonymous"
            className="max-h-[70vh] w-full object-contain"
          />
          {imageUrl && (
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="self-start border border-white/20 px-4 py-2 text-white/70 transition hover:border-lime-400 hover:text-lime-400 disabled:opacity-50"
              style={{ ...MONO, fontSize: 11 }}
            >
              {downloading ? "ЗАГРУЗКА…" : "СКАЧАТЬ ОРИГИНАЛ"}
            </button>
          )}
        </div>

        <div className="w-full shrink-0 border border-white/15 bg-black p-4 md:w-96" style={MONO}>
          <div className="mb-4 flex items-center justify-between">
            <span className="text-lg text-white" style={IMPACT}>
              РЕДАКТИРОВАНИЕ
            </span>
            <button
              onClick={() => onClose(false)}
              className="text-white/50 hover:text-white"
              style={{ fontSize: 18 }}
              aria-label="Закрыть"
            >
              ✕
            </button>
          </div>

          <div className="space-y-3">
            <div className="block">
              <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                ХУДОЖНИКИ И КОМАНДЫ
              </span>
              <div className="mt-1">
                <ArtistCrewFields
                  artistDefaults={artistList}
                  crewDefaults={crewList}
                  inputClassName={fieldCls}
                  inputStyle={{ fontSize: 13 }}
                  artistListId="admin-edit-artists"
                  crewListId="admin-edit-crews"
                  onChange={(artists, crews) => {
                    setArtistList(artists)
                    setCrewList(crews)
                  }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                  ГОД
                </span>
                <input
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  type="number"
                  min={1990}
                  max={2100}
                  className={fieldCls}
                  style={{ fontSize: 13 }}
                />
              </label>
              <label className="block">
                <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                  ТИП (можно выбрать несколько)
                </span>
                <TypeMultiSelect size="sm" value={type} onChange={setType} />
              </label>
            </div>
            {!isSubmission && (
              <label className="flex cursor-pointer items-center gap-3 border border-white/15 bg-white/[0.03] px-3 py-3 text-white/80 hover:border-lime-400/50 hover:text-lime-400">
                <input
                  type="checkbox"
                  checked={inSlideshow}
                  onChange={(event) => setInSlideshow(event.target.checked)}
                  className="h-4 w-4 shrink-0 accent-lime-400"
                />
                <span className="leading-relaxed" style={{ fontSize: 11 }}>
                  ИСПОЛЬЗОВАТЬ В СЛАЙДШОУ НА ГЛАВНОЙ
                </span>
              </label>
            )}
            <label className="block">
              <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                ЛОКАЦИЯ
              </span>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                list="admin-edit-locations"
                className={fieldCls}
                style={{ fontSize: 13 }}
              />
            </label>

            <datalist id="admin-edit-artists">
              {artistOptions.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
            <datalist id="admin-edit-crews">
              {crewOptions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <datalist id="admin-edit-locations">
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>

            {error && (
              <p className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-red-400" style={{ fontSize: 12 }}>
                {error}
              </p>
            )}

            {isSubmission ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => run(async () => { await persist(); await approveSubmission(data.id) })}
                  className="w-full bg-lime-400 px-4 py-3 text-black transition hover:bg-lime-300 disabled:opacity-50"
                  style={{ letterSpacing: "0.15em", fontSize: 12 }}
                >
                  СОХРАНИТЬ И ОДОБРИТЬ
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => run(() => persist())}
                    className="border border-white/20 px-4 py-2 text-white/80 transition hover:border-lime-400 hover:text-lime-400 disabled:opacity-50"
                    style={{ fontSize: 11 }}
                  >
                    СОХРАНИТЬ
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => run(() => rejectSubmission(data.id))}
                    className="border border-white/20 px-4 py-2 text-white/80 transition hover:border-red-500 hover:text-red-400 disabled:opacity-50"
                    style={{ fontSize: 11 }}
                  >
                    ОТКЛОНИТЬ
                  </button>
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={onDelete}
                  className="w-full border border-red-500/40 px-4 py-2 text-red-400 transition hover:bg-red-500 hover:text-white disabled:opacity-50"
                  style={{ fontSize: 11 }}
                >
                  УДАЛИТЬ ЗАЯВКУ
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => run(() => persist())}
                  className="w-full bg-lime-400 px-4 py-3 text-black transition hover:bg-lime-300 disabled:opacity-50"
                  style={{ letterSpacing: "0.15em", fontSize: 12 }}
                >
                  СОХРАНИТЬ
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={onDelete}
                  className="w-full border border-red-500/40 px-4 py-2 text-red-400 transition hover:bg-red-500 hover:text-white disabled:opacity-50"
                  style={{ fontSize: 11 }}
                >
                  УДАЛИТЬ РАБОТУ
                </button>
              </div>
            )}

            {rows.length > 0 && (
              <details className="mt-2 border-t border-white/10 pt-3">
                <summary className="cursor-pointer text-white/40" style={{ fontSize: 11 }}>
                  МЕТАДАННЫЕ
                </summary>
                <dl className="mt-2 space-y-2" style={{ fontSize: 12 }}>
                  {rows.map(([label, v]) => (
                    <div key={label} className="flex justify-between gap-3 border-b border-white/5 pb-1">
                      <dt className="text-white/40">{label}</dt>
                      <dd className="text-right text-white/80">{v}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </div>
        </div>
      </div>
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

function AddVideoForm({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function action(formData: FormData) {
    setBusy(true)
    setMsg(null)
    try {
      await addVideo(formData)
      setMsg("Видео до��авлено")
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
  list,
}: {
  name: string
  label: string
  type?: string
  required?: boolean
  list?: string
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
        list={list}
        className="border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
        style={{ ...MONO, fontSize: 13 }}
      />
    </label>
  )
}
