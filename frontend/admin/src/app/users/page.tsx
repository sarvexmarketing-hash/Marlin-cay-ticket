"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Plus, Shield, UserCheck, X } from "lucide-react";
import { AdminShell } from "@/components/AdminShell";
import { apiFetch, AuthUser } from "@/lib/api";

export default function UsersPage() {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [form, setForm] = useState({
    email: "",
    full_name: "",
    phone: "",
    password: "",
    role_name: "booking_manager",
  });

  const loadUsers = useCallback(async () => {
    try {
      const data = await apiFetch<AuthUser[]>("/auth/users");
      setUsers(data);
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to load users" });
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreateUser = () => {
    setEditingUser(null);
    setForm({ email: "", full_name: "", phone: "", password: "", role_name: "booking_manager" });
    setShowModal(true);
  };

  const openEditUser = (u: AuthUser) => {
    setEditingUser(u);
    setForm({
      email: u.email,
      full_name: u.full_name,
      phone: u.phone || "",
      password: "",
      role_name: u.role_name,
    });
    setShowModal(true);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingUser) {
        const payload: Record<string, unknown> = {
          full_name: form.full_name,
          phone: form.phone || null,
          role_name: form.role_name,
        };
        if (form.password.trim()) {
          payload.password = form.password;
        }
        await apiFetch(`/auth/users/${editingUser.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setFeedback({ type: "ok", msg: "Staff account updated." });
      } else {
        await apiFetch("/auth/users", {
          method: "POST",
          body: JSON.stringify(form),
        });
        setFeedback({ type: "ok", msg: "Staff account created." });
      }
      setShowModal(false);
      await loadUsers();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to save user" });
    }
  };

  const toggleActive = async (u: AuthUser) => {
    try {
      await apiFetch(`/auth/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      await loadUsers();
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to update user" });
    }
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              Staff Accounts &amp; Roles
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage Super Admins, Event Managers, Booking Managers, and Entry Staff.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateUser}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-slate-950"
          >
            <Plus className="h-4 w-4" /> Add Staff User
          </button>
        </div>

        {feedback && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                : "border-rose-500/30 bg-rose-500/10 text-rose-500"
            }`}
          >
            <span>{feedback.msg}</span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#121620]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase text-slate-500">
                  <th className="py-3 pr-4">Name</th>
                  <th className="py-3 pr-4">Email</th>
                  <th className="py-3 pr-4">Role</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-semibold">{u.full_name}</td>
                    <td className="py-3 pr-4 text-slate-500">{u.email}</td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1 rounded-md bg-brand-500/15 px-2.5 py-0.5 text-xs font-semibold text-brand-500">
                        <Shield className="h-3 w-3" /> {u.role_display_name}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.is_active
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-rose-500/15 text-rose-500"
                        }`}
                      >
                        {u.is_active ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="rounded-lg border border-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/5"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(u)}
                          className="rounded-lg border border-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/5"
                        >
                          {u.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-6 dark:bg-[#121620]">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold">
                <UserCheck className="h-5 w-5 text-brand-500" />
                {editingUser ? `Edit ${editingUser.full_name}` : "Create Staff Account"}
              </h3>
              <button type="button" onClick={() => setShowModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="mt-4 space-y-3">
              <input
                required
                placeholder="Full Name"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              {!editingUser && (
                <input
                  required
                  type="email"
                  placeholder="Email Address"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
                />
              )}
              <input
                placeholder="Phone (optional)"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <input
                required={!editingUser}
                minLength={8}
                type="password"
                placeholder={editingUser ? "New Password (leave blank to keep current)" : "Password (min 8 chars)"}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              />
              <select
                value={form.role_name}
                onChange={(e) => setForm({ ...form, role_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm dark:border-white/10 dark:bg-[#090B10]"
              >
                <option value="booking_manager">Booking Manager</option>
                <option value="event_manager">Event Manager</option>
                <option value="entry_staff">Entry Staff (Scanner)</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-brand-500 px-5 py-2 text-xs font-semibold text-slate-950"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
