"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type {
  SubscriptionPlan,
  Transaction,
  UserSubscriptionOverview,
} from "@/types/api";
import { apiRequest, ApiError } from "@/lib/api-client";
import { useAuth } from "@/lib/auth-context";
import {
  formatIDR,
  formatPlanDuration,
  getPlanPromoDisplay,
} from "@/lib/pricing";
import { DashboardShell } from "@/components/dashboard-shell";

function BillingContent() {
  const { me, refreshMe } = useAuth();
  const searchParams = useSearchParams();
  const returnedOrderId = searchParams.get("order_id");

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [overview, setOverview] = useState<UserSubscriptionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkingOutId, setCheckingOutId] = useState<string | null>(null);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const [plansRes, subRes] = await Promise.all([
        apiRequest<SubscriptionPlan[]>("/api/v1/plans"),
        apiRequest<UserSubscriptionOverview>("/api/v1/subscriptions/me", {
          auth: true,
        }),
      ]);
      setPlans(plansRes.data || []);
      setOverview(subRes.data);
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal memuat informasi langganan.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!me) return;
    let cancelled = false;

    (async () => {
      try {
        if (returnedOrderId) {
          const { data: txData } = await apiRequest<Transaction>(
            `/api/v1/subscriptions/transactions/${encodeURIComponent(returnedOrderId)}`,
            { auth: true }
          );
          if (!cancelled) {
            setBanner(
              txData.status === "paid"
                ? {
                    type: "success",
                    text: `Pembayaran ${txData.order_id} lunas! Paket Premium Anda sudah aktif.`,
                  }
                : {
                    type: "info",
                    text: `Status transaksi ${txData.order_id}: ${txData.status}.`,
                  }
            );
          }
          await refreshMe();
        }

        const [plansRes, subRes] = await Promise.all([
          apiRequest<SubscriptionPlan[]>("/api/v1/plans"),
          apiRequest<UserSubscriptionOverview>("/api/v1/subscriptions/me", {
            auth: true,
          }),
        ]);
        if (cancelled) return;
        setPlans(plansRes.data || []);
        setOverview(subRes.data);
      } catch (err) {
        if (!cancelled) {
          setBanner({
            type: "error",
            text:
              err instanceof ApiError
                ? err.message
                : "Gagal memuat informasi langganan.",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [me, returnedOrderId, refreshMe]);

  const handleSyncOrder = async (orderId: string) => {
    setSyncingOrderId(orderId);
    try {
      const { data } = await apiRequest<Transaction>(
        `/api/v1/subscriptions/transactions/${encodeURIComponent(orderId)}`,
        { auth: true }
      );
      await Promise.all([loadBilling(), refreshMe()]);
      if (data.status === "paid") {
        setBanner({
          type: "success",
          text: `Pembayaran ${data.order_id} lunas! Paket Premium Anda sudah aktif.`,
        });
      } else {
        setBanner({
          type: "info",
          text: `Status transaksi ${data.order_id}: ${data.status}.`,
        });
      }
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Gagal mengecek status transaksi.",
      });
    } finally {
      setSyncingOrderId(null);
    }
  };

  const handleCheckout = async (plan: SubscriptionPlan) => {
    setBanner(null);
    setCheckingOutId(plan.id);
    try {
      const { data } = await apiRequest<Transaction>(
        "/api/v1/subscriptions/checkout",
        {
          method: "POST",
          auth: true,
          body: { plan_id: plan.id },
        }
      );
      await loadBilling();
      if (data.checkout_url && data.provider !== "mock") {
        window.open(data.checkout_url, "_blank", "noopener,noreferrer");
      }
      setBanner({
        type: "info",
        text: `Invoice ${data.order_id} (${formatIDR(data.amount_idr)}) berhasil dibuat via ${data.provider}. Selesaikan pembayaran lalu klik "Cek Status".`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError ? err.message : "Gagal membuat transaksi.",
      });
    } finally {
      setCheckingOutId(null);
    }
  };

  return (
    <DashboardShell
      title="Paket & Langganan"
      subtitle="Kelola kuota kartu, akses Pastel Pack, dan riwayat transaksi Anda."
    >
      {banner && (
        <div
          className={`mb-6 p-3.5 rounded-xl border text-xs ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : banner.type === "error"
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-blue-50 border-blue-200 text-blue-800"
          }`}
        >
          {banner.text}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center text-xs text-zinc-500">
          Memuat paket langganan...
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {/* Active Subscription Overview */}
          {overview && (
            <section className="bg-white border border-zinc-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="t-mono font-mono-jb uppercase text-zinc-500">
                  Status Paket Saat Ini
                </p>
                <h2 className="text-xl font-semibold text-zinc-950 mt-1">
                  {overview.entitlement.plan_name}{" "}
                  <span className="text-xs font-mono-jb uppercase px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 ml-1">
                    {overview.entitlement.plan_tier}
                  </span>
                </h2>
                <p className="text-xs text-zinc-600 mt-1.5">
                  Kuota: {overview.entitlement.max_personal_cards} Personal ·{" "}
                  {overview.entitlement.max_business_cards} Business · Pastel
                  Pack:{" "}
                  {overview.entitlement.allow_pastel_pack
                    ? "Aktif"
                    : "Terkunci"}{" "}
                  · Custom Color:{" "}
                  {overview.entitlement.allow_theme_overrides
                    ? "Aktif"
                    : "Terkunci"}
                </p>
              </div>

              {overview.active_subscription && (
                <div className="text-left sm:text-right">
                  <p className="t-mono font-mono-jb uppercase text-zinc-500">
                    Aktif Hingga
                  </p>
                  <p className="text-sm font-semibold text-zinc-950 mt-1">
                    {new Date(
                      overview.active_subscription.current_period_end
                    ).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Available Plans (Dynamically managed by Admin FR-AD-06) */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-semibold text-zinc-950">
                Pilihan Paket Cardén
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                Harga Peluncuran · Diskon hingga 66%
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map((plan) => {
                const isCurrent =
                  overview?.entitlement.plan_code === plan.code;
                const isFree = plan.tier === "free";
                const promo = getPlanPromoDisplay(plan);

                return (
                  <div
                    key={plan.id}
                    className={`bg-white rounded-2xl p-6 flex flex-col justify-between gap-5 border ${
                      plan.is_featured
                        ? "border-zinc-950 ring-1 ring-zinc-950 shadow-sm"
                        : "border-zinc-200"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-semibold text-zinc-950">
                          {plan.name}
                        </h3>
                        {plan.is_featured && (
                          <span className="t-mono font-mono-jb uppercase px-2 py-0.5 rounded bg-zinc-950 text-white">
                            Best Value
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-600 mt-1.5">
                        {plan.description}
                      </p>

                      <div className="mt-4">
                        {promo.hasDiscount && promo.originalPriceIDR && (
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs text-zinc-400 line-through font-mono-jb">
                              {formatIDR(promo.originalPriceIDR)}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold">
                              Diskon {promo.discountPercent}%
                            </span>
                          </div>
                        )}
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-bold text-zinc-950">
                            {formatIDR(plan.price_idr)}
                          </span>
                          <span className="text-xs text-zinc-500">
                            {formatPlanDuration(plan.duration_days)}
                          </span>
                        </div>
                        {promo.monthlyEquivalentIDR && (
                          <p className="mt-1 text-[11px] font-medium text-emerald-700">
                            Setara {formatIDR(promo.monthlyEquivalentIDR)} / bulan
                          </p>
                        )}
                      </div>

                      <ul className="mt-4 pt-4 border-t border-zinc-100 flex flex-col gap-2 text-xs text-zinc-700">
                        {plan.features.map((feat, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-emerald-600 font-bold">✓</span>
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {isFree ? (
                      <div className="min-h-[42px] rounded-lg border border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500 flex items-center justify-center">
                        {isCurrent ? "Paket Aktif" : "Paket Dasar"}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={checkingOutId === plan.id}
                        onClick={() => void handleCheckout(plan)}
                        className="min-h-[42px] rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 transition cursor-pointer"
                      >
                        {checkingOutId === plan.id
                          ? "Membuat Invoice..."
                          : isCurrent
                          ? "Perpanjang Paket"
                          : `Pilih ${plan.name}`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Transactions */}
          <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100">
              <h2 className="text-sm font-semibold text-zinc-950">
                Riwayat Transaksi
              </h2>
            </div>

            {!overview?.recent_transactions?.length ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                Belum ada riwayat transaksi.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-100 bg-zinc-50 text-zinc-500">
                      <th className="px-5 py-3 font-medium">Order ID</th>
                      <th className="px-5 py-3 font-medium">Nominal</th>
                      <th className="px-5 py-3 font-medium">Durasi</th>
                      <th className="px-5 py-3 font-medium">Provider</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {overview.recent_transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-5 py-3 font-mono-jb text-zinc-900">
                          {tx.order_id}
                        </td>
                        <td className="px-5 py-3 font-medium text-zinc-900">
                          {formatIDR(tx.amount_idr)}
                        </td>
                        <td className="px-5 py-3 text-zinc-600">
                          {tx.duration_days} hari
                        </td>
                        <td className="px-5 py-3 uppercase text-zinc-600">
                          {tx.provider}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`t-mono font-mono-jb uppercase px-2 py-0.5 rounded border ${
                              tx.status === "paid"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : tx.status === "pending"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-zinc-100 text-zinc-600 border-zinc-200"
                            }`}
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          {tx.status === "pending" && (
                            <div className="inline-flex items-center gap-2">
                              {tx.checkout_url && tx.provider !== "mock" && (
                                <a
                                  href={tx.checkout_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-zinc-950 font-medium hover:underline"
                                >
                                  Bayar ↗
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={syncingOrderId === tx.order_id}
                                onClick={() => void handleSyncOrder(tx.order_id)}
                                className="px-2.5 py-1 rounded border border-zinc-200 hover:bg-zinc-50 text-zinc-700 cursor-pointer"
                              >
                                {syncingOrderId === tx.order_id
                                  ? "Cek..."
                                  : "Cek Status"}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardShell>
  );
}

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center text-xs text-zinc-500">
          Memuat halaman langganan...
        </div>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
