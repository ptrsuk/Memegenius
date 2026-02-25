import passport from "passport";
import { Strategy as DiscordStrategy } from "passport-discord";
import { v4 as uuid } from "uuid";
import { env } from "../config/env.js";
import { userDb, whitelistDb } from "../db/database.js";

export interface DiscordProfile {
  id: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  email?: string;
}

export interface User {
  id: string;
  discordId: string;
  username: string;
  discriminator: string;
  avatar: string | null;
  nickname?: string;
  email?: string;
  isAdmin: boolean;
  isCreator: boolean;
}

// convert database row to user interface
const rowToUser = (row: any): User => ({
  id: row.id,
  discordId: row.discord_id,
  username: row.username,
  discriminator: row.discriminator,
  avatar: row.avatar,
  nickname: row.nickname || undefined,
  email: row.email || undefined,
  isAdmin: row.is_admin === 1,
  isCreator: row.is_creator === 1,
});

passport.serializeUser((user: Express.User, done) => {
  done(null, (user as User).id);
});

passport.deserializeUser((id: string, done) => {
  const row = userDb.getById(id);
  if (row) {
    done(null, rowToUser(row));
  } else {
    done(null, null);
  }
});

passport.use(
  new DiscordStrategy(
    {
      clientID: env.discordClientId,
      clientSecret: env.discordClientSecret,
      callbackURL: `${env.serverUrl}/api/auth/discord/callback`,
      scope: ["identify", "email"],
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const discordProfile = profile as unknown as DiscordProfile;
        const discordId = discordProfile.id;

        // Check whitelist if enabled
        if (env.whitelistEnabled) {
          if (!whitelistDb.isWhitelisted(discordId)) {
            return done(new Error("WHITELIST_ERROR: Your Discord account is not whitelisted. Contact the administrator."), undefined);
          }
        }

        // Check if user is admin or creator
        const isAdmin = env.adminDiscordIds.includes(discordId);
        const isCreator = env.creatorDiscordIds.includes(discordId);

        // Find existing user by Discord ID
        let userRow = userDb.getByDiscordId(discordId);

        const normalizedEmail = discordProfile.email ?? null;

        if (userRow) {
          // Update existing user info
          userRow = userDb.update(userRow.id, {
            username: discordProfile.username,
            discriminator: discordProfile.discriminator,
            avatar: discordProfile.avatar,
            email: normalizedEmail,
            isAdmin,
            isCreator,
          })!;
        } else {
          // Create new user
          const userId = `user_${Date.now()}_${uuid()}`;
          userRow = userDb.create({
            id: userId,
            discordId,
            username: discordProfile.username,
            discriminator: discordProfile.discriminator,
            avatar: discordProfile.avatar,
            email: normalizedEmail,
            isAdmin,
            isCreator,
          });
        }

        return done(null, rowToUser(userRow));
      } catch (error) {
        return done(error as Error, undefined);
      }
    }
  )
);

export default passport;

