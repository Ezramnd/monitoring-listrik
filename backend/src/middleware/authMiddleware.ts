import { timingSafeEqual } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import { env } from "../config/env.js";
import { getUserForSession, type AuthUser } from "../services/authService.js";

export function readCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

export function authCookieOptions() {
  return {
    httpOnly: true,
    secure: env.authCookieSecure || env.authCookieSameSite === "none",
    sameSite: env.authCookieSameSite,
    path: "/",
    maxAge: env.authSessionHours * 60 * 60 * 1000,
  } as const;
}

export function csrfCookieOptions() {
  return {
    httpOnly: false,
    secure: env.authCookieSecure || env.authCookieSameSite === "none",
    sameSite: env.authCookieSameSite,
    path: "/",
    maxAge: env.authSessionHours * 60 * 60 * 1000,
  } as const;
}

export function getRequestSessionToken(req: Request): string | null {
  return readCookie(req.headers.cookie, env.authSessionCookieName);
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const token = getRequestSessionToken(req);
    if (!token) {
      res.status(401).json({ message: "Login diperlukan." });
      return;
    }

    const user = await getUserForSession(token);
    if (!user) {
      clearAuthCookie(res);
      res.status(401).json({ message: "Sesi tidak valid atau telah berakhir. Silakan login kembali." });
      return;
    }

    res.locals.authUser = user;
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(...roles: AuthUser["role"][]): RequestHandler {
  return (req, res, next) => {
    const user = res.locals.authUser as AuthUser | undefined;
    if (!user) {
      res.status(401).json({ message: "Login diperlukan." });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({ message: "Anda tidak memiliki hak akses untuk tindakan ini." });
      return;
    }
    next();
  };
}

export const requireCsrf: RequestHandler = (req, res, next) => {
  const origin = req.get("origin");
  let originMatches = false;
  try {
    originMatches = Boolean(origin) && new URL(origin as string).origin === new URL(env.frontendUrl).origin;
  } catch {
    originMatches = false;
  }

  if (!originMatches) {
    res.status(403).json({ message: "Permintaan ditolak: origin tidak diizinkan." });
    return;
  }

  const cookieToken = readCookie(req.headers.cookie, env.authCsrfCookieName);
  const headerToken = req.get("x-csrf-token") ?? "";
  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    res.status(403).json({ message: "Token CSRF tidak valid. Muat ulang halaman dan coba kembali." });
    return;
  }

  next();
};

export function setCsrfCookie(res: Response, token: string): void {
  res.cookie(env.authCsrfCookieName, token, csrfCookieOptions());
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(env.authSessionCookieName, {
    httpOnly: true,
    secure: env.authCookieSecure || env.authCookieSameSite === "none",
    sameSite: env.authCookieSameSite,
    path: "/",
  });
}
