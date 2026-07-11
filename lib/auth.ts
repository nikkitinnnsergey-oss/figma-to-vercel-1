import { betterAuth } from "better-auth"
import { pool } from "@/lib/db"

export const auth = betterAuth({
  database: pool,
  // Let Better Auth derive baseURL from the incoming request's Host header so
  // the cookie domain always matches the actual origin — whether the app is
  // running in the v0 preview iframe, a Vercel deployment, or locally.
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
    "https://*.vusercontent.net",
    "https://*.v0.dev",
    "https://*.vercel.app",
    ...(process.env.V0_RUNTIME_URL ? [process.env.V0_RUNTIME_URL] : []),
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
      : []),
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 дней
    updateAge: 60 * 60 * 24,       // продление раз в сутки
    // cookieCache намеренно отключён: при HMR / vm:files_synced in-memory кэш
    // сбрасывается, и сервер пытается прочитать сессию из БД заново. Если
    // cookieCache включён, Better Auth в этот момент видит «просроченный кэш»
    // и считает пользователя разлогиненным, хотя настоящая сессия в БД жива.
  },
  advanced: {
    // v0 preview и Vercel deployments открываются внутри cross-site iframe.
    // Без SameSite=None браузер блокирует cookie в любом iframe-контексте,
    // что приводит к разлогину при каждом обновлении страницы.
    // SameSite=None безопасен, пока Secure=true (HTTPS-only).
    //
    // partitioned=true включает CHIPS (Cookies Having Independent Partitioned
    // State). Начиная с Chrome 114+ сторонние cookie в cross-site iframe
    // блокируются, ЕСЛИ у них нет атрибута Partitioned. Без него cookie
    // сессии не сохраняется между обновлениями страницы в предпросмотре v0,
    // из-за чего админа "выкидывает" после каждого рефреша.
    defaultCookieAttributes: {
      sameSite: "none" as const,
      secure: true,
      partitioned: true,
    },
  },
})
