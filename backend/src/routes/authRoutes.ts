import { randomBytes } from "node:crypto";
import { Router } from "express";
import { env } from "../config/env.js";
import {
  createSession,
  findUserByUsername,
  getUserForSession,
  revokeSession,
  verifyPassword,
} from "../services/authService.js";
import {
  authCookieOptions,
  clearAuthCookie,
  getRequestSessionToken,
  readCookie,
  requireAuth,
  requireCsrf,
  setCsrfCookie,
} from "../middleware/authMiddleware.js";

const router = Router();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

router.get("/csrf", (req, res) => {
  const existing = readCookie(req.headers.cookie, env.authCsrfCookieName);
  const token = existing && /^[a-f0-9]{64}$/.test(existing)
    ? existing
    : randomBytes(32).toString("hex");
  setCsrfCookie(res, token);
  res.setHeader("Cache-Control", "no-store");
  res.json({ csrfToken: token });
});

router.get("/me", async (req, res, next) => {
  try {
    const token = getRequestSessionToken(req);
    if (!token) {
      res.setHeader("Cache-Control", "no-store");
      res.json({ user: null });
      return;
    }
    const user = await getUserForSession(token);
    if (!user) clearAuthCookie(res);
    res.setHeader("Cache-Control", "no-store");
    res.json({ user });
  } catch (error) {
    next(error);
  }
});

router.post("/login", requireCsrf, async (req, res) => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  if (loginAttempts.size > 1000) {
    for (const [attemptIp, entry] of loginAttempts) {
      if (now >= entry.resetAt) loginAttempts.delete(attemptIp);
    }
  }
  let attempt = loginAttempts.get(ip);
  if (!attempt || now >= attempt.resetAt) {
    attempt = { count: 0, resetAt: now + LOGIN_WINDOW_MS };
  }

  if (attempt.count >= MAX_LOGIN_ATTEMPTS) {
    res.setHeader("Retry-After", String(Math.max(1, Math.ceil((attempt.resetAt - now) / 1000))));
    res.status(429).json({ message: "Terlalu banyak percobaan login. Coba lagi dalam 15 menit." });
    return;
  }

  const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!username || !password || username.length > 32 || password.length > 128) {
    attempt.count += 1;
    loginAttempts.set(ip, attempt);
    res.status(401).json({ message: "Username atau password tidak valid." });
    return;
  }

  try {
    const userRecord = await findUserByUsername(username);
    const passwordValid = userRecord
      ? await verifyPassword(password, userRecord.passwordHash)
      : false;

    if (!userRecord || !userRecord.isActive || !passwordValid) {
      attempt.count += 1;
      loginAttempts.set(ip, attempt);
      res.status(401).json({ message: "Username atau password tidak valid." });
      return;
    }

    loginAttempts.delete(ip);
    const oldToken = getRequestSessionToken(req);
    if (oldToken) await revokeSession(oldToken);

    const token = await createSession(userRecord.id, env.authSessionHours);
    res.cookie(env.authSessionCookieName, token, authCookieOptions());
    res.setHeader("Cache-Control", "no-store");
    res.json({
      user: {
        id: userRecord.id,
        username: userRecord.username,
        displayName: userRecord.displayName,
        role: userRecord.role,
      },
      expiresInSeconds: env.authSessionHours * 60 * 60,
    });
  } catch (error) {
    console.error("[AUTH] Login failed:", error);
    res.status(500).json({ message: "Login gagal diproses." });
  }
});

router.post("/logout", requireAuth, requireCsrf, async (req, res) => {
  const token = getRequestSessionToken(req);
  if (token) await revokeSession(token);
  clearAuthCookie(res);
  res.setHeader("Cache-Control", "no-store");
  res.json({ message: "Logout berhasil." });
});

export default router;
