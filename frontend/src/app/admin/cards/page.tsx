"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/admin-shell";
import { apiRequest, ApiError } from "@/lib/api-client";
import type { Card, ModerationStatus, PaginationMeta } from "@/types/api";

export default function AdminCardsPage() {
  const [cards, setCards] = useState<Card[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [cardType, setCardType] = useState("");
  const [modStatus, setModStatus] = useState("");
  const [publishedFilter, setPublishedFilter] = useState("");
  const [page, setPage] = useState(1);

  // Moderation modal state
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [draftStatus, setDraftStatus] = useState<ModerationStatus>("active");
  const [draftNote, setDraftNote] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchCards = useCallback(
    async (params: {
      q: string;
      cardType: string;
      modStatus: string;
      publishedFilter: string;
      page: number;
    }) => {
      const sp = new URLSearchParams();
      sp.set("page", String(params.page));
      sp.set("limit", "20");
      if (params.q.trim()) sp.set("q", params.q.trim());
      if (params.cardType) sp.set("card_type", params.cardType);
      if (params.modStatus) sp.set("moderation_status", params.modStatus);
      if (params.publishedFilter) sp.set("is_published", params.publishedFilter);

      return apiRequest<Card[], PaginationMeta>(
        `/api/v1/admin/cards?${sp.toString()}`,
        { auth: true }
      );
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchCards({
          q: query,
          cardType,
          modStatus,
          publishedFilter,
          page,
        });
        if (!cancelled) {
          setCards(res.data ?? []);
          setMeta(res.meta ?? null);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat daftar kartu."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchCards, query, cardType, modStatus, publishedFilter, page]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setQuery(searchInput);
  };

  const openModerationModal = (card: Card) => {
    setEditingCard(card);
    setDraftStatus(card.moderation_status);
    setDraftNote(card.moderation_note ?? "");
    setError(null);
  };

  const handleSaveModeration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;

    setSaving(true);
    setError(null);
    try {
      const trimmedNote = draftNote.trim();
      const res = await apiRequest<Card>(
        `/api/v1/admin/cards/${editingCard.id}/moderation`,
        {
          method: "PATCH",
          auth: true,
          body: {
            moderation_status: draftStatus,
            moderation_note: trimmedNote || null,
          },
        }
      );
      setCards((prev) =>
        prev.map((c) => (c.id === editingCard.id ? res.data : c))
      );
      setEditingCard(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal menyimpan keputusan moderasi."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell
      title="Moderasi Kartu"
      subtitle="Pantau seluruh kartu Personal & Business; ubah moderation_status (active / flagged / suspended) secara independen dari status publish user (FR-AD-03)."
    >
      {/* Filters */}
      <form
        onSubmit={handleSearch}
        className="rounded-2xl border border-zinc-200 bg-white p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Cari slug kartu..."
          className="lg:col-span-2 px-3 py-2 rounded-lg border border-zinc-200 text-xs focus:outline-none focus:border-zinc-950"
        />

        <select
          value={cardType}
          onChange={(e) => {
            setLoading(true);
            setPage(1);
            setCardType(e.target.value);
          }}
          className="px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white focus:outline-none focus:border-zinc-950"
        >
          <option value="">Semua Tipe</option>
          <option value="personal">Personal</option>
          <option value="business">Business</option>
        </select>

        <select
          value={modStatus}
          onChange={(e) => {
            setLoading(true);
            setPage(1);
            setModStatus(e.target.value);
          }}
          className="px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white focus:outline-none focus:border-zinc-950"
        >
          <option value="">Semua Moderasi</option>
          <option value="active">Active</option>
          <option value="flagged">Flagged</option>
          <option value="suspended">Suspended</option>
        </select>

        <div className="flex gap-2">
          <select
            value={publishedFilter}
            onChange={(e) => {
              setLoading(true);
              setPage(1);
              setPublishedFilter(e.target.value);
            }}
            className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white focus:outline-none focus:border-zinc-950"
          >
            <option value="">Semua Publikasi</option>
            <option value="true">Published</option>
            <option value="false">Draft</option>
          </select>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-zinc-950 text-white text-xs font-medium hover:bg-zinc-800 transition cursor-pointer"
          >
            Cari
          </button>
        </div>
      </form>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                <th className="px-4 py-3">Slug & Nama</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Publikasi</th>
                <th className="px-4 py-3">Moderasi</th>
                <th className="px-4 py-3">Catatan Moderasi</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-zinc-500"
                  >
                    Memuat daftar kartu...
                  </td>
                </tr>
              ) : cards.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-zinc-500"
                  >
                    Tidak ada kartu ditemukan.
                  </td>
                </tr>
              ) : (
                cards.map((c) => {
                  const displayName =
                    c.card_data?.display_name || "(Tanpa nama)";
                  const isLive =
                    c.is_published && c.moderation_status === "active";
                  return (
                    <tr key={c.id} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-zinc-950">
                          {displayName}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-mono-jb text-[11px] text-zinc-500">
                            /{c.slug}
                          </span>
                          {isLive && (
                            <Link
                              href={`/${c.slug}`}
                              target="_blank"
                              className="text-[11px] text-indigo-600 hover:underline"
                            >
                              Buka ↗
                            </Link>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 text-zinc-700 capitalize">
                          {c.card_type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                            c.is_published
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-zinc-100 text-zinc-600"
                          }`}
                        >
                          {c.is_published ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <ModerationBadge status={c.moderation_status} />
                      </td>
                      <td className="px-4 py-3.5 text-zinc-600 max-w-xs truncate">
                        {c.moderation_note || "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openModerationModal(c)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-medium border border-zinc-200 bg-white text-zinc-800 hover:bg-zinc-100 transition cursor-pointer"
                        >
                          Moderasi
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {meta && meta.total_pages > 1 && (
          <div className="px-4 py-3 border-t border-zinc-200 flex items-center justify-between text-xs text-zinc-600">
            <span>
              Halaman {meta.page} dari {meta.total_pages} · Total {meta.total}{" "}
              kartu
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page >= meta.total_pages}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Moderation Modal */}
      {editingCard && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-zinc-200 p-6 shadow-xl">
            <h2 className="text-base font-semibold text-zinc-950">
              Moderasi Kartu /{editingCard.slug}
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Kartu berstatus <code className="font-mono-jb">suspended</code>{" "}
              akan otomatis mengembalikan 404 pada halaman publik dan tidak bisa
              dipublikasikan ulang oleh pemiliknya.
            </p>

            <form onSubmit={handleSaveModeration} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Status Moderasi
                </label>
                <select
                  value={draftStatus}
                  onChange={(e) =>
                    setDraftStatus(e.target.value as ModerationStatus)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs bg-white focus:outline-none focus:border-zinc-950"
                >
                  <option value="active">Active (Aman & diizinkan tayang)</option>
                  <option value="flagged">Flagged (Ditandai untuk review)</option>
                  <option value="suspended">
                    Suspended (Ditangguhkan dari publik)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                  Catatan Moderasi (Opsional, maks. 500 karakter)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Misal: Mengandung tautan phishing atau pelanggaran ketentuan layanan..."
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 text-xs focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCard(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Menyimpan..." : "Simpan Moderasi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

function ModerationBadge({ status }: { status: ModerationStatus }) {
  const styles: Record<ModerationStatus, string> = {
    active: "bg-emerald-50 text-emerald-700",
    flagged: "bg-amber-50 text-amber-800",
    suspended: "bg-red-50 text-red-700",
  };
  return (
    <span
      className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${styles[status]}`}
    >
      {status}
    </span>
  );
}
