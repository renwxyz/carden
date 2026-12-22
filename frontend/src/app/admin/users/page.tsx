"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/admin-shell";
import { apiRequest, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import type { PaginationMeta, User, UserStatus } from "@/types/api";

export default function AdminUsersPage() {
  const { me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [planTier, setPlanTier] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const fetchUsers = useCallback(
    async (params: {
      q: string;
      role: string;
      planTier: string;
      status: string;
      page: number;
    }) => {
      const sp = new URLSearchParams();
      sp.set("page", String(params.page));
      sp.set("limit", "20");
      if (params.q.trim()) sp.set("q", params.q.trim());
      if (params.role) sp.set("role", params.role);
      if (params.planTier) sp.set("plan_tier", params.planTier);
      if (params.status) sp.set("status", params.status);

      return apiRequest<User[], PaginationMeta>(
        `/api/v1/admin/users?${sp.toString()}`,
        { auth: true }
      );
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchUsers({
          q: query,
          role,
          planTier,
          status,
          page,
        });
        if (!cancelled) {
          setUsers(res.data ?? []);
          setMeta(res.meta ?? null);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat daftar pengguna."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchUsers, query, role, planTier, status, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setQuery(searchInput);
  };

  const handleToggleStatus = async (target: User) => {
    const nextStatus: UserStatus =
      target.status === "active" ? "suspended" : "active";
    setUpdatingId(target.id);
    setError(null);
    try {
      const res = await apiRequest<User>(
        `/api/v1/admin/users/${target.id}/status`,
        {
          method: "PATCH",
          auth: true,
          body: { status: nextStatus },
        }
      );
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? res.data : u))
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memperbarui status pengguna."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <AdminShell
      title="Manajemen Pengguna"
      subtitle="Cari, filter, dan moderasi status akun pengguna Cardén (FR-AD-02)."
    >
      {/* Filters */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-2xl border border-zinc-200 bg-white p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Cari nama atau email..."
          className="lg:col-span-2 px-3 py-2 rounded-lg border border-zinc-200 text-xs focus:outline-none focus:border-zinc-950"
        />

        <select
          value={role}
          onChange={(e) => {
            setLoading(true);
            setPage(1);
            setRole(e.target.value);
          }}
          className="px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white focus:outline-none focus:border-zinc-950"
        >
          <option value="">Semua Role</option>
          <option value="user">User</option>
          <option value="admin">Admin</option>
        </select>

        <select
          value={planTier}
          onChange={(e) => {
            setLoading(true);
            setPage(1);
            setPlanTier(e.target.value);
          }}
          className="px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white focus:outline-none focus:border-zinc-950"
        >
          <option value="">Semua Tier</option>
          <option value="free">Free</option>
          <option value="premium">Premium</option>
        </select>

        <div className="flex gap-2">
          <select
            value={status}
            onChange={(e) => {
              setLoading(true);
              setPage(1);
              setStatus(e.target.value);
            }}
            className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white focus:outline-none focus:border-zinc-950"
          >
            <option value="">Semua Status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition cursor-pointer"
          >
            Cari
          </button>
        </div>
      </form>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                <th className="px-4 py-3">Pengguna</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Tier</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Terdaftar</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-zinc-500"
                  >
                    Memuat data pengguna...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-zinc-500"
                  >
                    Tidak ada pengguna yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = me?.user.id === u.id;
                  const isSuspended = u.status === "suspended";
                  return (
                    <tr key={u.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-zinc-950">
                          {u.full_name}
                          {isSelf && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">
                              Anda
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono-jb">
                          {u.email}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                            u.role === "admin"
                              ? "bg-indigo-50 text-indigo-700"
                              : "bg-zinc-100 text-zinc-700"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                            u.plan_tier === "premium"
                              ? "bg-pink-50 text-pink-700"
                              : "bg-zinc-100 text-zinc-700"
                          }`}
                        >
                          {u.plan_tier}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                            isSuspended
                              ? "bg-red-50 text-red-700"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isSuspended ? "bg-red-500" : "bg-emerald-500"
                            }`}
                          />
                          {u.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-zinc-500 font-mono-jb text-[11px]">
                        {new Date(u.created_at).toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isSelf || updatingId === u.id}
                          onClick={() => void handleToggleStatus(u)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            isSuspended
                              ? "bg-emerald-600 text-white hover:bg-emerald-700"
                              : "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                          }`}
                        >
                          {updatingId === u.id
                            ? "Menyimpan..."
                            : isSuspended
                              ? "Aktifkan"
                              : "Suspend"}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {meta && meta.total_pages > 1 && (
          <div className="px-4 py-3 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
            <span>
              Halaman {meta.page} dari {meta.total_pages} · Total {meta.total}{" "}
              pengguna
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page >= meta.total_pages}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
