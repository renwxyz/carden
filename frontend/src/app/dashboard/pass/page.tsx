"use client";

import { useCallback, useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { useAuth } from "@/lib/auth-context";
import {
  cardenPassApi,
  CardenPassApiError,
  type PassStatus,
} from "@/services/cardenPassApi";

const DEFAULT_CONTEXT = "campus_telyu";
const DEFAULT_PASS_TYPE = "campus_anonymous";

function formatDateID(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export default function DashboardPassPage() {
  const { me } = useAuth();

  const [status, setStatus] = useState<PassStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [serviceErr, setServiceErr] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [requesting, setRequesting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [formErr, setFormErr] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setServiceErr(null);
    try {
      const data = await cardenPassApi.getStatus({
        contextType: DEFAULT_CONTEXT,
        passType: DEFAULT_PASS_TYPE,
      });
      setStatus(data);
    } catch (err) {
      setStatus(null);
      setServiceErr(
        err instanceof CardenPassApiError
          ? err.message
          : "Layanan Cardén Pass sedang tidak tersedia. Fitur kartu digital Anda tetap berjalan normal."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await cardenPassApi.getStatus({
          contextType: DEFAULT_CONTEXT,
          passType: DEFAULT_PASS_TYPE,
        });
        if (!cancelled) {
          setStatus(data);
          setServiceErr(null);
        }
      } catch (err) {
        if (!cancelled) {
          setStatus(null);
          setServiceErr(
            err instanceof CardenPassApiError
              ? err.message
              : "Layanan Cardén Pass sedang tidak tersedia. Fitur kartu digital Anda tetap berjalan normal."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [me]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleRequestOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    setFormErr(null);
    setRequesting(true);
    try {
      const res = await cardenPassApi.requestOTP(DEFAULT_CONTEXT, email.trim());
      setOtpSent(true);
      setCooldown(res.cooldown_seconds || 60);
      setFormMsg(res.message);
    } catch (err) {
      setFormErr(
        err instanceof CardenPassApiError
          ? err.message
          : "Gagal mengirim kode OTP."
      );
    } finally {
      setRequesting(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    setFormErr(null);
    setVerifying(true);
    try {
      await cardenPassApi.verifyOTP(
        DEFAULT_CONTEXT,
        email.trim(),
        otp.trim()
      );
      setOtp("");
      setEmail("");
      setOtpSent(false);
      setFormMsg("Konteks kampus berhasil diverifikasi dan terhubung.");
      await loadStatus();
    } catch (err) {
      setFormErr(
        err instanceof CardenPassApiError
          ? err.message
          : "Kode OTP tidak valid atau sudah kadaluarsa."
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <DashboardShell
      title="Cardén Pass"
      subtitle="Kelola verifikasi konteks dan kuota kredensial anonim tanpa menyimpan email mentah Anda."
    >
      {serviceErr && (
        <div className="mb-6 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
          <span>{serviceErr}</span>
          <button
            type="button"
            onClick={() => void loadStatus()}
            className="shrink-0 min-h-[32px] px-3 rounded-lg border border-red-200 bg-white text-red-700 font-medium hover:bg-red-50 transition cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status & Quota Card */}
        <section className="bg-white border border-zinc-200 rounded-2xl p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950">
                Status Konteks &amp; Kuota
              </h2>
              <p className="text-xs text-zinc-500 mt-1">
                Konteks aktif:{" "}
                <span className="font-mono-jb text-zinc-700">
                  {DEFAULT_CONTEXT}
                </span>
              </p>
            </div>

            {!loading && status && (
              <span
                className={`t-mono font-mono-jb uppercase px-2 py-1 rounded-md border shrink-0 ${
                  status.bound
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-zinc-100 text-zinc-700 border-zinc-200"
                }`}
              >
                {status.bound ? "Terhubung" : "Belum Terhubung"}
              </span>
            )}
          </div>

          {loading ? (
            <div className="mt-6 text-xs text-zinc-500">
              Memuat status Cardén Pass...
            </div>
          ) : status ? (
            <div className="mt-5 flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-zinc-200 bg-[#F4F5F7]/60 p-3">
                  <div className="t-mono font-mono-jb uppercase text-zinc-500">
                    Sisa Kuota
                  </div>
                  <div className="mt-1 text-xl font-semibold tracking-tight text-zinc-950">
                    {status.quota_remaining}
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-[#F4F5F7]/60 p-3">
                  <div className="t-mono font-mono-jb uppercase text-zinc-500">
                    Terpakai
                  </div>
                  <div className="mt-1 text-xl font-semibold tracking-tight text-zinc-950">
                    {status.quota_used}
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-[#F4F5F7]/60 p-3">
                  <div className="t-mono font-mono-jb uppercase text-zinc-500">
                    Batas
                  </div>
                  <div className="mt-1 text-xl font-semibold tracking-tight text-zinc-950">
                    {status.quota_limit}
                  </div>
                </div>
              </div>

              <div className="border-t border-zinc-100 pt-4 flex flex-col gap-2 text-xs text-zinc-600">
                <div className="flex items-center justify-between gap-2">
                  <span>Tanggal verifikasi</span>
                  <span className="font-medium text-zinc-900">
                    {status.bound ? formatDateID(status.bound_at) : "Belum ada"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Reset kuota berikutnya</span>
                  <span className="font-medium text-zinc-900">
                    {formatDateID(status.reset_at)}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-zinc-100 border border-zinc-200 text-xs text-zinc-600">
                Email institusi langsung diubah menjadi hash satu arah
                (HMAC-SHA256) lalu dibuang. Alamat email mentah maupun kode OTP
                tidak pernah disimpan di database.
              </div>
            </div>
          ) : (
            <div className="mt-6 text-xs text-zinc-500">
              Status belum dapat ditampilkan.
            </div>
          )}
        </section>

        {/* Verification Form Card */}
        <section className="bg-white border border-zinc-200 rounded-2xl p-6">
          <h2 className="text-sm font-semibold text-zinc-950">
            Verifikasi Email Institusi
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Gunakan email domain{" "}
            <span className="font-mono-jb text-zinc-700">
              @student.telkomuniversity.ac.id
            </span>{" "}
            untuk mengaktifkan akses pass kampus.
          </p>

          {formMsg && (
            <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {formMsg}
            </div>
          )}
          {formErr && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formErr}
            </div>
          )}

          {status?.bound ? (
            <div className="mt-5 p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-3">
              <svg
                className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
                <path d="M9.5 12l1.8 1.8 3.4-3.6" />
              </svg>
              <div>
                <p className="font-semibold text-emerald-950">
                  Akun Anda sudah terverifikasi
                </p>
                <p className="mt-1 text-emerald-800">
                  Satu email institusi hanya dapat ditautkan ke satu akun Cardén
                  untuk menjaga integritas anti-Sybil. Anda sudah siap
                  menyetujui permintaan pass dari aplikasi klien.
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-5">
              <form
                onSubmit={handleRequestOTP}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="pass_email"
                    className="text-xs font-medium text-zinc-700"
                  >
                    Email Institusi
                  </label>
                  <input
                    id="pass_email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@student.telkomuniversity.ac.id"
                    className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={requesting || cooldown > 0}
                  className="self-start min-h-[42px] px-5 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
                >
                  {requesting
                    ? "Mengirim..."
                    : cooldown > 0
                      ? `Kirim Ulang (${cooldown}d)`
                      : otpSent
                        ? "Kirim Ulang OTP"
                        : "Kirim Kode OTP"}
                </button>
              </form>

              {otpSent && (
                <form
                  onSubmit={handleVerifyOTP}
                  className="pt-4 border-t border-zinc-100 flex flex-col gap-4"
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="pass_otp"
                      className="text-xs font-medium text-zinc-700"
                    >
                      Kode OTP (6 digit)
                    </label>
                    <input
                      id="pass_otp"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) =>
                        setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="123456"
                      className="min-h-[42px] px-3 rounded-lg border border-zinc-300 text-sm font-mono-jb tracking-[0.2em] focus:outline-none focus:ring-2 focus:ring-zinc-900"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={verifying || otp.length !== 6}
                    className="self-start min-h-[42px] px-5 rounded-lg border border-zinc-200 bg-white text-zinc-900 text-xs font-medium hover:bg-zinc-50 disabled:opacity-50 transition cursor-pointer"
                  >
                    {verifying ? "Memverifikasi..." : "Verifikasi & Hubungkan"}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
