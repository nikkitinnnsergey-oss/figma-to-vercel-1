"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Train, Menu, X } from "lucide-react"
import { AdminBadgeInline } from "@/components/admin-badge-inline"

const NAV = [
  { label: "Галерея", to: "/gallery" },
  { label: "Художники", to: "/artists" },
  { label: "Команды", to: "/crews" },
  { label: "Видео", to: "/videos" },
  { label: "Загрузить", to: "/submit" },
  { label: "О проекте", to: "/about" },
]

const MONO = { fontFamily: "'Courier New', monospace" }

export function Header() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  // Закрываем меню при переходе на другую страницу.
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  // Блокируем прокрутку фона, пока открыто мобильное меню.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : ""
    return () => {
      document.body.style.overflow = ""
    }
  }, [open])

  return (
    <header className="sticky top-0 z-50 border-b border-lime-400/30 bg-black/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="relative">
            <Train className="h-7 w-7 text-lime-400" strokeWidth={2.5} />
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-fuchsia-500" />
          </div>
          <div className="leading-none">
            <div className="tracking-[0.3em] text-lime-400" style={MONO}>
              ГОРЬКОВСКОЕ
            </div>
            <div className="tracking-[0.5em] text-white/60" style={{ ...MONO, fontSize: 10 }}>
              LINE · GRAFFITI ARCHIVE
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.to}
                href={item.to}
                className="px-3 py-2 tracking-wider text-white/80 transition hover:text-lime-400"
                style={MONO}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <AdminBadgeInline />

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Закрыть меню" : "Открыть меню"}
            aria-expanded={open}
            className="flex h-10 w-10 items-center justify-center text-lime-400 transition hover:text-lime-300 md:hidden"
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-lime-400/20 bg-black/95 md:hidden">
          <div className="mx-auto flex max-w-7xl flex-col px-6 py-2">
            {NAV.map((item) => {
              const active = pathname === item.to
              return (
                <Link
                  key={item.to}
                  href={item.to}
                  className={`border-b border-white/5 py-3 tracking-wider transition last:border-b-0 ${
                    active ? "text-lime-400" : "text-white/80 hover:text-lime-400"
                  }`}
                  style={MONO}
                >
                  {item.label}
                </Link>
              )
            })}
          </div>
        </nav>
      )}
    </header>
  )
}
