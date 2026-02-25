import Database from "better-sqlite3";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { mkdirSync } from "fs";
import { env } from "../config/env.js";
import { logger } from "../logger.js";

/**
 * security note: all sql queries in this file use prepared statements with parameter placeholders (?).
 * this prevents sql injection attacks. never use string concatenation or template literals with user input
 * when constructing sql queries. always use prepared statements with bound parameters.
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ensure data directory exists
const dbPath = env.databasePath.startsWith("/") || env.databasePath.match(/^[A-Z]:/i)
  ? env.databasePath
  : join(process.cwd(), env.databasePath);

const dbDir = dirname(dbPath);
try {
  mkdirSync(dbDir, { recursive: true });
} catch (error) {
  // directory might already exist, that's fine
}

const db = new Database(dbPath);
db.pragma("journal_mode = WAL"); // enable write-ahead logging for better concurrency

// enable foreign keys
db.pragma("foreign_keys = ON");

// create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    discord_id TEXT UNIQUE NOT NULL,
    username TEXT NOT NULL,
    discriminator TEXT NOT NULL,
    avatar TEXT,
    nickname TEXT,
    email TEXT,
    is_admin INTEGER NOT NULL DEFAULT 0,
    is_creator INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
`);

// migration: add is_creator column if it doesn't exist
try {
  const tableInfo = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  const hasCreatorColumn = tableInfo.some((col) => col.name === "is_creator");
  if (!hasCreatorColumn) {
    db.exec("ALTER TABLE users ADD COLUMN is_creator INTEGER NOT NULL DEFAULT 0");
    logger.info("Added is_creator column to users table");
  }
} catch (error) {
  logger.error("Error checking/migrating is_creator column", { error });
}

// continue with other tables
db.exec(`

  CREATE TABLE IF NOT EXISTS whitelist (
    discord_id TEXT PRIMARY KEY,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS packs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS meme_templates (
    id TEXT PRIMARY KEY,
    pack_id TEXT NOT NULL,
    name TEXT,
    image_path TEXT NOT NULL,
    image_width INTEGER NOT NULL,
    image_height INTEGER NOT NULL,
    caption_count INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (pack_id) REFERENCES packs(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS caption_boxes (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    width REAL NOT NULL,
    height REAL NOT NULL,
    order_index INTEGER NOT NULL,
    shape TEXT DEFAULT 'rectangle',
    max_chars INTEGER DEFAULT 80,
    text_color TEXT NOT NULL DEFAULT 'white',
    FOREIGN KEY (template_id) REFERENCES meme_templates(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_users_discord_id ON users(discord_id);
  CREATE INDEX IF NOT EXISTS idx_users_is_admin ON users(is_admin);
  CREATE INDEX IF NOT EXISTS idx_users_is_creator ON users(is_creator);
  CREATE INDEX IF NOT EXISTS idx_packs_created_by ON packs(created_by);
  CREATE INDEX IF NOT EXISTS idx_templates_pack_id ON meme_templates(pack_id);
  CREATE INDEX IF NOT EXISTS idx_caption_boxes_template_id ON caption_boxes(template_id);
`);

// migration: add shape column to caption_boxes if it doesn't exist
try {
  const tableInfo = db.prepare("PRAGMA table_info(caption_boxes)").all() as Array<{ name: string }>;
  const hasShapeColumn = tableInfo.some((col) => col.name === "shape");
  if (!hasShapeColumn) {
    db.exec("ALTER TABLE caption_boxes ADD COLUMN shape TEXT DEFAULT 'rectangle'");
    logger.info("Added shape column to caption_boxes table");
  }
} catch (error) {
  logger.error("Error checking/migrating shape column", { error });
}

// migration: add max_chars column to caption_boxes if it doesn't exist
try {
  const tableInfo = db.prepare("PRAGMA table_info(caption_boxes)").all() as Array<{ name: string }>;
  const hasMaxCharsColumn = tableInfo.some((col) => col.name === "max_chars");
  if (!hasMaxCharsColumn) {
    db.exec("ALTER TABLE caption_boxes ADD COLUMN max_chars INTEGER DEFAULT 80");
    logger.info("Added max_chars column to caption_boxes table");
  }
} catch (error) {
  logger.error("Error checking/migrating max_chars column", { error });
}

// migration: add text_color column to caption_boxes if it doesn't exist
try {
  const tableInfo = db.prepare("PRAGMA table_info(caption_boxes)").all() as Array<{ name: string }>;
  const hasTextColorColumn = tableInfo.some((col) => col.name === "text_color");
  if (!hasTextColorColumn) {
    db.exec("ALTER TABLE caption_boxes ADD COLUMN text_color TEXT NOT NULL DEFAULT 'white'");
    logger.info("Added text_color column to caption_boxes table");
  }
} catch (error) {
  logger.error("Error checking/migrating text_color column", { error });
}

// migration: add name column to meme_templates if it doesn't exist
try {
  const tableInfo = db.prepare("PRAGMA table_info(meme_templates)").all() as Array<{ name: string }>;
  const hasNameColumn = tableInfo.some((col) => col.name === "name");
  if (!hasNameColumn) {
    db.exec("ALTER TABLE meme_templates ADD COLUMN name TEXT");
    logger.info("Added name column to meme_templates table");
  }
} catch (error) {
  logger.error("Error checking/migrating name column", { error });
}

// prepared statements for users
const getUserById = db.prepare("SELECT * FROM users WHERE id = ?");
const getUserByDiscordId = db.prepare("SELECT * FROM users WHERE discord_id = ?");
const getAllUsers = db.prepare("SELECT * FROM users ORDER BY created_at DESC");
const createUser = db.prepare(`
  INSERT INTO users (id, discord_id, username, discriminator, avatar, nickname, email, is_admin, is_creator, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const updateUser = db.prepare(`
  UPDATE users 
  SET username = ?, discriminator = ?, avatar = ?, nickname = ?, email = ?, is_admin = ?, is_creator = ?, updated_at = ?
  WHERE id = ?
`);

// prepared statements for whitelist
const getWhitelist = db.prepare("SELECT * FROM whitelist ORDER BY created_at DESC");
const isWhitelisted = db.prepare("SELECT 1 FROM whitelist WHERE discord_id = ?");
const addToWhitelist = db.prepare("INSERT INTO whitelist (discord_id, created_at) VALUES (?, ?)");
const removeFromWhitelist = db.prepare("DELETE FROM whitelist WHERE discord_id = ?");

export interface UserRow {
  id: string;
  discord_id: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  nickname: string | null;
  email: string | null;
  is_admin: number; // sqlite stores booleans as integers
  is_creator: number; // sqlite stores booleans as integers
  created_at: number;
  updated_at: number;
}

export interface PackRow {
  id: string;
  name: string;
  created_by: string;
  created_at: number;
  updated_at: number;
}

export interface MemeTemplateRow {
  id: string;
  pack_id: string;
  name: string | null;
  image_path: string;
  image_width: number;
  image_height: number;
  caption_count: number;
  created_at: number;
  updated_at: number;
}

export interface CaptionBoxRow {
  id: string;
  template_id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  order_index: number;
  shape: string;
  max_chars: number;
  text_color: string;
}

export interface WhitelistRow {
  discord_id: string;
  created_at: number;
}

export const userDb = {
  getById: (id: string): UserRow | undefined => {
    return getUserById.get(id) as UserRow | undefined;
  },

  getByDiscordId: (discordId: string): UserRow | undefined => {
    return getUserByDiscordId.get(discordId) as UserRow | undefined;
  },

  getAll: (): UserRow[] => {
    return getAllUsers.all() as UserRow[];
  },

  create: (user: {
    id: string;
    discordId: string;
    username: string;
    discriminator: string;
    avatar: string | null;
    nickname?: string;
    email?: string | null;
    isAdmin: boolean;
    isCreator: boolean;
  }): UserRow => {
    const now = Date.now();
    createUser.run(
      user.id,
      user.discordId,
      user.username,
      user.discriminator,
      user.avatar,
      user.nickname || null,
      user.email || null,
      user.isAdmin ? 1 : 0,
      user.isCreator ? 1 : 0,
      now,
      now
    );
    return userDb.getById(user.id)!;
  },

  update: (id: string, updates: {
    username?: string;
    discriminator?: string;
    avatar?: string | null;
    nickname?: string | null;
    email?: string | null;
    isAdmin?: boolean;
    isCreator?: boolean;
  }): UserRow | undefined => {
    const existing = userDb.getById(id);
    if (!existing) return undefined;

    const now = Date.now();
    updateUser.run(
      updates.username ?? existing.username,
      updates.discriminator ?? existing.discriminator,
      updates.avatar ?? existing.avatar,
      updates.nickname ?? existing.nickname,
      updates.email ?? existing.email,
      updates.isAdmin !== undefined ? (updates.isAdmin ? 1 : 0) : existing.is_admin,
      updates.isCreator !== undefined ? (updates.isCreator ? 1 : 0) : existing.is_creator,
      now,
      id
    );
    return userDb.getById(id);
  },
};

export const whitelistDb = {
  getAll: (): WhitelistRow[] => {
    return getWhitelist.all() as WhitelistRow[];
  },

  isWhitelisted: (discordId: string): boolean => {
    return isWhitelisted.get(discordId) !== undefined;
  },

  add: (discordId: string): void => {
    const now = Date.now();
    try {
      addToWhitelist.run(discordId, now);
    } catch (error: any) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
        throw new Error("User is already whitelisted");
      }
      throw error;
    }
  },

  remove: (discordId: string): boolean => {
    const result = removeFromWhitelist.run(discordId);
    return result.changes > 0;
  },
};

// prepared statements for packs
const getAllPacks = db.prepare("SELECT * FROM packs ORDER BY created_at DESC");
const getPackById = db.prepare("SELECT * FROM packs WHERE id = ?");
const getPacksByCreator = db.prepare("SELECT * FROM packs WHERE created_by = ? ORDER BY created_at DESC");
const createPack = db.prepare(`
  INSERT INTO packs (id, name, created_by, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?)
`);
const updatePack = db.prepare(`
  UPDATE packs SET name = ?, updated_at = ? WHERE id = ?
`);
const deletePack = db.prepare("DELETE FROM packs WHERE id = ?");

// prepared statements for meme templates
const getTemplatesByPack = db.prepare("SELECT * FROM meme_templates WHERE pack_id = ? ORDER BY created_at ASC");
const getTemplateById = db.prepare("SELECT * FROM meme_templates WHERE id = ?");
const createTemplate = db.prepare(`
  INSERT INTO meme_templates (id, pack_id, name, image_path, image_width, image_height, caption_count, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const updateTemplate = db.prepare(`
  UPDATE meme_templates 
  SET name = ?, image_path = ?, image_width = ?, image_height = ?, caption_count = ?, updated_at = ?
  WHERE id = ?
`);
const deleteTemplate = db.prepare("DELETE FROM meme_templates WHERE id = ?");

// prepared statements for caption boxes
const getCaptionBoxesByTemplate = db.prepare("SELECT * FROM caption_boxes WHERE template_id = ? ORDER BY order_index ASC");
const createCaptionBox = db.prepare(`
  INSERT INTO caption_boxes (id, template_id, x, y, width, height, order_index, shape, max_chars, text_color)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const deleteCaptionBoxesByTemplate = db.prepare("DELETE FROM caption_boxes WHERE template_id = ?");

export const packDb = {
  getAll: (): PackRow[] => {
    return getAllPacks.all() as PackRow[];
  },

  getById: (id: string): PackRow | undefined => {
    return getPackById.get(id) as PackRow | undefined;
  },

  getByCreator: (userId: string): PackRow[] => {
    return getPacksByCreator.all(userId) as PackRow[];
  },

  create: (pack: { id: string; name: string; createdBy: string }): PackRow => {
    const now = Date.now();
    createPack.run(pack.id, pack.name, pack.createdBy, now, now);
    return packDb.getById(pack.id)!;
  },

  update: (id: string, name: string): PackRow | undefined => {
    const now = Date.now();
    updatePack.run(name, now, id);
    return packDb.getById(id);
  },

  delete: (id: string): boolean => {
    const result = deletePack.run(id);
    return result.changes > 0;
  },
};

export const templateDb = {
  getByPack: (packId: string): MemeTemplateRow[] => {
    return getTemplatesByPack.all(packId) as MemeTemplateRow[];
  },

  getById: (id: string): MemeTemplateRow | undefined => {
    return getTemplateById.get(id) as MemeTemplateRow | undefined;
  },

  create: (template: {
    id: string;
    packId: string;
    name?: string | null;
    imagePath: string;
    imageWidth: number;
    imageHeight: number;
    captionCount: number;
  }): MemeTemplateRow => {
    const now = Date.now();
    createTemplate.run(
      template.id,
      template.packId,
      template.name || null,
      template.imagePath,
      template.imageWidth,
      template.imageHeight,
      template.captionCount,
      now,
      now
    );
    return templateDb.getById(template.id)!;
  },

  update: (id: string, updates: {
    name?: string | null;
    imagePath?: string;
    imageWidth?: number;
    imageHeight?: number;
    captionCount?: number;
  }): MemeTemplateRow | undefined => {
    const existing = templateDb.getById(id);
    if (!existing) return undefined;

    const now = Date.now();
    updateTemplate.run(
      updates.name !== undefined ? updates.name : existing.name,
      updates.imagePath ?? existing.image_path,
      updates.imageWidth ?? existing.image_width,
      updates.imageHeight ?? existing.image_height,
      updates.captionCount ?? existing.caption_count,
      now,
      id
    );
    return templateDb.getById(id);
  },

  delete: (id: string): boolean => {
    const result = deleteTemplate.run(id);
    return result.changes > 0;
  },
};

export const captionBoxDb = {
  getByTemplate: (templateId: string): CaptionBoxRow[] => {
    return getCaptionBoxesByTemplate.all(templateId) as CaptionBoxRow[];
  },

  create: (box: {
    id: string;
    templateId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    orderIndex: number;
    shape?: string;
    maxChars?: number;
    textColor?: string;
  }): CaptionBoxRow => {
    createCaptionBox.run(
      box.id,
      box.templateId,
      box.x,
      box.y,
      box.width,
      box.height,
      box.orderIndex,
      box.shape || "rectangle",
      box.maxChars ?? 80,
      box.textColor === "black" ? "black" : "white"
    );
    return captionBoxDb.getByTemplate(box.templateId).find((b) => b.id === box.id)!;
  },

  deleteByTemplate: (templateId: string): void => {
    deleteCaptionBoxesByTemplate.run(templateId);
  },
};

// initialize whitelist from environment variable on first run
const initializeWhitelist = () => {
  const existing = whitelistDb.getAll();
  const existingIds = new Set(existing.map((row) => row.discord_id));

  // add any IDs from env that aren't already in the database
  for (const discordId of env.whitelistDiscordIds) {
    if (!existingIds.has(discordId)) {
      try {
        whitelistDb.add(discordId);
        logger.info("Added Discord ID to whitelist from env", { discordId });
      } catch (error) {
        // already exists, skip
      }
    }
  }
};

// run initialization
initializeWhitelist();

logger.info("Database initialized", { path: dbPath });
