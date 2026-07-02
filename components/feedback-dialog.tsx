"use client"

import { useEffect, useRef, useState } from "react"
import { upload } from "@vercel/blob/client"
import { X, Paperclip } from "lucide-react"
import { createFeedback } from "@/app/actions/feedback"

const MONO = { fontFamily: "'Courier New', monospace" }
const IMPACT = { fontFamily: "'Impact', 'Arial Black', sans-serif" }

const MAX_SIZE = 20 * 1024 * 1024

// Footer trigger: the "ADMIN" link that opens the feedback dialog.
export function AdminContactButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded border border-white/10 bg-white/10 px-3 py-1.5 uppercase text-white/70 transition hover:border-lime-400/40 hover:bg-white/15 hover:text-lime-400"
        style={{ fontFamily: "'Courier New', monospace", fontSize: 11 }}
      >
        Обратная связь
      </button>
      <FeedbackDialog open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function FeedbackDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [message, setMessage] = useState("")
  const [contact, setContact] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Lock scroll + close on Escape while open.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = ""
    }
  }, [open, onClose])

  // Reset the form whenever the dialog is reopened.
  useEffect(() => {
    if (open) {
      setMessage("")
      setContact("")
      setFile(null)
      setError(null)
      setDone(false)
      setBusy(false)
    }
  }, [open])

  if (!open) return null

  function pickFile(f: File | null) {
    if (!f) {
      setFile(null)
      return
    }
    if (f.size > MAX_SIZE) {
      setError("Файл больше 20 МБ")
      return
    }
    setError(null)
    setFile(f)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!message.trim()) {
      setError("Введите сообщение")
      return
    }
    setBusy(true)
    setError(null)
    try {
      let blobPathname: string | undefined
      let attachmentName: string | undefined
      if (file) {
        const blob = await upload(`feedback/${file.name}`, file, {
          access: "private",
          handleUploadUrl: "/api/upload-feedback",
        })
        blobPathname = blob.pathname
        attachmentName = file.name
      }
      await createFeedback({ message, contact: contact || undefined, blobPathname, attachmentName })
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось отправить сообщение")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Связь с администратором"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg border border-lime-400/30 bg-black p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-white" style={{ ...IMPACT, fontSize: 26 }}>
              СВЯЗЬ С АДМИНИСТРАТОРОМ
            </h2>
            <p className="mt-1 text-white/40" style={{ ...MONO, fontSize: 11 }}>
              задайте вопрос или оставьте обратную связь
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Закрыть"
            className="flex h-9 w-9 shrink-0 items-center justify-center border border-white/20 text-white transition hover:border-lime-400 hover:text-lime-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <div className="py-6 text-center" style={MONO}>
            <p className="text-lime-400" style={{ fontSize: 15 }}>
              Сообщение отправлено
            </p>
            <p className="mt-2 text-white/50" style={{ fontSize: 12 }}>
              Спасибо! Мы прочитаем ваше обращение.
            </p>
            <button
              onClick={onClose}
              className="mt-5 bg-lime-400 px-6 py-2 text-black transition hover:bg-lime-300"
              style={{ fontSize: 12, letterSpacing: "0.15em" }}
            >
              ЗАКРЫТЬ
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" style={MONO}>
            <label className="flex flex-col gap-1">
              <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                СООБЩЕНИЕ
              </span>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                placeholder="Ваши пожелания ..."
                className="resize-none border border-white/20 bg-black px-3 py-2 text-white placeholder:text-white/25 focus:border-lime-400 focus:outline-none"
                style={{ fontSize: 13 }}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                КОНТАКТ (необязательно)
              </span>
              <input
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="e-mail или @telegram для ответа"
                className="border border-white/20 bg-black px-3 py-2 text-white placeholder:text-white/25 focus:border-lime-400 focus:outline-none"
                style={{ fontSize: 13 }}
              />
            </label>

            <div className="flex flex-col gap-1">
              <span className="tracking-widest text-white/40" style={{ fontSize: 10 }}>
                ВЛОЖЕНИЕ (необязательно · jpg · png · pdf · до 20мб)
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              />
              {file ? (
                <div className="flex items-center justify-between border border-white/20 px-3 py-2" style={{ fontSize: 12 }}>
                  <span className="truncate text-white/80">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => pickFile(null)}
                    className="ml-3 shrink-0 text-white/40 hover:text-red-400"
                    aria-label="Убрать файл"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 border border-dashed border-white/25 px-3 py-2 text-white/60 transition hover:border-lime-400 hover:text-lime-400"
                  style={{ fontSize: 12 }}
                >
                  <Paperclip className="h-4 w-4" />
                  Прикрепить файл
                </button>
              )}
            </div>

            {error && (
              <p className="text-red-400" style={{ fontSize: 12 }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full bg-lime-400 px-6 py-3 text-black transition hover:bg-lime-300 disabled:opacity-50"
              style={{ letterSpacing: "0.15em", fontSize: 13 }}
            >
              {busy ? "ОТПРАВКА..." : "ОТПРАВИТЬ"}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
