import { Router } from "express";
import passport from "./passport.js";
import { env } from "../config/env.js";
import { userDb } from "../db/database.js";

const router = Router();

router.get("/discord", passport.authenticate("discord"));

router.get(
  "/discord/callback",
  (req, res, next) => {
    passport.authenticate("discord", (err: Error | null, user: Express.User | false, info: any) => {
      if (err) {
        // check if it's a whitelist error
        if (err.message?.includes("WHITELIST_ERROR")) {
          return res.redirect(`${env.baseUrl}/?error=whitelist&message=${encodeURIComponent(err.message.replace("WHITELIST_ERROR: ", ""))}`);
        }
        return res.redirect(`${env.baseUrl}/?error=auth_failed&message=${encodeURIComponent(err.message || "Authentication failed")}`);
      }
      if (!user) {
        return res.redirect(`${env.baseUrl}/?error=auth_failed&message=${encodeURIComponent(info?.message || "Authentication failed")}`);
      }
      req.logIn(user, (loginErr) => {
        if (loginErr) {
          return next(loginErr);
        }
        // save session before redirect to ensure cookie is set
        req.session.save((saveErr) => {
          if (saveErr) {
            return next(saveErr);
          }
          // explicitly set cookie to ensure it's sent (express-session might not send it on redirect)
          const cookieName = 'connect.sid'; // default express-session cookie name
          const cookieValue = req.sessionID;
          const cookieOpts: any = {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            maxAge: 30 * 24 * 60 * 60 * 1000,
            sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
          };
          if (process.env.NODE_ENV === "production") {
            cookieOpts.domain = ".ptr.gg";
          }
          res.cookie(cookieName, cookieValue, cookieOpts);
          // successful authentication, redirect to home
          return res.redirect(`${env.baseUrl}/`);
        });
      });
    })(req, res, next);
  }
);

router.get("/logout", (req, res, next) => {
  // logout can be called without auth (just clears session if exists)
  // but we check auth to prevent unnecessary processing
  if (req.isAuthenticated()) {
    req.logout((err) => {
      if (err) {
        return next(err);
      }
      res.redirect(`${env.baseUrl}/`);
    });
  } else {
    // not authenticated, just redirect
    res.redirect(`${env.baseUrl}/`);
  }
});

router.get("/me", (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  res.json(req.user);
});

router.patch("/me", (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const userId = (req.user as { id: string }).id;
  const userRow = userDb.getById(userId);
  if (!userRow) {
    return res.status(404).json({ error: "User not found" });
  }

  const { nickname } = req.body;
  let updatedRow;

  if (nickname === null || nickname === undefined || (typeof nickname === "string" && nickname.trim() === "")) {
    // Clear nickname (use Discord username)
    updatedRow = userDb.update(userId, { nickname: null });
  } else if (typeof nickname === "string") {
    const trimmed = nickname.trim();
    if (trimmed.length > 0 && trimmed.length <= 32) {
      updatedRow = userDb.update(userId, { nickname: trimmed });
    } else {
      return res.status(400).json({ error: "Invalid nickname. Must be 1-32 characters or empty to reset." });
    }
  } else {
    return res.status(400).json({ error: "Invalid nickname. Must be 1-32 characters or empty to reset." });
  }

  if (!updatedRow) {
    return res.status(500).json({ error: "Failed to update user" });
  }

  // convert to User interface format
  const user = {
    id: updatedRow.id,
    discordId: updatedRow.discord_id,
    username: updatedRow.username,
    discriminator: updatedRow.discriminator,
    avatar: updatedRow.avatar,
    nickname: updatedRow.nickname || undefined,
    email: updatedRow.email || undefined,
    isAdmin: updatedRow.is_admin === 1,
  };

  // update the session user
  Object.assign(req.user, user);

  return res.json(user);
});

export default router;

