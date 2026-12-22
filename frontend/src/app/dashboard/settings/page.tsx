"use client";

import { useState } from "react";
import type { User } from "@/types/api";
import { apiRequest, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import { DashboardShell } from "@/components/dashboard-shell";

function SettingsForms({
  user,
  onSaved,
}: {
  user: User;
  onSaved: () => Promise<unknown>;
}) {
  const [fullName, setFullName] = useState(user.full_name);
  const [email, setEmail] = useState(user.email);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    setSavingProfile(true);
    try {
      await apiRequest("/api/v1/users/me", {
        method: "PATCH",
        auth: true,
        body: { full_name: fullName.trim(), email: email.trim() },
      });
      await onSaved();
      setProfileMsg("Profil akun berhasil diperbarui.");
    } catch (err) {
      setProfileErr(
        err instanceof ApiError ? err.message : "Gagal memperbarui profil."
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    setSavingPw(true);
    try {
      await apiRequest("/api/v1/users/me/password", {
        method: "PATCH",
        auth: true,
        body: {
          current_password: currentPassword,
          new_password: newPassword,
        },
      });
      setCurrentPassword("");
      setNewPassword("");
      setPwMsg("Kata sandi berhasil diperbarui.");
    } catch (err) {
      setPwErr(
        err instanceof ApiError ? err.message : "Gagal mengubah kata sandi."
      );
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section className="bg-white border border-zinc-200 rounded-2xl p-6">
        <h2 className="text-sm font-semibold text-zinc-950">Profil Akun</h2>
        <p className="text-xs text-zinc-500 mt-1">
          Digunakan sebagai informasi dasar akun dan faktur langganan.
        </p>

        {profileMsg && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {profileMsg}
          </div>
        )}
        {profileErr && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {profileErr}
          </div>
        )}

        <form onSubmit={handleProfileSave} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="settings_full_name"
              className="text-xs font-medium text-zinc-700"
            >
              Nama Lengkap
            </label>
            <input
              id="settings_full_name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="settings_email"
              className="text-xs font-medium text-zinc-700"
            >
              Email
            </label>
            <input
              id="settings_email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="self-start min-h-[42px] px-5 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
          >
            {savingProfile ? "Menyimpan..." : "Simpan Profil"}
          </button>
        </form>
      </section>

      <section className="bg-white border border-zinc-200 rounded-2xl p-6">
        <h2 className="text-sm font-semibold text-zinc-950">Ubah Kata Sandi</h2>
        <p className="text-xs text-zinc-500 mt-1">
          Gunakan kata sandi kuat minimal 8 karakter.
        </p>

        {pwMsg && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {pwMsg}
          </div>
        )}
        {pwErr && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {pwErr}
          </div>
        )}

        <form onSubmit={handlePasswordSave} className="mt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="current_password"
              className="text-xs font-medium text-zinc-700"
            >
              Kata Sandi Saat Ini
            </label>
            <input
              id="current_password"
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new_password"
              className="text-xs font-medium text-zinc-700"
            >
              Kata Sandi Baru
            </label>
            <input
              id="new_password"
              type="password"
              required
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
          </div>

          <button
            type="submit"
            disabled={savingPw}
            className="self-start min-h-[42px] px-5 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
          >
            {savingPw ? "Memperbarui..." : "Perbarui Kata Sandi"}
          </button>
        </form>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  const { me, refreshMe } = useAuth();

  return (
    <DashboardShell
      title="Pengaturan Akun"
      subtitle="Perbarui informasi profil dasar, email, dan keamanan kata sandi."
    >
      {me && <SettingsForms key={me.user.id} user={me.user} onSaved={refreshMe} />}
    </DashboardShell>
  );
}
