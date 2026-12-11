import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KeyRound, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth, type UserRole } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface ManagedUser {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdByUsername: string | null;
}

interface UserForm {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
  isActive: boolean;
}

const EMPTY_FORM: UserForm = {
  username: "",
  displayName: "",
  password: "",
  role: "technician",
  isActive: true,
};

async function readApiError(response: Response): Promise<string> {
  const payload = await response.json().catch(() => null) as { message?: string } | null;
  return payload?.message ?? `${response.status} ${response.statusText}`;
}

function formatDate(value: string) {
  if (!value) return "—";
  const date = new Date(`${value.replace(" ", "T")}+07:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [form, setForm] = useState<UserForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiFetch("/api/admin/users", { cache: "no-store" });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = await response.json() as { users: ManagedUser[] };
      setUsers(payload.users ?? []);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat akun.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Start the initial fetch after the effect commit; loadUsers updates UI state
    // when the asynchronous API request starts and completes.
    void Promise.resolve().then(loadUsers);
  }, [loadUsers]);

  function startEdit(target: ManagedUser) {
    setEditingId(target.id);
    setForm({
      username: target.username,
      displayName: target.displayName,
      password: "",
      role: target.role,
      isActive: target.isActive,
    });
    setError("");
    setNotice("");
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const isEditing = editingId !== null;
      if (!isEditing && form.password.length < 12) {
        throw new Error("Password akun baru minimal 12 karakter.");
      }
      const body = isEditing
        ? {
            username: form.username,
            displayName: form.displayName,
            role: form.role,
            isActive: form.isActive,
            ...(form.password ? { password: form.password } : {}),
          }
        : form;
      const response = await apiFetch(
        isEditing ? `/api/admin/users/${editingId}` : "/api/admin/users",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) throw new Error(await readApiError(response));
      setNotice(isEditing ? "Akun berhasil diperbarui." : "Akun berhasil dibuat.");
      resetForm();
      await loadUsers();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Gagal menyimpan akun.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(target: ManagedUser) {
    if (!window.confirm(`Hapus akun ${target.username}? Sesi akun ini juga akan dicabut.`)) return;
    setError("");
    setNotice("");
    try {
      const response = await apiFetch(`/api/admin/users/${target.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await readApiError(response));
      setNotice(`Akun ${target.username} berhasil dihapus.`);
      if (editingId === target.id) resetForm();
      await loadUsers();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Gagal menghapus akun.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Manajemen Akun</h1>
          <p className="mt-1 text-sm text-muted-foreground">Kelola akun administrator dan technician.</p>
        </div>
        <Badge variant="outline" className="w-fit gap-1"><ShieldCheck className="size-3" /> Admin only</Badge>
      </div>

      {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</div>}
      {notice && <div className="rounded-md border border-green-500/30 bg-green-500/5 p-3 text-sm text-green-600">{notice}</div>}

      <div className="grid gap-5 xl:grid-cols-[minmax(280px,380px)_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {editingId ? <Pencil className="size-5" /> : <Plus className="size-5" />}
              {editingId ? "Edit Akun" : "Buat Akun Baru"}
            </CardTitle>
            <CardDescription>
              Password disimpan dalam bentuk hash scrypt dan tidak dapat dilihat kembali.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="account-username">Username</label>
                <Input id="account-username" required minLength={3} maxLength={32} value={form.username} onChange={(event) => setForm((old) => ({ ...old, username: event.target.value }))} placeholder="contoh: teknisi01" />
                <p className="text-xs text-muted-foreground">3–32 karakter: huruf kecil, angka, titik, garis bawah, atau minus.</p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="account-name">Nama tampilan</label>
                <Input id="account-name" required maxLength={80} value={form.displayName} onChange={(event) => setForm((old) => ({ ...old, displayName: event.target.value }))} placeholder="Nama pengguna" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="account-role">Role</label>
                <select id="account-role" value={form.role} onChange={(event) => setForm((old) => ({ ...old, role: event.target.value as UserRole }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="technician">Technician</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="account-password">{editingId ? "Password baru (opsional)" : "Password"}</label>
                <Input id="account-password" type="password" autoComplete="new-password" required={!editingId} minLength={12} maxLength={128} value={form.password} onChange={(event) => setForm((old) => ({ ...old, password: event.target.value }))} placeholder={editingId ? "Kosongkan jika tidak diubah" : "Minimal 12 karakter"} />
                <p className="text-xs text-muted-foreground">Minimal 12 karakter dengan minimal tiga kategori karakter.</p>
              </div>
              {editingId && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((old) => ({ ...old, isActive: event.target.checked }))} className="size-4" />
                  Akun aktif
                </label>
              )}
              <div className="flex gap-2">
                <Button type="submit" disabled={saving} className="flex-1">
                  {saving ? <RefreshCw className="size-4 animate-spin" /> : editingId ? <Pencil className="size-4" /> : <Plus className="size-4" />}
                  {saving ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Buat Akun"}
                </Button>
                {editingId && <Button type="button" variant="outline" onClick={resetForm}>Batal</Button>}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2"><Users className="size-5" /> Daftar Akun</CardTitle>
              <CardDescription>{users.length} akun terdaftar</CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => void loadUsers()} disabled={loading}>
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Memuat akun...</p>
            ) : users.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Belum ada akun.</p>
            ) : (
              <div className="space-y-3">
                {users.map((account) => {
                  const isSelf = account.id === currentUser?.id;
                  return (
                    <div key={account.id} className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{account.displayName}</p>
                          {isSelf && <Badge variant="outline">Akun Anda</Badge>}
                          <Badge variant={account.role === "admin" ? "default" : "secondary"}>{account.role === "admin" ? "Admin" : "Technician"}</Badge>
                          <Badge variant={account.isActive ? "outline" : "destructive"}>{account.isActive ? "Aktif" : "Nonaktif"}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">@{account.username}</p>
                        <p className="text-xs text-muted-foreground">Dibuat: {formatDate(account.createdAt)} · Oleh: {account.createdByUsername ?? "Bootstrap"}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button type="button" size="sm" variant="outline" disabled={isSelf} onClick={() => startEdit(account)}>
                          <Pencil className="size-3.5" /> Edit
                        </Button>
                        <Button type="button" size="sm" variant="destructive" disabled={isSelf} onClick={() => void handleDelete(account)}>
                          <Trash2 className="size-3.5" /> Hapus
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
        <p className="flex items-center gap-2 font-medium text-foreground"><KeyRound className="size-3.5" /> Kebijakan keamanan akun</p>
        <p className="mt-1">Admin terakhir yang aktif tidak dapat dihapus atau diturunkan rolenya. Akun yang dinonaktifkan, dihapus, atau kredensialnya diubah akan kehilangan seluruh sesi login aktif.</p>
      </div>
    </div>
  );
}
