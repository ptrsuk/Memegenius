import dotenv from "dotenv";

dotenv.config();

const numberFromEnv = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: numberFromEnv(process.env.PORT, 4000),
  corsOrigin: process.env.CORS_ORIGIN?.split(",").map((origin) => origin.trim()) ?? ["http://localhost:3000"],
  discordClientId: process.env.DISCORD_CLIENT_ID ?? "",
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",
  sessionSecret: process.env.SESSION_SECRET ?? "change-me-in-production-use-random-string",
  baseUrl: process.env.BASE_URL ?? "http://localhost:3000",
  serverUrl: process.env.SERVER_URL ?? `http://localhost:${numberFromEnv(process.env.PORT, 4000)}`,
  whitelistEnabled: process.env.WHITELIST_ENABLED === "true",
  whitelistDiscordIds: process.env.WHITELIST_DISCORD_IDS?.split(",").map((id) => id.trim()).filter(Boolean) ?? [],
  adminDiscordIds: process.env.ADMIN_DISCORD_IDS?.split(",").map((id) => id.trim()).filter(Boolean) ?? [],
  creatorDiscordIds: process.env.CREATOR_DISCORD_IDS?.split(",").map((id) => id.trim()).filter(Boolean) ?? [],
  databasePath: process.env.DATABASE_PATH ?? "./data/memegenius.db",
  uploadsPath: process.env.UPLOADS_PATH ?? "./uploads",
};