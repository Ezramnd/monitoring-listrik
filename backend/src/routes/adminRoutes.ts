import { Router } from "express";
import {
  createManagedUser,
  deleteManagedUser,
  isUserRole,
  listManagedUsers,
  updateManagedUser,
} from "../services/authService.js";
import { requireAuth, requireCsrf, requireRole } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/users", requireAuth, requireRole("admin"), async (_req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    res.json({ users: await listManagedUsers() });
  } catch (error) {
    console.error("[AUTH] Failed to list users:", error);
    res.status(500).json({ message: "Gagal mengambil daftar akun." });
  }
});

router.post("/users", requireAuth, requireCsrf, requireRole("admin"), async (req, res) => {
  try {
    const { username, displayName, password, role } = req.body ?? {};
    if (
      typeof username !== "string" ||
      typeof displayName !== "string" ||
      typeof password !== "string" ||
      !isUserRole(role)
    ) {
      res.status(400).json({ message: "Data akun tidak lengkap atau role tidak valid." });
      return;
    }

    const actor = res.locals.authUser as { id: number };
    const id = await createManagedUser({ username, displayName, password, role, createdBy: actor.id });
    res.status(201).json({ message: "Akun berhasil dibuat.", id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal membuat akun.";
    const duplicate = typeof error === "object" && error !== null && "code" in error && error.code === "ER_DUP_ENTRY";
    res.status(duplicate ? 409 : 400).json({ message: duplicate ? "Username sudah digunakan." : message });
  }
});

router.patch("/users/:id", requireAuth, requireCsrf, requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ message: "ID akun tidak valid." });
      return;
    }

    const body = req.body ?? {};
    const patch: {
      id: number;
      actorId: number;
      username?: string;
      displayName?: string;
      password?: string;
      role?: "admin" | "technician";
      isActive?: boolean;
    } = {
      id,
      actorId: (res.locals.authUser as { id: number }).id,
    };

    if (body.username !== undefined) {
      if (typeof body.username !== "string") throw new Error("Username tidak valid.");
      patch.username = body.username;
    }
    if (body.displayName !== undefined) {
      if (typeof body.displayName !== "string") throw new Error("Nama tampilan tidak valid.");
      patch.displayName = body.displayName;
    }
    if (body.password !== undefined) {
      if (typeof body.password !== "string") throw new Error("Password tidak valid.");
      patch.password = body.password;
    }
    if (body.role !== undefined) {
      if (!isUserRole(body.role)) throw new Error("Role tidak valid.");
      patch.role = body.role;
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") throw new Error("Status akun tidak valid.");
      patch.isActive = body.isActive;
    }

    await updateManagedUser(patch);
    res.json({ message: "Akun berhasil diperbarui." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui akun.";
    const duplicate = typeof error === "object" && error !== null && "code" in error && error.code === "ER_DUP_ENTRY";
    res.status(duplicate ? 409 : 400).json({ message: duplicate ? "Username sudah digunakan." : message });
  }
});

router.delete("/users/:id", requireAuth, requireCsrf, requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ message: "ID akun tidak valid." });
      return;
    }
    const actor = res.locals.authUser as { id: number };
    await deleteManagedUser(id, actor.id);
    res.json({ message: "Akun berhasil dihapus." });
  } catch (error) {
    res.status(400).json({ message: error instanceof Error ? error.message : "Gagal menghapus akun." });
  }
});

export default router;
