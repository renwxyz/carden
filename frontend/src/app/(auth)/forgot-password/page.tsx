"use client";

import { useState } from "react";
import Link from "next/link";
import { apiRequest, ApiError } from "@/lib/api-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { data } = await apiRequest<{ message: string }>(
        "/api/v1/auth/forgot-password",
        {
          method: "POST",
          body: { email: email.trim() },
        }
      );
      setSentMessage(
        data?.message ||
          "Jika email terdaftar, tautan reset kata sandi telah dikirim."
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal mengirim permintaan reset kata sandi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
          Lupa Kata Sandi
        </h1>
        <p className="text-xs text-zinc-600 mt-1">
          Masukkan email akun Anda untuk menerima tautan pengaturan ulang kata
          sandi.
        </p>
      </div>

      {sentMessage && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {sentMessage}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-xs font-medium text-zinc-700">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nadia@studiokarsa.id"
            className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] rounded-lg bg-zinc-950 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer"
        >
          {submitting ? "Mengirim..." : "Kirim Tautan Reset"}
        </button>
      </form>

      <p className="text-xs text-center text-zinc-600">
        Ingat kata sandi Anda?{" "}
        <Link href="/login" className="font-medium text-zinc-950 hover:underline">
          Kembali ke Masuk
        </Link>
      </p>
    </div>
  );
}
