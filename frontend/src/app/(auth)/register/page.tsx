"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api-client";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await register(fullName.trim(), email.trim(), password);
      const params =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : null;
      const slug = params?.get("slug");
      const plan = params?.get("plan");
      if (plan) {
        router.replace(`/dashboard/billing?plan=${encodeURIComponent(plan)}`);
      } else if (slug) {
        router.replace(`/dashboard?slug=${encodeURIComponent(slug)}`);
      } else {
        router.replace("/dashboard");
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.details) setFieldErrors(err.details);
      } else {
        setError("Tidak dapat terhubung ke server Cardén.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-950">
          Buat Akun Cardén
        </h1>
        <p className="text-xs text-zinc-600 mt-1">
          Mulai gratis dengan 1 Personal Card &amp; 2 Business Cards.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="full_name"
            className="text-xs font-medium text-zinc-700"
          >
            Nama Lengkap
          </label>
          <input
            id="full_name"
            type="text"
            required
            minLength={2}
            maxLength={120}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nadia Kusuma"
            className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
          {fieldErrors.full_name && (
            <span className="text-[11px] text-red-600">
              {fieldErrors.full_name}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-xs font-medium text-zinc-700">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nadia@studiokarsa.id"
            className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
          {fieldErrors.email && (
            <span className="text-[11px] text-red-600">{fieldErrors.email}</span>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="password"
            className="text-xs font-medium text-zinc-700"
          >
            Kata Sandi (min. 8 karakter)
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
          {fieldErrors.password && (
            <span className="text-[11px] text-red-600">
              {fieldErrors.password}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] mt-1 rounded-lg bg-zinc-950 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer"
        >
          {submitting ? "Membuat akun..." : "Daftar Sekarang"}
        </button>
      </form>

      <p className="text-xs text-center text-zinc-600">
        Sudah punya akun?{" "}
        <Link
          href="/login"
          className="font-medium text-zinc-950 hover:underline"
        >
          Masuk di sini
        </Link>
      </p>
    </div>
  );
}
