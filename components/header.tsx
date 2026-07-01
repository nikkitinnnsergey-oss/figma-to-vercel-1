import Link from "next/link"
import { Train } from "lucide-react"

const NAV = [
  { label: "Галерея", to: "/gallery" },
  { label: "Художники", to: "/artists" },
  { label: "Команды", to: "/crews" },
  { label: "Видео", to: "/videos" },
  { label: "Загрузить", to: "/submit" },
  { label: "О проекте", to: "/about" },
]

export function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-lime-400/30 bg-black/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="relative">
            <Train className="h-7 w-7 text-lime-400" strokeWidth={2.5} />
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-fuchsia-500" />
          </div>
          <div className="leading-none">
            <div className="tracking-[0.3em] text-lime-400" style={{ fontFamily: "'Courier New', monospace" }}>
              ГОРЬКОВСКОЕ
            </div>
            <div
              className="tracking-[0.5em] text-white/60"
              style={{ fontFamily: "'Courier New', monospace", fontSize: 10 }}
            >
              LINE · GRAFFITI ARCHIVE
            </div>
          </div>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.to}
              href={item.to}
              className="px-3 py-2 tracking-wider text-white/80 transition hover:text-lime-400"
              style={{ fontFamily: "'Courier New', monospace" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  )
}
