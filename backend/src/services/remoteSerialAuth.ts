import {
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import { env } from "../config/env.js";

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;


// ==========================================================
// VERIFY ACCESS PASSWORD
// ==========================================================

export function verifyRemoteSerialPasscode(
  passcode: string
): boolean {

  const expected = env.remoteSerialAccessKey;

  if (!expected || !passcode) {
    return false;
  }

  const actualBuffer = Buffer.from(passcode);
  const expectedBuffer = Buffer.from(expected);

  if (
    actualBuffer.length !== expectedBuffer.length
  ) {
    return false;
  }

  return timingSafeEqual(
    actualBuffer,
    expectedBuffer
  );
}


// ==========================================================
// CREATE ACCESS TOKEN
// ==========================================================

export function createRemoteSerialToken(): string {

  const secret = env.remoteSerialTokenSecret;

  if (secret.length < 32) {

    throw new Error(
      "REMOTE_SERIAL_TOKEN_SECRET must contain at least 32 characters"
    );

  }

  const payload = Buffer.from(
    JSON.stringify({
      exp: Date.now() + TOKEN_TTL_MS,
    })
  ).toString("base64url");

  const signature = createHmac(
    "sha256",
    secret
  )
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}


// ==========================================================
// GET TOKEN EXPIRATION
// ==========================================================

export function getRemoteSerialTokenExpiry(
  token: unknown
): number | null {

  if (typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");

  if (parts.length !== 2) {
    return null;
  }

  const [payload, providedSignature] = parts;

  const expectedSignature = createHmac(
    "sha256",
    env.remoteSerialTokenSecret
  )
    .update(payload)
    .digest("base64url");

  const provided = Buffer.from(
    providedSignature
  );

  const expected = Buffer.from(
    expectedSignature
  );

  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return null;
  }

  try {

    const decoded = JSON.parse(
      Buffer.from(
        payload,
        "base64url"
      ).toString("utf8")
    ) as { exp?: unknown };

    if (
      typeof decoded.exp !== "number" ||
      !Number.isFinite(decoded.exp)
    ) {
      return null;
    }

    return decoded.exp;

  } catch {

    return null;

  }
}


// ==========================================================
// VERIFY ACCESS TOKEN
// ==========================================================

export function verifyRemoteSerialToken(
  token: unknown
): boolean {

  const expiry = getRemoteSerialTokenExpiry(token);

  return (
    expiry !== null &&
    expiry > Date.now()
  );
}