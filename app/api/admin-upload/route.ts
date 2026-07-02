import { put } from "@vercel/blob"
import { type NextRequest, NextResponse } from "next/server"
import { getAdmin } from "@/lib/require-admin"

const MAX_SIZE = 20 * 1024 * 1024
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif"]

// Server-side upload for the inline admin UI. Unlike the public client-upload
// flow, this goes straight through the dev/prod server, so it works even when
// the browser cannot reach the Blob client-upload proxy.
export async function POST(request: NextRequest): Promise<NextResponse> {
  const admin = await getAdmin()
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const formData = await request.formData()
  const file = formData.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Файл не найден" }, { status: 400 })
  }
  if (!ALLOWED.includes(file.type)) {
    return NextResponse.json({ error: "Недопустимый формат файла" }, { status: 400 })
  }
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "Файл больше 20МБ" }, { status: 400 })
  }

  try {
    const blob = await put(`submissions/admin-${file.name}`, file, {
      access: "private" as never,
      addRandomSuffix: true,
    })
    return NextResponse.json({ pathname: blob.pathname })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Ошибка загрузки" },
      { status: 500 },
    )
  }
}
