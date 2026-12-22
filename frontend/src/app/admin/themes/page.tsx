"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin-shell";
import { apiRequest, ApiError } from "@/lib/api-client";
import type { IconSet, ThemePack, ThemePreset, ThemeTokens } from "@/types/api";

const DEFAULT_NEW_TOKENS: ThemeTokens = {
  swatch: "#E5E7EB",
  stage_bg: "#F4F5F7",
  canvas_dot: "#D4D7DD",
  page_ink: "#111827",
  card_bg: "#FFFFFF",
  surface_bg: "#F8F9FA",
  chip_bg: "#F1F3F5",
  ink: "#111827",
  accent: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  cta_bg: "#111827",
  cta_ink: "#FFFFFF",
  charm_bg: "#F3F4F6",
  motif: "none",
  qr_fill: "#111827",
  edge_3d: {
    top: "#F3F4F6",
    side: "#D1D5DB",
    bottom: "#9CA3AF",
  },
};

interface PresetFormState {
  mode: "create" | "edit";
  id?: string;
  pack_id: string;
  slug: string;
  name: string;
  tier_label: string;
  font_display: string;
  font_body: string;
  font_meta: string;
  icon_set: IconSet;
  card_radius_px: number;
  inner_radius_px: number;
  sort_order: number;
  is_active: boolean;
  tokensText: string;
}

export default function AdminThemesPage() {
  const [packs, setPacks] = useState<ThemePack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [form, setForm] = useState<PresetFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadPacks = async () => {
    const res = await apiRequest<ThemePack[]>("/api/v1/admin/themes", {
      auth: true,
    });
    return res.data ?? [];
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await loadPacks();
        if (!cancelled) {
          setPacks(data);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat katalog tema."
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
    const firstPackId = packs[0]?.id ?? "";
    setFormError(null);
    setForm({
      mode: "create",
      pack_id: firstPackId,
      slug: "",
      name: "",
      tier_label: "Default Pack",
      font_display: "Inter",
      font_body: "Inter",
      font_meta: "JetBrains Mono",
      icon_set: "geo",
      card_radius_px: 16,
      inner_radius_px: 10,
      sort_order: 10,
      is_active: true,
      tokensText: JSON.stringify(DEFAULT_NEW_TOKENS, null, 2),
    });
  };

  const openEditModal = (preset: ThemePreset) => {
    setFormError(null);
    setForm({
      mode: "edit",
      id: preset.id,
      pack_id: preset.pack_id,
      slug: preset.slug,
      name: preset.name,
      tier_label: preset.tier_label,
      font_display: preset.font_display,
      font_body: preset.font_body,
      font_meta: preset.font_meta,
      icon_set: preset.icon_set,
      card_radius_px: preset.card_radius_px,
      inner_radius_px: preset.inner_radius_px,
      sort_order: preset.sort_order,
      is_active: preset.is_active,
      tokensText: JSON.stringify(preset.tokens, null, 2),
    });
  };

  const handleToggleActive = async (preset: ThemePreset) => {
    setTogglingId(preset.id);
    setError(null);
    try {
      await apiRequest<ThemePreset>(
        `/api/v1/admin/themes/presets/${preset.id}`,
        {
          method: "PATCH",
          auth: true,
          body: { is_active: !preset.is_active },
        }
      );
      const refreshed = await loadPacks();
      setPacks(refreshed);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal mengubah status aktif preset."
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    let parsedTokens: unknown;
    try {
      parsedTokens = JSON.parse(form.tokensText);
      if (
        !parsedTokens ||
        typeof parsedTokens !== "object" ||
        Array.isArray(parsedTokens)
      ) {
        setFormError("Tokens harus berupa JSON object yang valid.");
        return;
      }
    } catch {
      setFormError("Format JSON tokens tidak valid.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        pack_id: form.pack_id,
        slug: form.slug.trim().toLowerCase(),
        name: form.name.trim(),
        tier_label: form.tier_label.trim(),
        font_display: form.font_display.trim(),
        font_body: form.font_body.trim(),
        font_meta: form.font_meta.trim(),
        icon_set: form.icon_set,
        card_radius_px: Number(form.card_radius_px),
        inner_radius_px: Number(form.inner_radius_px),
        sort_order: Number(form.sort_order),
        is_active: form.is_active,
        tokens: parsedTokens,
      };

      if (form.mode === "create") {
        await apiRequest<ThemePreset>("/api/v1/admin/themes/presets", {
          method: "POST",
          auth: true,
          body: payload,
        });
      } else if (form.id) {
        await apiRequest<ThemePreset>(
          `/api/v1/admin/themes/presets/${form.id}`,
          {
            method: "PATCH",
            auth: true,
            body: payload,
          }
        );
      }

      const refreshed = await loadPacks();
      setPacks(refreshed);
      setForm(null);
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : "Gagal menyimpan preset tema."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell
      title="Manajemen Tema v1.1"
      subtitle="Kelola Theme Packs, status aktif preset, tipografi, radius, dan JSON design tokens (FR-AD-04)."
      action={
        <button
          type="button"
          onClick={openCreateModal}
          disabled={packs.length === 0}
          className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-40 transition cursor-pointer"
        >
          + Tambah Preset Tema
        </button>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-44 rounded-2xl border border-zinc-200 bg-white animate-pulse" />
          <div className="h-44 rounded-2xl border border-zinc-200 bg-white animate-pulse" />
        </div>
      ) : (
        <div className="space-y-6">
          {packs.map((pack) => (
            <section
              key={pack.id}
              className="rounded-2xl border border-zinc-200 bg-white overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-zinc-950">
                      {pack.name}
                    </h2>
                    <span className="font-mono-jb text-[11px] text-zinc-500">
                      ({pack.slug})
                    </span>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                    pack.tier_required === "premium"
                      ? "bg-pink-50 text-pink-700 border border-pink-200"
                      : "bg-zinc-100 text-zinc-700 border border-zinc-200"
                  }`}
                >
                  Tier: {pack.tier_required}
                </span>
              </div>

              <div className="divide-y divide-zinc-100">
                {pack.presets.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-zinc-500">
                    Belum ada preset di pack ini.
                  </div>
                ) : (
                  pack.presets.map((preset) => (
                    <div
                      key={preset.id}
                      className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-zinc-50/70"
                    >
                      <div className="flex items-center gap-3.5">
                        <div
                          className="h-10 w-10 rounded-xl border border-zinc-300 shrink-0 shadow-inner"
                          style={{
                            backgroundColor:
                              preset.tokens?.card_bg ||
                              preset.tokens?.swatch ||
                              "#FFFFFF",
                            boxShadow: `inset 0 0 0 3px ${
                              preset.tokens?.accent || "#111827"
                            }`,
                          }}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-zinc-950">
                              {preset.name}
                            </span>
                            <code className="font-mono-jb text-[11px] text-zinc-500">
                              {preset.slug}
                            </code>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                preset.is_active
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-zinc-200 text-zinc-600"
                              }`}
                            >
                              {preset.is_active ? "Aktif" : "Nonaktif"}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-zinc-500 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>
                              Font: {preset.font_display} / {preset.font_body} /{" "}
                              {preset.font_meta}
                            </span>
                            <span>Icon: {preset.icon_set}</span>
                            <span>
                              Radius: {preset.card_radius_px}px /{" "}
                              {preset.inner_radius_px}px
                            </span>
                            <span>Urutan: #{preset.sort_order}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(preset)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-100 transition cursor-pointer"
                        >
                          Edit Preset
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === preset.id}
                          onClick={() => void handleToggleActive(preset)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                            preset.is_active
                              ? "border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-200"
                              : "bg-emerald-600 text-white hover:bg-emerald-700"
                          }`}
                        >
                          {togglingId === preset.id
                            ? "..."
                            : preset.is_active
                              ? "Nonaktifkan"
                              : "Aktifkan"}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Create / Edit Preset Modal */}
      {form && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-zinc-200 p-6 shadow-xl my-8">
            <h2 className="text-base font-semibold text-zinc-950">
              {form.mode === "create"
                ? "Tambah Preset Tema Baru"
                : `Edit Preset: ${form.name}`}
            </h2>

            {formError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmitForm} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Theme Pack
                  </label>
                  <select
                    value={form.pack_id}
                    onChange={(e) =>
                      setForm({ ...form, pack_id: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white"
                  >
                    {packs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.tier_required})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Slug Preset (lowercase, strip)
                  </label>
                  <input
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    placeholder="mis. cobalt-ink"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs font-mono-jb"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Nama Preset
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Paper Light"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Tier Label
                  </label>
                  <input
                    type="text"
                    value={form.tier_label}
                    onChange={(e) =>
                      setForm({ ...form, tier_label: e.target.value })
                    }
                    placeholder="Default Pack / Pastel Pack"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Font Display
                  </label>
                  <input
                    type="text"
                    required
                    value={form.font_display}
                    onChange={(e) =>
                      setForm({ ...form, font_display: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Font Body
                  </label>
                  <input
                    type="text"
                    required
                    value={form.font_body}
                    onChange={(e) =>
                      setForm({ ...form, font_body: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Font Meta
                  </label>
                  <input
                    type="text"
                    required
                    value={form.font_meta}
                    onChange={(e) =>
                      setForm({ ...form, font_meta: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Icon Set
                  </label>
                  <select
                    value={form.icon_set}
                    onChange={(e) =>
                      setForm({ ...form, icon_set: e.target.value as IconSet })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white"
                  >
                    <option value="geo">geo (Utilitarian 1.5px)</option>
                    <option value="strawberry">strawberry</option>
                    <option value="matcha">matcha</option>
                    <option value="lavender">lavender</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Card Radius (px)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={40}
                    value={form.card_radius_px}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        card_radius_px: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Inner Radius (px)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={32}
                    value={form.inner_radius_px}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        inner_radius_px: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Sort Order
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
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Design Tokens (JSON)
                </label>
                <textarea
                  rows={8}
                  value={form.tokensText}
                  onChange={(e) =>
                    setForm({ ...form, tokensText: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-[11px] font-mono-jb leading-relaxed"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) =>
                    setForm({ ...form, is_active: e.target.checked })
                  }
                />
                Aktifkan preset ini di katalog publik
              </label>

              <div className="flex justify-end gap-2 pt-2">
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
                  {saving ? "Menyimpan..." : "Simpan Preset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
