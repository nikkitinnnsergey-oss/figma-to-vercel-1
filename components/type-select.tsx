"use client"

import { useState } from "react"
import { TYPES, splitTypes, joinTypes, MONO } from "@/lib/pieces-data"

/**
 * Multi-select for piece types (piece, panel, character, …).
 * Types are stored as a comma-separated string ("piece,character").
 *
 * Two modes:
 *  - Controlled: pass `value` + `onChange` (parent owns state).
 *  - Uncontrolled: pass `defaultValue` + `name` — an internal state is kept
 *    and a hidden <input name> mirrors it for native <form> submission.
 */
export function TypeMultiSelect({
  value,
  defaultValue,
  onChange,
  name,
  disabled,
  size = "md",
}: {
  value?: string
  defaultValue?: string
  onChange?: (next: string) => void
  name?: string
  disabled?: boolean
  size?: "sm" | "md"
}) {
  const controlled = onChange !== undefined
  const [internal, setInternal] = useState(defaultValue ?? "")
  const current = controlled ? value ?? "" : internal
  const selected = splitTypes(current)

  const toggle = (id: string) => {
    if (disabled) return
    const set = new Set(selected)
    if (set.has(id)) set.delete(id)
    else set.add(id)
    const next = joinTypes(Array.from(set))
    if (controlled) onChange?.(next)
    else setInternal(next)
  }

  const pad = size === "sm" ? "px-2 py-1" : "px-3 py-1.5"
  const fontSize = size === "sm" ? 10 : 11

  return (
    <div className="flex flex-wrap gap-2">
      {TYPES.filter((t) => t.id !== "all").map((t) => {
        const active = selected.includes(t.id)
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => toggle(t.id)}
            disabled={disabled}
            aria-pressed={active}
            className={`border tracking-widest transition ${pad} ${
              active
                ? "border-lime-400 bg-lime-400 text-black"
                : "border-white/20 text-white/70 hover:border-lime-400 hover:text-lime-400"
            } disabled:cursor-not-allowed disabled:opacity-50`}
            style={{ ...MONO, fontSize }}
          >
            {t.label}
          </button>
        )
      })}
      {name ? <input type="hidden" name={name} value={current} /> : null}
    </div>
  )
}
