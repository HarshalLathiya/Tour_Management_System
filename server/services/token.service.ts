import { createHash, randomBytes } from "crypto";
import jwt from "jsonwebtoken";
import type { TokenPayload, UserRow } from "../types";

const ACCESS_TOKEN_TTL = "1h";
const REFRESH_TOKEN_TTL = "7d";

const requireSecret = (name: "JWT_SECRET" | "JWT_REFRESH_SECRET"): string => {
  const secret = process.env[name];
  if (!secret || secret.length < 32) {
    throw new Error(`${name} must be set to at least 32 characters`);
  }
  return secret;
};

/** Fail at startup rather than on the first login. */
export const assertTokenConfig = (): void => {
  requireSecret("JWT_SECRET");
  requireSecret("JWT_REFRESH_SECRET");
};

export const issueTokens = (user: Pick<UserRow, "id" | "token_version">) => {
  const payload: TokenPayload = { id: user.id, tv: user.token_version };
  return {
    token: jwt.sign(payload, requireSecret("JWT_SECRET"), { expiresIn: ACCESS_TOKEN_TTL }),
    refreshToken: jwt.sign(payload, requireSecret("JWT_REFRESH_SECRET"), {
      expiresIn: REFRESH_TOKEN_TTL,
    }),
  };
};

const verify = (token: string, secret: string): TokenPayload | null => {
  try {
    return jwt.verify(token, secret, { algorithms: ["HS256"] }) as TokenPayload;
  } catch {
    return null;
  }
};

export const verifyAccessToken = (token: string) => verify(token, requireSecret("JWT_SECRET"));
export const verifyRefreshToken = (token: string) =>
  verify(token, requireSecret("JWT_REFRESH_SECRET"));

/** Only the hash is stored, so a database leak does not expose usable reset links. */
export const hashResetToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

export const createResetToken = (): string => randomBytes(32).toString("hex");
