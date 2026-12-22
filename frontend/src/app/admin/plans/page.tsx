"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin-shell";
import { apiRequest, ApiError } from "@/lib/api-client";
import type { PlanTier, SubscriptionPlan } from "@/types/api";

function formatIDR(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

interface PlanFormState {
  mode: "create" | "edit";
  id?: string;
  code: string;
  name: string;
  description: string;
  tier: PlanTier;
  price_idr: number;
  duration_days: number;
  max_personal_cards: number;
  max_business_cards: number;
  allow_pastel_pack: boolean;
  allow_theme_overrides: boolean;
  featuresText: string;
  sort_order: number;
  is_featured: boolean;
  is_active: boolean;
}

export default function AdminPlansPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [form, setForm] = useState<PlanFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadPlans = async () => {
    const res = await apiRequest<SubscriptionPlan[]>("/api/v1/admin/plans", {
      auth: true,
    });
    return res.data ?? [];
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await loadPlans();
        if (!cancelled) {
          setPlans(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat daftar paket langganan."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openCreateModal = () => {
    setFormError(null);
    setForm({
      mode: "create",
      code: "",
      name: "",
      description: "",
      tier: "premium",
      price_idr: 49000,
      duration_days: 30,
      max_personal_cards: 2,
      max_business_cards: 3,
      allow_pastel_pack: true,
      allow_theme_overrides: true,
      featuresText:
        "Maksimal 2 Personal Card & 3 Business Card\nAkses penuh Pastel Pack (Strawberry, Matcha, Lavender)\nKustomisasi warna dengan validasi WCAG 2.2",
      sort_order: plans.length + 1,
      is_featured: false,
      is_active: true,
    });
  };

  const openEditModal = (plan: SubscriptionPlan) => {
    setFormError(null);
    setForm({
      mode: "edit",
      id: plan.id,
      code: plan.code,
      name: plan.name,
      description: plan.description,
      tier: plan.tier,
      price_idr: plan.price_idr,
      duration_days: plan.duration_days,
      max_personal_cards: plan.max_personal_cards,
      max_business_cards: plan.max_business_cards,
      allow_pastel_pack: plan.allow_pastel_pack,
      allow_theme_overrides: plan.allow_theme_overrides,
      featuresText: (plan.features ?? []).join("\n"),
      sort_order: plan.sort_order,
      is_featured: plan.is_featured,
      is_active: plan.is_active,
    });
  };

  const handleQuickPatch = async (
    plan: SubscriptionPlan,
    patch: Partial<Pick<SubscriptionPlan, "is_active" | "is_featured">>
  ) => {
    setTogglingId(plan.id);
    setError(null);
    try {
      await apiRequest<SubscriptionPlan>(`/api/v1/admin/plans/${plan.id}`, {
        method: "PATCH",
        auth: true,
        body: patch,
      });
      const refreshed = await loadPlans();
      setPlans(refreshed);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memperbarui status paket."
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    const features = form.featuresText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (form.tier === "free" && (form.price_idr !== 0 || form.duration_days !== 0)) {
      setFormError("Paket tier free wajib memiliki harga Rp0 dan durasi 0 hari.");
      return;
    }
    if (form.tier === "premium" && (form.price_idr <= 0 || form.duration_days <= 0)) {
      setFormError("Paket tier premium wajib memiliki harga > 0 dan durasi > 0 hari.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (form.mode === "create") {
        await apiRequest<SubscriptionPlan>("/api/v1/admin/plans", {
          method: "POST",
          auth: true,
          body: {
            code: form.code.trim().toLowerCase(),
            name: form.name.trim(),
            description: form.description.trim(),
            tier: form.tier,
            price_idr: Number(form.price_idr),
            duration_days: Number(form.duration_days),
            max_personal_cards: Number(form.max_personal_cards),
            max_business_cards: Number(form.max_business_cards),
            allow_pastel_pack: form.allow_pastel_pack,
            allow_theme_overrides: form.allow_theme_overrides,
            features,
            sort_order: Number(form.sort_order),
            is_featured: form.is_featured,
            is_active: form.is_active,
          },
        });
      } else if (form.id) {
        await apiRequest<SubscriptionPlan>(`/api/v1/admin/plans/${form.id}`, {
          method: "PATCH",
          auth: true,
          body: {
            name: form.name.trim(),
            description: form.description.trim(),
            price_idr: Number(form.price_idr),
            duration_days: Number(form.duration_days),
            max_personal_cards: Number(form.max_personal_cards),
            max_business_cards: Number(form.max_business_cards),
            allow_pastel_pack: form.allow_pastel_pack,
            allow_theme_overrides: form.allow_theme_overrides,
            features,
            sort_order: Number(form.sort_order),
            is_featured: form.is_featured,
            is_active: form.is_active,
          },
        });
      }

      const refreshed = await loadPlans();
      setPlans(refreshed);
      setForm(null);
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Gagal menyimpan paket langganan."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell
      title="Customizer Paket Langganan"
      subtitle="Atur skema harga, durasi, kuota kartu Personal/Business, dan feature flags secara dinamis tanpa redeploy (FR-AD-06). Transaksi lama tetap aman karena harga & durasi di-snapshot saat checkout."
      action={
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-950 text-white hover:bg-zinc-800 transition cursor-pointer"
        >
          + Buat Paket Baru
        </button>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-72 rounded-2xl border border-zinc-200 bg-white animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl border bg-white p-5 flex flex-col justify-between transition ${
                plan.is_featured
                  ? "border-indigo-400 ring-1 ring-indigo-200"
                  : "border-zinc-200"
              } ${!plan.is_active ? "opacity-70" : ""}`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          plan.tier === "premium"
                            ? "bg-pink-50 text-pink-700"
                            : "bg-zinc-100 text-zinc-700"
                        }`}
                      >
                        {plan.tier}
                      </span>
                      {plan.is_featured && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-indigo-50 text-indigo-700">
                          Featured
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          plan.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-zinc-200 text-zinc-600"
                        }`}
                      >
                        {plan.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-zinc-950">
                      {plan.name}
                    </h2>
                    <code className="font-mono-jb text-[11px] text-zinc-500">
                      code: {plan.code} · order #{plan.sort_order}
                    </code>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold tracking-tight text-zinc-950">
                    {formatIDR(plan.price_idr)}
                  </span>
                  <span className="text-xs text-zinc-500">
                    {plan.duration_days > 0
                      ? `/ ${plan.duration_days} hari`
                      : "/ selamanya"}
                  </span>
                </div>

                {plan.description && (
                  <p className="mt-2 text-xs text-zinc-600 leading-relaxed">
                    {plan.description}
                  </p>
                )}

                {/* Entitlement summary */}
                <div className="mt-4 rounded-xl bg-zinc-50 border border-zinc-200/80 p-3 space-y-1.5 text-[11px] text-zinc-700">
                  <div className="flex justify-between">
                    <span>Kuota Personal Card</span>
                    <span className="font-mono-jb font-semibold">
                      {plan.max_personal_cards}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Kuota Business Card</span>
                    <span className="font-mono-jb font-semibold">
                      {plan.max_business_cards}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Pastel Pack (v1.1)</span>
                    <span className="font-semibold">
                      {plan.allow_pastel_pack ? "Diizinkan" : "Terkunci"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Theme Overrides (WCAG)</span>
                    <span className="font-semibold">
                      {plan.allow_theme_overrides ? "Diizinkan" : "Terkunci"}
                    </span>
                  </div>
                </div>

                {plan.features && plan.features.length > 0 && (
                  <ul className="mt-4 space-y-1.5 text-xs text-zinc-600">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-600 font-bold">✓</span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-zinc-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(plan)}
                  className="flex-1 px-3 py-2 rounded-lg text-xs font-medium bg-zinc-950 text-white hover:bg-zinc-800 transition cursor-pointer"
                >
                  Edit Paket
                </button>
                <button
                  type="button"
                  disabled={togglingId === plan.id}
                  onClick={() =>
                    void handleQuickPatch(plan, {
                      is_featured: !plan.is_featured,
                    })
                  }
                  className="px-2.5 py-2 rounded-lg text-xs font-medium border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                  title="Toggle Featured"
                >
                  {plan.is_featured ? "Unstar" : "Feature"}
                </button>
                <button
                  type="button"
                  disabled={togglingId === plan.id}
                  onClick={() =>
                    void handleQuickPatch(plan, { is_active: !plan.is_active })
                  }
                  className="px-2.5 py-2 rounded-lg text-xs font-medium border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                >
                  {plan.is_active ? "Arsipkan" : "Aktifkan"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Plan Modal */}
      {form && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-zinc-200 p-6 shadow-xl my-8">
            <h2 className="text-base font-semibold text-zinc-950">
              {form.mode === "create"
                ? "Buat Paket Langganan Baru"
                : `Edit Paket: ${form.name} (${form.code})`}
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Perubahan berlaku langsung untuk checkout & resolusi kuota
              pengguna baru.
            </p>

            {formError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Kode Paket (unik, slug)
                  </label>
                  <input
                    type="text"
                    required
                    disabled={form.mode === "edit"}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="mis. premium-quarterly"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-mono-jb disabled:bg-zinc-100 disabled:text-zinc-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Tier
                  </label>
                  <select
                    disabled={form.mode === "edit"}
                    value={form.tier}
                    onChange={(e) => {
                      const nextTier = e.target.value as PlanTier;
                      setForm({
                        ...form,
                        tier: nextTier,
                        price_idr:
                          nextTier === "free"
                            ? 0
                            : Math.max(1000, form.price_idr),
                        duration_days:
                          nextTier === "free"
                            ? 0
                            : Math.max(1, form.duration_days),
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white disabled:bg-zinc-100"
                  >
                    <option value="free">free (Gratis / Permanen)</option>
                    <option value="premium">premium (Berbayar)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Nama Paket
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Premium Kuartalan"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Urutan Tampil (Sort Order)
                  </label>
                  <input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) =>
                      setForm({ ...form, sort_order: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Harga (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    required
                    value={form.price_idr}
                    onChange={(e) =>
                      setForm({ ...form, price_idr: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-mono-jb"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Durasi (Hari, 0 untuk Free)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.duration_days}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        duration_days: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-mono-jb"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Maks. Personal Cards (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={form.max_personal_cards}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        max_personal_cards: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-mono-jb"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Maks. Business Cards (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={form.max_business_cards}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        max_business_cards: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-mono-jb"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Cocok untuk kreator & profesional yang ingin identitas 3D maksimal."
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Daftar Benefit (1 baris per poin)
                </label>
                <textarea
                  rows={4}
                  value={form.featuresText}
                  onChange={(e) =>
                    setForm({ ...form, featuresText: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs text-zinc-700">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.allow_pastel_pack}
                    onChange={(e) =>
                      setForm({ ...form, allow_pastel_pack: e.target.checked })
                    }
                  />
                  Izinkan Pastel Pack (Strawberry, Matcha, Lavender)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.allow_theme_overrides}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        allow_theme_overrides: e.target.checked,
                      })
                    }
                  />
                  Izinkan Theme Overrides (WCAG 2.2)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.is_featured}
                    onChange={(e) =>
                      setForm({ ...form, is_featured: e.target.checked })
                    }
                  />
                  Tandai sebagai Paket Unggulan (Featured)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) =>
                      setForm({ ...form, is_active: e.target.checked })
                    }
                  />
                  Aktifkan di halaman Langganan publik
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Menyimpan..." : "Simpan Paket"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
