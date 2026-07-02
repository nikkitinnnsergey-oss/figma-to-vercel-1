"use server"

import { db } from "@/lib/db"
import { feedback } from "@/lib/db/schema"
import { requireAdmin } from "@/lib/require-admin"
import { desc, eq } from "drizzle-orm"
import { del } from "@vercel/blob"
import { revalidatePath } from "next/cache"

// ---- Public: submit a message to the admin ----
export async function createFeedback(input: {
  message: string
  contact?: string
  blobPathname?: string
  attachmentName?: string
}) {
  const message = input.message?.trim()
  if (!message) throw new Error("Введите сообщение")
  if (message.length > 5000) throw new Error("Сообщение слишком длинное")

  const attachmentUrl = input.blobPathname
    ? `/api/file?pathname=${encodeURIComponent(input.blobPathname)}`
    : null

  await db.insert(feedback).values({
    message,
    contact: input.contact?.trim() || null,
    attachmentUrl,
    attachmentName: input.attachmentName?.trim() || null,
  })

  revalidatePath("/admin")
  return { ok: true }
}

// ---- Admin ----
export async function listFeedback() {
  await requireAdmin()
  return db.select().from(feedback).orderBy(desc(feedback.createdAt))
}

export async function markFeedbackRead(id: number) {
  await requireAdmin()
  await db.update(feedback).set({ status: "read" }).where(eq(feedback.id, id))
  revalidatePath("/admin")
  return { ok: true }
}

export async function deleteFeedback(id: number) {
  await requireAdmin()
  const [row] = await db.select().from(feedback).where(eq(feedback.id, id))
  // Best-effort cleanup of the attached blob.
  if (row?.attachmentUrl) {
    const match = row.attachmentUrl.match(/pathname=([^&]+)/)
    if (match) {
      try {
        await del(decodeURIComponent(match[1]))
      } catch {
        // ignore blob cleanup errors
      }
    }
  }
  await db.delete(feedback).where(eq(feedback.id, id))
  revalidatePath("/admin")
  return { ok: true }
}
