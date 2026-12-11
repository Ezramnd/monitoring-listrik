import "dotenv/config";
import { pool } from "../config/database.js";
import type { RowDataPacket } from "mysql2";
import { createManagedUser, ensureAuthSchema } from "../services/authService.js";

async function main() {
  const username = process.env.AUTH_BOOTSTRAP_USERNAME ?? "";
  const displayName = process.env.AUTH_BOOTSTRAP_DISPLAY_NAME ?? "System Administrator";
  const password = process.env.AUTH_BOOTSTRAP_PASSWORD ?? "";

  if (!username || !password) {
    throw new Error(
      "Set AUTH_BOOTSTRAP_USERNAME dan AUTH_BOOTSTRAP_PASSWORD pada environment sebelum menjalankan bootstrap.",
    );
  }

  await ensureAuthSchema();
  const [rows] = await pool.query<(RowDataPacket & { total: number })[]>(
    "SELECT COUNT(*) AS total FROM ipsrs_users WHERE role = 'admin' AND is_active = 1",
  );
  if (Number(rows[0]?.total ?? 0) > 0) {
    throw new Error("Admin aktif sudah ada. Bootstrap awal hanya boleh dijalankan sekali.");
  }

  const id = await createManagedUser({
    username,
    displayName,
    password,
    role: "admin",
    createdBy: null,
  });

  console.log(`[AUTH] Bootstrap admin berhasil. User ID: ${id}; username: ${username.trim().toLowerCase()}`);
}

main()
  .catch((error) => {
    console.error("[AUTH] Bootstrap admin gagal:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
