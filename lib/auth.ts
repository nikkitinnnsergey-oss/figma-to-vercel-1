import { betterAuth } from "better-auth"
import { pool } from "@/lib/db"

export const auth = betterAuth({
  database: pool,
  baseURL:
    process.env.BETTER_AUTH_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : process.env.V0_RUNTIME_URL),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  trustedOrigins: [
    "http://localhost:3000",
    // v0 preview iframe domains
    "https://*.vusercontent.net",
    "https://*.v0.dev",
    "https://*.vercel.app",
    ...(process.env.V0_RUNTIME_URL ? [process.env.V0_RUNTIME_URL] : []),
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ...(process.env.VERCEL_PROJECT_PRODUCTION_URL ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`] : []),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // продлевается раз в сутки при активности (скользящее окно)
    // Кэшируем сессию в cookie, чтобы не дёргать БД на каждом запросе
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60 * 24, // 1 day
    },
  },
  advanced: {
    // Превью v0 и деплой открываются внутри кросс-доменного iframe.
    // Браузеры (Chrome CHIPS) сохраняют cookie в стороннем iframe только с
    // SameSite=None; Secure; Partitioned — иначе session-cookie не пишется и
    // из админки выбрасывает. Ставим эти атрибуты всегда (HTTPS-контекст).
    defaultCookieAttributes: {
      sameSite: "none" as const,
      secure: true,
      partitioned: true,
    },
  },
})
