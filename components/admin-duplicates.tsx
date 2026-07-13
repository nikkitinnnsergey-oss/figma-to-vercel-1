"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { mergeArtists, mergeCrews, countPiecesForNames, type RegistryEntry } from "@/app/actions/admin"

const MONO = { fontFamily: "'Courier New', monospace" }
const IMPACT = { fontFamily: "'Impact', 'Arial Black', sans-serif" }

// Нормализация для автопоиска похожих имён: без регистра, пробелов и точек.
function normalize(name: string): string {
  return name.toLowerCase().replace(/[\s.\-_]/g, "")
}

// Расстояние Левенштейна — ловит опечатки вида «SANE» / «SANE1» / «SAEN».
function levenshtein(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i)
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0]
    dp[0] = j
    for (let i = 1; i <= a.length; i++) {
      const tmp = dp[i]
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[a.length]
}

// Группы потенциальных дубликатов: одинаковая нормализованная форма или
// расстояние Левенштейна 1 для имён от 4 символов.
function findSimilarGroups(entries: RegistryEntry[]): RegistryEntry[][] {
  const groups: RegistryEntry[][] = []
  const used = new Set<number>()
  for (let i = 0; i < entries.length; i++) {
    if (used.has(entries[i].id)) continue
    const group = [entries[i]]
    const keyA = normalize(entries[i].name)
    for (let j = i + 1; j < entries.length; j++) {
      if (used.has(entries[j].id)) continue
      const keyB = normalize(entries[j].name)
      const similar = keyA === keyB || (keyA.length >= 4 && keyB.length >= 4 && levenshtein(keyA, keyB) <= 1)
      if (similar) {
        group.push(entries[j])
        used.add(entries[j].id)
      }
    }
    if (group.length > 1) {
      used.add(entries[i].id)
      groups.push(group)
    }
  }
  return groups
}

export function AdminDuplicates({
  artistRegistry,
  crewRegistry,
}: {
  artistRegistry: RegistryEntry[]
  crewRegistry: RegistryEntry[]
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [kind, setKind] = useState<"artist" | "crew">("artist")
  const [selected, setSelected] = useState<number[]>([])
  const [targetId, setTargetId] = useState<number | null>(null)
  const [search, setSearch] = useState("")
  const [message, setMessage] = useState<string | null>(null)

  const registry = kind === "artist" ? artistRegistry : crewRegistry
  const groups = useMemo(() => findSimilarGroups(registry), [registry])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return registry
    return registry.filter((entry) => entry.name.toLowerCase().includes(q))
  }, [registry, search])

  const switchKind = (next: "artist" | "crew") => {
    setKind(next)
    setSelected([])
    setTargetId(null)
    setMessage(null)
  }

  const toggle = (id: number) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    setMessage(null)
  }

  const selectGroup = (group: RegistryEntry[]) => {
    // Целевым по умолчанию становится имя с наибольшим числом работ.
    const sorted = [...group].sort((a, b) => b.pieceCount - a.pieceCount)
    setSelected(group.map((entry) => entry.id))
    setTargetId(sorted[0].id)
    setMessage(null)
  }

  const doMerge = () => {
    if (targetId === null || selected.length < 2 || !selected.includes(targetId)) return
    const sources = selected.filter((id) => id !== targetId)
    const target = registry.find((entry) => entry.id === targetId)
    const sourceNames = registry.filter((entry) => sources.includes(entry.id)).map((entry) => entry.name)
    if (!target) return
    startTransition(async () => {
      const count = await countPiecesForNames(kind, sourceNames)
      const label = kind === "artist" ? "художника(ов)" : "команды(а)"
      const ok = window.confirm(
        `Слить ${sourceNames.length} ${label} (${sourceNames.join(", ")}) в «${target.name}»?\nБудет обновлено работ: ${count}. Действие необратимо.`,
      )
      if (!ok) return
      const merge = kind === "artist" ? mergeArtists : mergeCrews
      const result = await merge(sources, targetId)
      setSelected([])
      setTargetId(null)
      setMessage(`Слито имён: ${result.merged}, обновлено работ: ${result.touched}`)
      router.refresh()
    })
  }

  const canMerge = targetId !== null && selected.includes(targetId) && selected.length >= 2

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-xl" style={IMPACT}>
          ДУБЛИКАТЫ ИМЁН
        </h2>
        <p className="mt-2 text-white/45" style={{ ...MONO, fontSize: 12 }}>
          Выберите несколько написаний одного имени, отметьте каноничное и слейте. Все работы будут переписаны на
          каноничное написание, фильтры и страницы обновятся автоматически.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => switchKind("artist")}
          className={`px-4 py-2 ${kind === "artist" ? "bg-lime-400 text-black" : "border border-white/20 text-white/60 hover:border-lime-400"}`}
          style={{ ...MONO, fontSize: 11 }}
        >
          ХУДОЖНИКИ ({artistRegistry.length})
        </button>
        <button
          type="button"
          onClick={() => switchKind("crew")}
          className={`px-4 py-2 ${kind === "crew" ? "bg-lime-400 text-black" : "border border-white/20 text-white/60 hover:border-lime-400"}`}
          style={{ ...MONO, fontSize: 11 }}
        >
          КОМАНДЫ ({crewRegistry.length})
        </button>
      </div>

      {groups.length > 0 && (
        <section className="flex flex-col gap-3 border border-amber-400/40 bg-amber-400/5 p-4">
          <h3 className="text-amber-400" style={{ ...MONO, fontSize: 12 }}>
            ПОХОЖИЕ ИМЕНА — ВОЗМОЖНЫЕ ДУБЛИКАТЫ ({groups.length})
          </h3>
          <div className="flex flex-col gap-2">
            {groups.map((group) => (
              <div key={group.map((entry) => entry.id).join("-")} className="flex flex-wrap items-center gap-3">
                <span className="text-white/80" style={{ ...MONO, fontSize: 12 }}>
                  {group.map((entry) => `${entry.name} (${entry.pieceCount})`).join(" · ")}
                </span>
                <button
                  type="button"
                  onClick={() => selectGroup(group)}
                  className="border border-amber-400/60 px-3 py-1 text-amber-400 hover:bg-amber-400 hover:text-black"
                  style={{ ...MONO, fontSize: 10 }}
                >
                  ВЫБРАТЬ ГРУППУ
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-col gap-3">
        <input
          type="text"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={kind === "artist" ? "Поиск по художникам..." : "Поиск по командам..."}
          className="w-full max-w-sm border border-white/15 bg-white/[0.03] px-3 py-2 text-sm text-white outline-none focus:border-lime-400"
          style={MONO}
        />

        <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((entry) => {
            const isSelected = selected.includes(entry.id)
            const isTarget = targetId === entry.id
            return (
              <div
                key={entry.id}
                className={`flex items-center gap-3 border px-3 py-2 ${isSelected ? "border-lime-400/70 bg-lime-400/5" : "border-white/10"}`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggle(entry.id)}
                  aria-label={`Выбрать ${entry.name}`}
                  className="size-4 accent-lime-400"
                />
                <span className="flex-1 truncate text-sm text-white" style={MONO}>
                  {entry.name}
                  <span className="ml-2 text-white/35">({entry.pieceCount})</span>
                </span>
                {isSelected && (
                  <label className="flex cursor-pointer items-center gap-1 text-[10px]" style={MONO}>
                    <input
                      type="radio"
                      name={`target-${kind}`}
                      checked={isTarget}
                      onChange={() => setTargetId(entry.id)}
                      className="size-3 accent-lime-400"
                    />
                    <span className={isTarget ? "text-lime-400" : "text-white/40"}>КАНОН</span>
                  </label>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-4 border-t border-white/15 bg-black py-4">
        <button
          type="button"
          disabled={!canMerge || isPending}
          onClick={doMerge}
          className="bg-lime-400 px-6 py-3 text-black hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40"
          style={{ ...MONO, fontSize: 12 }}
        >
          {isPending ? "СЛИЯНИЕ..." : `СЛИТЬ ВЫБРАННЫЕ (${selected.length})`}
        </button>
        <span className="text-white/40" style={{ ...MONO, fontSize: 11 }}>
          {canMerge
            ? `${selected.length - 1} → «${registry.find((entry) => entry.id === targetId)?.name}»`
            : "Выберите минимум 2 имени и отметьте каноничное (КАНОН)"}
        </span>
        {message && (
          <span className="text-lime-400" style={{ ...MONO, fontSize: 11 }}>
            {message}
          </span>
        )}
      </div>
    </div>
  )
}
