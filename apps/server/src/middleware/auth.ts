import { Request, Response, NextFunction } from "express";
import { userDb } from "../db/database.js";

// middleware to require authentication
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ error: "Authentication required" });
  }

  // verify user still exists in database
  const userRow = userDb.getById((req.user as { id: string }).id);
  if (!userRow) {
    req.logout(() => {
      return res.status(401).json({ error: "User not found" });
    });
    return;
  }

  next();
};

