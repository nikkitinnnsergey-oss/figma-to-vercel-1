"use server"

export async function verifyInvite(code: string) {
  const expected = process.env.ADMIN_INVITE_CODE
  if (!expected) return { ok: false, error: "Инвайт-код не настроен на сервере" }
  if (code.trim() !== expected) return { ok: false, error: "Неверный инвайт-код" }
  return { ok: true as const }
}
