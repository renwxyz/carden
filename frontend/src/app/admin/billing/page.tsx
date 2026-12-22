"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin-shell";
import { apiRequest, ApiError } from "@/lib/api-client";
import type { PaginationMeta, Subscription, Transaction } from "@/types/api";

function formatIDR(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type BillingTab = "transactions" | "subscriptions";

export default function AdminBillingPage() {
  const [tab, setTab] = useState<BillingTab>("transactions");

  // Transactions state
  const [txs, setTxs] = useState<Transaction[]>([]);
  const [txMeta, setTxMeta] = useState<PaginationMeta | null>(null);
  const [txStatus, setTxStatus] = useState("");
  const [txProvider, setTxProvider] = useState("");
  const [txPage, setTxPage] = useState(1);
  const [txLoading, setTxLoading] = useState(true);

  // Subscriptions state
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [subMeta, setSubMeta] = useState<PaginationMeta | null>(null);
  const [subStatus, setSubStatus] = useState("");
  const [subTier, setSubTier] = useState("");
  const [subPage, setSubPage] = useState(1);
  const [subLoading, setSubLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tab !== "transactions") return;
    let cancelled = false;
    (async () => {
      try {
        const sp = new URLSearchParams();
        sp.set("page", String(txPage));
        sp.set("limit", "20");
        if (txStatus) sp.set("status", txStatus);
        if (txProvider) sp.set("provider", txProvider);

        const res = await apiRequest<Transaction[], PaginationMeta>(
          `/api/v1/admin/transactions?${sp.toString()}`,
          { auth: true }
        );
        if (!cancelled) {
          setTxs(res.data ?? []);
          setTxMeta(res.meta ?? null);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat daftar transaksi."
          );
        }
      } finally {
        if (!cancelled) setTxLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, txPage, txStatus, txProvider]);

  useEffect(() => {
    if (tab !== "subscriptions") return;
    let cancelled = false;
    (async () => {
      try {
        const sp = new URLSearchParams();
        sp.set("page", String(subPage));
        sp.set("limit", "20");
        if (subStatus) sp.set("status", subStatus);
        if (subTier) sp.set("plan_tier", subTier);

        const res = await apiRequest<Subscription[], PaginationMeta>(
          `/api/v1/admin/subscriptions?${sp.toString()}`,
          { auth: true }
        );
        if (!cancelled) {
          setSubs(res.data ?? []);
          setSubMeta(res.meta ?? null);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat daftar langganan."
          );
        }
      } finally {
        if (!cancelled) setSubLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, subPage, subStatus, subTier]);

  return (
    <AdminShell
      title="Monitor Langganan & Transaksi"
      subtitle="Pantau riwayat checkout payment gateway dan masa aktif langganan pengguna (FR-AD-05)."
    >
      {/* Tabs */}
      <div className="flex items-center gap-2 mb-5">
        <button
          type="button"
          onClick={() => {
            setTxLoading(true);
            setTab("transactions");
          }}
          className={`px-4 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
            tab === "transactions"
              ? "bg-zinc-950 text-white"
              : "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
          }`}
        >
          Transaksi Pembayaran
        </button>
        <button
          type="button"
          onClick={() => {
            setSubLoading(true);
            setTab("subscriptions");
          }}
          className={`px-4 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
            tab === "subscriptions"
              ? "bg-zinc-950 text-white"
              : "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
          }`}
        >
          Langganan Pengguna
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {tab === "transactions" ? (
        <div className="space-y-4">
          {/* Filters */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 flex flex-wrap gap-3">
            <select
              value={txStatus}
              onChange={(e) => {
                setTxLoading(true);
                setTxPage(1);
                setTxStatus(e.target.value);
              }}
              className="px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white"
            >
              <option value="">Semua Status</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="expired">Expired</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>

            <select
              value={txProvider}
              onChange={(e) => {
                setTxLoading(true);
                setTxPage(1);
                setTxProvider(e.target.value);
              }}
              className="px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white"
            >
              <option value="">Semua Provider</option>
              <option value="midtrans">Midtrans</option>
              <option value="xendit">Xendit</option>
              <option value="tripay">Tripay</option>
              <option value="mock">Mock (Dev)</option>
            </select>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    <th className="px-4 py-3">Order ID</th>
                    <th className="px-4 py-3">Provider & Metode</th>
                    <th className="px-4 py-3">Paket / Durasi</th>
                    <th className="px-4 py-3">Nominal</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Waktu Bayar / Dibuat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {txLoading ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-zinc-500"
                      >
                        Memuat data transaksi...
                      </td>
                    </tr>
                  ) : txs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-zinc-500"
                      >
                        Belum ada transaksi ditemukan.
                      </td>
                    </tr>
                  ) : (
                    txs.map((tx) => (
                      <tr key={tx.id} className="hover:bg-zinc-50/70">
                        <td className="px-4 py-3.5">
                          <div className="font-mono-jb font-medium text-zinc-950">
                            {tx.order_id}
                          </div>
                          <div className="font-mono-jb text-[10px] text-zinc-400">
                            user: {tx.user_id.slice(0, 8)}...
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="capitalize font-medium text-zinc-800">
                            {tx.provider}
                          </span>
                          <div className="text-[11px] text-zinc-500">
                            {tx.payment_method || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="capitalize font-medium text-zinc-800">
                            {tx.plan_tier}
                          </span>
                          <span className="text-zinc-500">
                            {" "}
                            · {tx.duration_days} hari
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono-jb font-semibold text-zinc-950">
                          {formatIDR(tx.amount_idr)}
                        </td>
                        <td className="px-4 py-3.5">
                          <TxStatusBadge status={tx.status} />
                        </td>
                        <td className="px-4 py-3.5 font-mono-jb text-[11px] text-zinc-500">
                          {tx.paid_at
                            ? formatDateTime(tx.paid_at)
                            : formatDateTime(tx.created_at)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {txMeta && txMeta.total_pages > 1 && (
              <div className="px-4 py-3 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
                <span>
                  Halaman {txMeta.page} dari {txMeta.total_pages} · Total{" "}
                  {txMeta.total} transaksi
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={txPage <= 1}
                    onClick={() => {
                      setTxLoading(true);
                      setTxPage((p) => Math.max(1, p - 1));
                    }}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={txPage >= txMeta.total_pages}
                    onClick={() => {
                      setTxLoading(true);
                      setTxPage((p) => p + 1);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Filters */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 flex flex-wrap gap-3">
            <select
              value={subStatus}
              onChange={(e) => {
                setSubLoading(true);
                setSubPage(1);
                setSubStatus(e.target.value);
              }}
              className="px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white"
            >
              <option value="">Semua Status</option>
              <option value="active">Active</option>
              <option value="past_due">Past Due</option>
              <option value="expired">Expired</option>
              <option value="canceled">Canceled</option>
            </select>

            <select
              value={subTier}
              onChange={(e) => {
                setSubLoading(true);
                setSubPage(1);
                setSubTier(e.target.value);
              }}
              className="px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white"
            >
              <option value="">Semua Tier</option>
              <option value="premium">Premium</option>
              <option value="free">Free</option>
            </select>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    <th className="px-4 py-3">Subscription ID / User</th>
                    <th className="px-4 py-3">Tier</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Mulai Periode</th>
                    <th className="px-4 py-3">Berakhir Periode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {subLoading ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-zinc-500"
                      >
                        Memuat data langganan...
                      </td>
                    </tr>
                  ) : subs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-zinc-500"
                      >
                        Belum ada langganan ditemukan.
                      </td>
                    </tr>
                  ) : (
                    subs.map((sub) => (
                      <tr key={sub.id} className="hover:bg-zinc-50/70">
                        <td className="px-4 py-3.5">
                          <div className="font-mono-jb font-medium text-zinc-950">
                            {sub.id.slice(0, 12)}...
                          </div>
                          <div className="font-mono-jb text-[10px] text-zinc-500">
                            user: {sub.user_id}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                              sub.plan_tier === "premium"
                                ? "bg-pink-50 text-pink-700"
                                : "bg-zinc-100 text-zinc-700"
                            }`}
                          >
                            {sub.plan_tier}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <SubStatusBadge status={sub.status} />
                        </td>
                        <td className="px-4 py-3.5 font-mono-jb text-[11px] text-zinc-600">
                          {formatDateTime(sub.current_period_start)}
                        </td>
                        <td className="px-4 py-3.5 font-mono-jb text-[11px] text-zinc-600">
                          {formatDateTime(sub.current_period_end)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {subMeta && subMeta.total_pages > 1 && (
              <div className="px-4 py-3 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
                <span>
                  Halaman {subMeta.page} dari {subMeta.total_pages} · Total{" "}
                  {subMeta.total} langganan
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={subPage <= 1}
                    onClick={() => {
                      setSubLoading(true);
                      setSubPage((p) => Math.max(1, p - 1));
                    }}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={subPage >= subMeta.total_pages}
                    onClick={() => {
                      setSubLoading(true);
                      setSubPage((p) => p + 1);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}

function TxStatusBadge({ status }: { status: Transaction["status"] }) {
  const styles: Record<Transaction["status"], string> = {
    paid: "bg-emerald-50 text-emerald-700",
    pending: "bg-amber-50 text-amber-800",
    expired: "bg-zinc-100 text-zinc-600",
    failed: "bg-red-50 text-red-700",
    refunded: "bg-indigo-50 text-indigo-700",
  };
  return (
    <span
      className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${styles[status]}`}
    >
      {status}
    </span>
  );
}

function SubStatusBadge({ status }: { status: Subscription["status"] }) {
  const styles: Record<Subscription["status"], string> = {
    active: "bg-emerald-50 text-emerald-700",
    past_due: "bg-amber-50 text-amber-800",
    expired: "bg-zinc-100 text-zinc-600",
    canceled: "bg-red-50 text-red-700",
  };
  return (
    <span
      className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${styles[status]}`}
    >
      {status}
    </span>
  );
}
