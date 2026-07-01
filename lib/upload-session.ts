import { cookies } from "next/headers"
import { randomUUID } from "crypto"

const COOKIE = "upload_session"

// Reads the current visitor's upload-session id (or null if not set yet).
export async function getUploadSession(): Promise<string | null> {
  const store = await cookies()
  return store.get(COOKIE)?.value ?? null
}

// Ensures a session id exists, creating a session cookie if needed.
// No maxAge/expires => a browser-session cookie that is cleared when the
// session ends. SameSite=None; Secure so it works inside the preview iframe.
export async function ensureUploadSession(): Promise<string> {
  const store = await cookies()
  const existing = store.get(COOKIE)?.value
  if (existing) return existing

  const id = randomUUID()
  store.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "none",
    secure: true,
    path: "/",
    // CHIPS: keep the cookie working inside a cross-site iframe (e.g. the preview)
    // where third-party cookies are otherwise partitioned/blocked.
    partitioned: true,
  })
  return id
}
