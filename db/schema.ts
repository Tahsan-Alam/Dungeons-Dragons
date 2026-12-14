import { sqliteTable, text, integer, index, check } from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';
export const aiAccessSessions = sqliteTable('ai_access_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  passwordVersion: text('password_version').notNull(),
  enabled: integer('enabled').notNull().default(1),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('ai_access_expiry_idx').on(table.expiresAt)]);
export const aiLedger = sqliteTable('ai_ledger', {
  id: integer('id').primaryKey(),
  revision: integer('revision').notNull(),
  payload: text('payload').notNull(),
},table=>[check('ai_ledger_singleton',sql`${table.id} = 1`)]);

// The revision is an internal compare-and-swap counter, separate from the
// visible game version. Presence updates therefore cannot overwrite a turn.
export const rooms = sqliteTable('rooms', {
  code: text('code').primaryKey(),
  revision: integer('revision').notNull(),
  payload: text('payload').notNull(),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('rooms_expiry_idx').on(table.expiresAt)]);

export const roomRateLimits = sqliteTable('room_rate_limits', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('room_rate_limits_expiry_idx').on(table.expiresAt)]);

export const sfxAssets = sqliteTable('sfx_assets', {
 id:text('id').primaryKey(),
 payload:text('payload').notNull(),
 pollAfter:integer('poll_after').notNull().default(0),
});
export const sfxPacks = sqliteTable('sfx_packs', {
 id:text('id').primaryKey(),
 payload:text('payload').notNull(),
});

// Immutable painted portraits, referred to by saves, rooms and replays.
export const paintedImages = sqliteTable('painted_images', {
  id: text('id').primaryKey(),
  contentType: text('content_type').notNull(),
  bytes: text('bytes').notNull(),
  createdAt: integer('created_at').notNull(),
});

/** World art painted for some world and kept for reuse (server/world-art.ts). The picture itself is in painted_images. */
export const worldAssets = sqliteTable('world_assets', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  tags: text('tags').notNull(),
  personality: text('personality'),
  subject: text('subject').notNull(),
  status: text('status').notNull(),
  createdAt: integer('created_at').notNull(),
  matchKey: text('match_key'),
  useCount: integer('use_count').notNull().default(0),
  lastUsed: integer('last_used').notNull().default(0),
}, table => [index('world_assets_kind_status').on(table.kind, table.status),
  index('world_assets_lookup').on(table.matchKey, table.status, table.lastUsed),
  index('world_assets_recent').on(table.status, table.lastUsed)]);

// A short lease coordinates matching work across Workers. No prompts or player IDs.
export const worldPaintJobs = sqliteTable('world_paint_jobs', {
  fingerprint: text('fingerprint').primaryKey(),
  owner: text('owner').notNull(),
  imageId: text('image_id'),
  expiresAt: integer('expires_at').notNull(),
}, table => [index('world_paint_expiry').on(table.expiresAt)]);
