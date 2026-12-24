"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import {
  cardenPassApi,
  CardenPassApiError,
  type PassClientInfo,
  type PassStatus,
} from "@/services/cardenPassApi";

function AuthorizeContent() {
  const { me, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const clientId = (searchParams.get("client") || "").trim();

  const [clientInfo, setClientInfo] = useState<PassClientInfo | null>(null);
  const [status, setStatus] = useState<PassStatus | null>(null);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [issuing, setIssuing] = useState(false);

  const missingClient = !clientId;

  useEffect(() => {
    if (authLoading) return;
    if (!me) {
      const target = clientId
        ? `/pass/authorize?client=${encodeURIComponent(clientId)}`
        : "/pass/authorize";
      router.replace(`/login?next=${encodeURIComponent(target)}`);
      return;
    }

    if (!clientId) return;

    let cancelled = false;
    (async () => {
      try {
        const info = await cardenPassApi.getClientInfo(clientId);
        const st = await cardenPassApi.getStatus({ clientId });
        if (!cancelled) {
          setClientInfo(info);
          setStatus(st);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof CardenPassApiError
              ? err.message
              : "Tidak dapat memuat informasi otorisasi Cardén Pass."
          );
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, me, clientId, router]);

  const handleApprove = async () => {
    if (!clientInfo) return;
    setError(null);
    setIssuing(true);
    try {
      const res = await cardenPassApi.issuePass(clientInfo.client_id);
      // Handoff to external relying-party callback via URL fragment (#pass=...)
      const base = res.redirect_url.split("#")[0];
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`${base}#pass=${encodeURIComponent(res.token)}`);
    } catch (err) {
      setError(
        err instanceof CardenPassApiError
          ? err.message
          : "Gagal menerbitkan pass. Silakan coba kembali."
      );
      setIssuing(false);
    }
  };

  if (authLoading || (!me && !error)) {
    return (
      <div className="text-xs text-zinc-500 text-center py-6">
        Memuat sesi Cardén...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <span className="t-mono font-mono-jb uppercase px-2 py-1 rounded-md border bg-zinc-100 text-zinc-700 border-zinc-200">
          Otorisasi Pass
        </span>
        <h1 className="mt-3 text-xl font-semibold tracking-tight text-zinc-950">
          {clientInfo ? clientInfo.name : "Permintaan Cardén Pass"}
        </h1>
        <p className="text-xs text-zinc-600 mt-1">
          Tinjau izin penerbitan kredensial sebelum melanjutkan ke aplikasi
          tujuan.
        </p>
      </div>

      {(error || missingClient) && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error || "Parameter klien tidak ditemukan pada tautan otorisasi."}
        </div>
      )}

      {!missingClient && loadingData ? (
        <div className="text-xs text-zinc-500 py-4">
          Memeriksa konfigurasi klien dan kuota...
        </div>
      ) : clientInfo && status ? (
        <>
          <div className="rounded-xl border border-zinc-200 bg-[#F4F5F7]/60 p-4 flex flex-col gap-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Klien</span>
              <span className="font-mono-jb text-zinc-900">
                {clientInfo.client_id}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Tipe Pass</span>
              <span className="font-mono-jb text-zinc-900">
                {clientInfo.pass_type}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Konteks Diperlukan</span>
              <span className="font-mono-jb text-zinc-900">
                {clientInfo.required_context}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200 pt-2.5 mt-0.5">
              <span className="text-zinc-500">Sisa Kuota</span>
              <span className="font-semibold text-zinc-950">
                {status.quota_remaining} / {status.quota_limit}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-zinc-100 border border-zinc-200 text-xs text-zinc-600">
            Token bertanda tangan Ed25519 ini tidak memuat nama, email, maupun
            ID akun Cardén Anda.
          </div>

          {!status.bound ? (
            <div className="flex flex-col gap-3">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                Anda belum memverifikasi konteks{" "}
                <span className="font-mono-jb">
                  {clientInfo.required_context}
                </span>
                . Selesaikan verifikasi terlebih dahulu di dashboard.
              </div>
              <Link
                href="/dashboard/pass"
                className="min-h-[44px] flex items-center justify-center rounded-lg bg-zinc-950 text-white text-sm font-medium hover:bg-zinc-800 transition"
              >
                Verifikasi di Dashboard Pass
              </Link>
            </div>
          ) : status.quota_remaining <= 0 ? (
            <div className="flex flex-col gap-3">
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                Kuota penerbitan pass Anda untuk periode ini sudah habis.
              </div>
              <Link
                href="/dashboard/pass"
                className="min-h-[44px] flex items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 text-sm font-medium hover:bg-zinc-50 transition"
              >
                Kembali ke Dashboard Pass
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                disabled={issuing}
                onClick={() => void handleApprove()}
                className="min-h-[44px] rounded-lg bg-zinc-950 text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 transition cursor-pointer"
              >
                {issuing ? "Menerbitkan Pass..." : "Setujui & Lanjutkan"}
              </button>
              <Link
                href="/dashboard/pass"
                className="min-h-[42px] flex items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 text-xs font-medium hover:bg-zinc-50 transition"
              >
                Batal
              </Link>
            </div>
          )}
        </>
      ) : (
        <Link
          href="/dashboard/pass"
          className="min-h-[42px] flex items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 text-xs font-medium hover:bg-zinc-50 transition"
        >
          Kembali ke Dashboard Pass
        </Link>
      )}
    </div>
  );
}

export default function PassAuthorizePage() {
  return (
    <div className="min-h-[100dvh] flex flex-col justify-between bg-[#F4F5F7] text-[#111827] px-4 py-8">
      <header className="w-full max-w-md mx-auto flex items-center justify-between">
        <Link
          href="/dashboard"
          className="text-base font-semibold tracking-tight text-zinc-950 hover:opacity-80 transition"
        >
          Cardén
        </Link>
        <Link
          href="/dashboard/pass"
          className="text-xs text-zinc-600 hover:text-zinc-950 transition"
        >
          ← Cardén Pass
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <Suspense
            fallback={
              <div className="text-xs text-zinc-500 text-center py-6">
                Memuat halaman otorisasi...
              </div>
            }
          >
            <AuthorizeContent />
          </Suspense>
        </div>
      </main>

      <footer className="text-center">
        <span className="t-mono font-mono-jb text-zinc-500">
          Cardén Pass · Privacy-Preserving Credential Issuer
        </span>
      </footer>
    </div>
  );
}
