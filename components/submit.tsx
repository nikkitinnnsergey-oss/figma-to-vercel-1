"use client"

import type React from "react"

import { useState } from "react"
import { SectionTitle } from "./gallery"
import { Upload, Link as LinkIcon, ImagePlus, Video as VideoIcon } from "lucide-react"

const MONO = { fontFamily: "'Courier New', monospace" }

export function Submit() {
  const [mode, setMode] = useState<"photo" | "video">("photo")
  const [files, setFiles] = useState<File[]>([])
  const [sent, setSent] = useState(false)

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    const dropped = Array.from(e.dataTransfer.files)
    setFiles((p) => [...p, ...dropped])
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSent(true)
    setTimeout(() => setSent(false), 4000)
  }

  return (
    <section id="submit" className="border-b border-lime-400/20 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <SectionTitle eyebrow="05 / contribute" title="Загрузить" />
        <p className="mt-4 max-w-2xl text-white/60" style={MONO}>
          Снимали работу на направлении? Залейте фото/видео или приложите ссылку на YouTube / Vimeo — модерация и
          публикация в архиве.
        </p>

        <div className="mt-8 flex gap-2">
          <button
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

        <form onSubmit={onSubmit} className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {mode === "photo" ? (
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
                  jpg · png · webp · до 20мб
                </div>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                />
                {files.length > 0 && (
                  <div className="mt-4 text-lime-400" style={{ ...MONO, fontSize: 12 }}>
                    выбрано: {files.length}
                  </div>
                )}
              </label>
            ) : (
              <div className="space-y-3">
                <Field label="Ссылка YouTube / Vimeo" icon={<LinkIcon className="h-3 w-3" />}>
                  <input
                    required
                    type="url"
                    placeholder="https://youtube.com/..."
                    className="w-full border border-white/20 bg-black px-3 py-3 text-white focus:border-fuchsia-500 focus:outline-none"
                    style={{ ...MONO, fontSize: 13 }}
                  />
                </Field>
                <label className="flex cursor-pointer items-center justify-center gap-3 border-2 border-dashed border-white/20 bg-black p-6 transition hover:border-fuchsia-500">
                  <Upload className="h-5 w-5 text-fuchsia-500" />
                  <span className="text-white/70" style={{ ...MONO, fontSize: 12 }}>
                    или загрузить файл mp4 / mov
                  </span>
                  <input type="file" accept="video/*" className="hidden" />
                </label>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <Field label="Название работы">
              <Input placeholder="Burner Реутово" required />
            </Field>
            <Field label="Художник / тег">
              <Input placeholder="ZEKS" required />
            </Field>
            <Field label="Команда">
              <Input placeholder="GRK" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Год">
                <Input placeholder="2025" type="number" />
              </Field>
              <Field label="Тип">
                <select
                  className="w-full border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
                  style={{ ...MONO, fontSize: 13 }}
                >
                  <option>piece</option>
                  <option>burner</option>
                  <option>wholecar</option>
                  <option>throw-up</option>
                  <option>tag</option>
                </select>
              </Field>
            </div>
            <Field label="Локация">
              <Input placeholder="ст. Реутово" />
            </Field>
            <Field label="Комментарий">
              <textarea
                rows={3}
                className="w-full border border-white/20 bg-black px-3 py-2 text-white focus:border-lime-400 focus:outline-none"
                style={{ ...MONO, fontSize: 13 }}
              />
            </Field>
            <button
              type="submit"
              className="w-full bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300"
              style={{ ...MONO, letterSpacing: "0.2em" }}
            >
              {sent ? "✓ ОТПРАВЛЕНО" : "ОТПРАВИТЬ НА МОДЕРАЦИЮ"}
            </button>
          </div>
        </form>
      </div>
    </section>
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
