"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { apiRequest, ApiError } from "@/lib/api-client";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialToken = searchParams.get("token") || "";

  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { data } = await apiRequest<{ message: string }>(
        "/api/v1/auth/reset-password",
        {
          method: "POST",
          body: { token: token.trim(), new_password: newPassword },
        }
      );
      setSuccess(
        data?.message || "Kata sandi berhasil diperbarui. Mengalihkan ke login..."
      );
      setTimeout(() => router.replace("/login"), 1600);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal mengatur ulang kata sandi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
          Atur Ulang Kata Sandi
        </h1>
        <p className="text-xs text-zinc-600 mt-1">
          Masukkan kata sandi baru Anda (minimal 8 karakter).
        </p>
      </div>

      {success && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {success}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {!initialToken && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="token"
              className="text-xs font-medium text-zinc-700"
            >
              Token Reset
            </label>
            <input
              id="token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Tempel token dari email"
              className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm font-mono-jb focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
          </div>
        )}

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
            placeholder="••••••••"
            className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] rounded-lg bg-zinc-950 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer"
        >
          {submitting ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
        </button>
      </form>

      <p className="text-xs text-center text-zinc-600">
        <Link href="/login" className="font-medium text-zinc-950 hover:underline">
          ← Kembali ke Masuk
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="text-xs text-zinc-500 text-center py-6">Memuat...</div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
