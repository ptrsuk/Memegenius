import { Router } from "express";
import { userDb, whitelistDb } from "../db/database.js";

const router = Router();

// middleware to check if user is admin
const requireAdmin = (req: any, res: any, next: any) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const userRow = userDb.getById((req.user as { id: string }).id);
  if (!userRow || userRow.is_admin !== 1) {
    return res.status(403).json({ error: "Admin access required" });
  }

  next();
};

// get all users
router.get("/users", requireAdmin, (_req, res) => {
  const allUsers = userDb.getAll().map((row) => ({
    id: row.id,
    discordId: row.discord_id,
    username: row.username,
    discriminator: row.discriminator,
    avatar: row.avatar,
    nickname: row.nickname || undefined,
    email: row.email || undefined,
    isAdmin: row.is_admin === 1,
    isCreator: row.is_creator === 1,
    displayName: row.nickname || row.username,
  }));

  res.json({ users: allUsers });
});

// update user creator status
router.patch("/users/:userId/creator", requireAdmin, (req, res) => {
  const { userId } = req.params;
  const { isCreator } = req.body;

  if (typeof isCreator !== "boolean") {
    return res.status(400).json({ error: "isCreator must be a boolean" });
  }

  const userRow = userDb.getById(userId);
  if (!userRow) {
    return res.status(404).json({ error: "User not found" });
  }

  const updated = userDb.update(userId, { isCreator });
  if (!updated) {
    return res.status(500).json({ error: "Failed to update user" });
  }

  res.json({
    id: updated.id,
    discordId: updated.discord_id,
    username: updated.username,
    discriminator: updated.discriminator,
    avatar: updated.avatar,
    nickname: updated.nickname || undefined,
    email: updated.email || undefined,
    isAdmin: updated.is_admin === 1,
    isCreator: updated.is_creator === 1,
    displayName: updated.nickname || updated.username,
  });
});

// get whitelist
router.get("/whitelist", requireAdmin, (_req, res) => {
  const whitelistRows = whitelistDb.getAll();
  const whitelistWithUsers = whitelistRows.map((row) => {
    const userRow = userDb.getByDiscordId(row.discord_id);
    return {
      discordId: row.discord_id,
      username: userRow?.username,
      discriminator: userRow?.discriminator,
      avatar: userRow?.avatar,
      nickname: userRow?.nickname || undefined,
      displayName: userRow?.nickname || userRow?.username || null,
      hasLoggedIn: !!userRow,
    };
  });

  res.json({ whitelist: whitelistWithUsers });
});

// add to whitelist
router.post("/whitelist", requireAdmin, (req, res) => {
  const { discordId } = req.body;

  if (typeof discordId !== "string" || !discordId.trim()) {
    return res.status(400).json({ error: "Invalid Discord ID" });
  }

  const trimmedId = discordId.trim();

  try {
    whitelistDb.add(trimmedId);
  } catch (error: any) {
    if (error.message?.includes("already whitelisted")) {
      return res.status(400).json({ error: "User is already whitelisted" });
    }
    throw error;
  }

  // find user if they've logged in
  const userRow = userDb.getByDiscordId(trimmedId);

  res.json({
    discordId: trimmedId,
    username: userRow?.username,
    discriminator: userRow?.discriminator,
    avatar: userRow?.avatar,
    nickname: userRow?.nickname || undefined,
    displayName: userRow?.nickname || userRow?.username || null,
    hasLoggedIn: !!userRow,
  });
});

// remove from whitelist
router.delete("/whitelist/:discordId", requireAdmin, (req, res) => {
  const { discordId } = req.params;

  const removed = whitelistDb.remove(discordId);
  if (!removed) {
    return res.status(404).json({ error: "User not found in whitelist" });
  }

  res.json({ success: true });
});

export default router;

