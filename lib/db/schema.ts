import { pgTable, text, timestamp, boolean, serial, integer, primaryKey, index } from "drizzle-orm/pg-core"

// ---- Better Auth tables (do not rename columns) ----
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
})

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expiresAt").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
})

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
})

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
})

// ---- App tables ----
export const pieces = pgTable("pieces", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  artist: text("artist").notNull(),
  crew: text("crew"),
  crew2: text("crew2"),
  year: integer("year"),
  type: text("type").notNull().default("train"),
  location: text("location"),
  imageUrl: text("image_url").notNull(),
  note: text("note"),
  meta: text("meta"),
  inSlideshow: boolean("in_slideshow").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const eras = pgTable("eras", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  label: text("label").notNull(),
  startYear: integer("start_year").notNull(),
  endYear: integer("end_year"),
  editorialText: text("editorial_text").notNull(),
  sortOrder: integer("sort_order").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
})

// Admin upload drafts: photos uploaded to Blob but not yet published to `pieces`.
// They persist across sessions so an interrupted upload can be resumed later.
export const pieceDrafts = pgTable("piece_drafts", {
  id: serial("id").primaryKey(),
  artist: text("artist"),
  crew: text("crew"),
  crew2: text("crew2"),
  year: integer("year"),
  type: text("type").notNull().default("train"),
  location: text("location"),
  blobPathname: text("blob_pathname").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const submissions = pgTable("submissions", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull().default("photo"),
  title: text("title").notNull(),
  artist: text("artist"),
  crew: text("crew"),
  crew2: text("crew2"),
  year: integer("year"),
  type: text("type"),
  location: text("location"),
  note: text("note"),
  imageUrl: text("image_url"),
  videoUrl: text("video_url"),
  contact: text("contact"),
  meta: text("meta"),
  deleteToken: text("delete_token"),
  sessionId: text("session_id"),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at"),
  reviewedBy: text("reviewed_by"),
})

export const videos = pgTable("videos", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  author: text("author").notNull(),
  year: integer("year"),
  platform: text("platform").notNull().default("youtube"),
  url: text("url").notNull(),
  thumbnail: text("thumbnail"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

// Curated lists of crews and artists managed by the admin.
export const crews = pgTable("crews", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const artists = pgTable("artists", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

// Связи «работа ↔ художник» и «работа ↔ команда». Позиционные строки в
// `pieces` остаются источником пар для отображения; связи используются для
// фильтров, подсчётов и слияния дубликатов при больших объёмах (1000+ работ).
export const pieceArtists = pgTable(
  "piece_artists",
  {
    pieceId: integer("piece_id").notNull(),
    artistId: integer("artist_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.pieceId, t.artistId] }), index("piece_artists_artist_idx").on(t.artistId)],
)

export const pieceCrewLinks = pgTable(
  "piece_crews",
  {
    pieceId: integer("piece_id").notNull(),
    crewId: integer("crew_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.pieceId, t.crewId] }), index("piece_crews_crew_idx").on(t.crewId)],
)

// Soft-delete archive. Any deleted item (piece, video, submission, draft) is
// moved here for 14 days before being permanently purged (row + blob) by cron.
// `data` holds a JSON snapshot of the original row so it can be restored.
export const archivedItems = pgTable("archived_items", {
  id: serial("id").primaryKey(),
  kind: text("kind").notNull(), // "piece" | "video" | "submission" | "draft"
  originalId: integer("original_id"),
  label: text("label"), // short human-readable title for the archive list
  imageUrl: text("image_url"), // preview thumbnail, if any
  blobPathname: text("blob_pathname"), // underlying blob to delete on purge
  data: text("data").notNull(), // JSON snapshot of the original row
  deletedAt: timestamp("deleted_at").notNull().defaultNow(),
})

// Messages from visitors to the admin (question / feedback + optional attachment).
export const feedback = pgTable("feedback", {
  id: serial("id").primaryKey(),
  message: text("message").notNull(),
  contact: text("contact"),
  attachmentUrl: text("attachment_url"),
  attachmentName: text("attachment_name"),
  status: text("status").notNull().default("new"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})
