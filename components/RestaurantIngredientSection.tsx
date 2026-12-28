"use client";

import React, { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import ModalDialog from "@/components/ModalDialog";
import {
  addIngredientUsageToMenuAction,
  addManualIngredientAction,
  deleteMenuIngredientUsageAction,
} from "@/app/restoran/menu-actions";
import type {
  RestaurantIngredientItem,
  RestaurantMenuIngredientUsageItem,
  RestaurantMenuItem,
} from "@/lib/restaurant-finance";

interface RestaurantIngredientSectionProps {
  ingredients: RestaurantIngredientItem[];
  usages: RestaurantMenuIngredientUsageItem[];
  menus: RestaurantMenuItem[];
  onCreateMenuFromIngredient: (ing: RestaurantIngredientItem) => void;
  onNotify: (msg: { type: "success" | "error"; text: string }) => void;
}

export default function RestaurantIngredientSection({
  ingredients,
  usages,
  menus,
  onCreateMenuFromIngredient,
  onNotify,
}: RestaurantIngredientSectionProps) {
  const router = useRouter();
  const baseId = useId();

  const [submitting, setSubmitting] = useState(false);

  // Modal Pakai Bahan ke Menu yang Sudah Ada
  const [usageTargetIng, setUsageTargetIng] = useState<RestaurantIngredientItem | null>(null);
  const [usageMenuId, setUsageMenuId] = useState("");
  const [usageQty, setUsageQty] = useState("1");
  const [usageAddedStock, setUsageAddedStock] = useState("0");
  const [usageNotes, setUsageNotes] = useState("");

  // Modal Tambah Bahan Pokok Manual
  const [isAddIngOpen, setIsAddIngOpen] = useState(false);
  const [ingName, setIngName] = useState("");
  const [ingUnit, setIngUnit] = useState("kg");
  const [ingQty, setIngQty] = useState("");
  const [ingCostPerUnit, setIngCostPerUnit] = useState("");

  // Konfirmasi hapus riwayat pemakaian bahan
  const [deleteUsageTarget, setDeleteUsageTarget] =
    useState<RestaurantMenuIngredientUsageItem | null>(null);

  const totals = useMemo(() => {
    const totalRemainingValue = ingredients.reduce(
      (sum, i) => sum + Math.round(i.remainingQty * i.costPerUnit),
      0
    );
    const totalUsedHpp = usages.reduce((sum, u) => sum + u.totalCost, 0);
    const availableCount = ingredients.filter((i) => i.remainingQty > 0).length;
    return { totalRemainingValue, totalUsedHpp, availableCount };
  }, [ingredients, usages]);

  const openUsageModal = (ing: RestaurantIngredientItem) => {
    setUsageTargetIng(ing);
    setUsageMenuId(menus[0]?.id || "");
    setUsageQty(ing.remainingQty >= 1 ? "1" : String(ing.remainingQty));
    setUsageAddedStock("0");
    setUsageNotes("");
  };

  const handleSubmitUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usageTargetIng || !usageMenuId) return;

    setSubmitting(true);
    const res = await addIngredientUsageToMenuAction({
      menuId: usageMenuId,
      ingredientId: usageTargetIng.id,
      quantityUsed: Number(usageQty) || 0,
      addedStock: Number(usageAddedStock) || 0,
      notes: usageNotes,
    });
    setSubmitting(false);

    if (res.success) {
      onNotify({ type: "success", text: res.message });
      setUsageTargetIng(null);
      router.refresh();
    } else {
      onNotify({ type: "error", text: res.message });
    }
  };

  const handleAddManualIng = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await addManualIngredientAction({
      name: ingName,
      unit: ingUnit,
      purchasedQty: Number(ingQty) || 0,
      costPerUnit: Number(ingCostPerUnit) || 0,
    });
    setSubmitting(false);

    if (res.success) {
      onNotify({ type: "success", text: res.message });
      setIsAddIngOpen(false);
      setIngName("");
      setIngQty("");
      setIngCostPerUnit("");
      router.refresh();
    } else {
      onNotify({ type: "error", text: res.message });
    }
  };

  const handleConfirmDeleteUsage = async () => {
    if (!deleteUsageTarget) return;
    setSubmitting(true);
    const res = await deleteMenuIngredientUsageAction(deleteUsageTarget.id);
    setSubmitting(false);
    setDeleteUsageTarget(null);
    if (res.success) {
      onNotify({ type: "success", text: res.message });
      router.refresh();
    } else {
      onNotify({ type: "error", text: res.message });
    }
  };

  const parsedUsageQty = Math.max(0, Number(usageQty) || 0);
  const usageEstCost = usageTargetIng
    ? Math.round(parsedUsageQty * usageTargetIng.costPerUnit)
    : 0;

  return (
    <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5 shadow-2xs space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-stone-100 pb-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-stone-900 flex flex-wrap items-center gap-2">
            <span>Stok Bahan Pokok Dibeli &amp; Pemakaian HPP</span>
            <span className="text-[10px] bg-emerald-50 text-[#143628] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
              {totals.availableCount} bahan tersedia • Nilai sisa Rp{" "}
              {totals.totalRemainingValue.toLocaleString("id-ID")}
            </span>
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">
            Bahan baku dari pesanan Hub yang sudah diterima otomatis masuk ke sini. Setiap pemakaian untuk menu jual akan mengurangi sisa stok dan menjadi acuan HPP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAddIngOpen(true)}
          className="px-3 py-1.5 rounded-lg bg-white hover:bg-stone-50 text-stone-700 border border-stone-300 text-xs font-semibold transition cursor-pointer shrink-0"
        >
          + Tambah Stok Bahan Manual
        </button>
      </div>

      {ingredients.length === 0 ? (
        <div className="text-center py-8 px-4 bg-stone-50 rounded-xl border border-dashed border-stone-300 space-y-2">
          <p className="text-xs sm:text-sm font-bold text-stone-900">
            Belum ada stok bahan pokok yang tercatat
          </p>
          <p className="text-xs text-stone-600 max-w-xl mx-auto">
            Beli bahan baku di <strong>Katalog Bahan</strong> lalu konfirmasi terima barang (status{" "}
            <strong>SELESAI</strong>), atau tambahkan stok bahan manual untuk mulai merakit menu &amp; menghitung HPP.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {ingredients.map((ing) => {
            const usedQty = Math.max(
              0,
              Math.round((ing.purchasedQty - ing.remainingQty) * 1000) / 1000
            );
            const pctRemaining =
              ing.purchasedQty > 0
                ? Math.min(100, Math.round((ing.remainingQty / ing.purchasedQty) * 100))
                : 0;

            return (
              <div
                key={ing.id}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                  ing.remainingQty <= 0
                    ? "bg-stone-50 border-stone-200 opacity-80"
                    : "bg-white border-stone-200"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold text-stone-900 text-sm truncate">{ing.name}</h3>
                      <span className="text-[10px] font-mono text-stone-500 block">
                        {ing.orderNumber ? `#${ing.orderNumber}` : "Stok Dapur"} •{" "}
                        {new Date(ing.purchasedAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                        ing.remainingQty <= 0
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-emerald-50 text-[#143628] border-emerald-200"
                      }`}
                    >
                      Sisa {ing.remainingQty} {ing.unit}
                    </span>
                  </div>

                  <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#143628] transition-all"
                      style={{ width: `${pctRemaining}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-[11px] text-stone-600 pt-0.5">
                    <span>
                      Dibeli:{" "}
                      <strong className="text-stone-800">
                        {ing.purchasedQty} {ing.unit}
                      </strong>
                    </span>
                    <span className="text-right">
                      Terpakai:{" "}
                      <strong className="text-amber-800">
                        {usedQty} {ing.unit}
                      </strong>
                    </span>
                    <span>
                      Harga/unit:{" "}
                      <strong className="text-stone-800">
                        Rp {ing.costPerUnit.toLocaleString("id-ID")}
                      </strong>
                    </span>
                    <span className="text-right">
                      Nilai sisa:{" "}
                      <strong className="text-[#143628]">
                        Rp {Math.round(ing.remainingQty * ing.costPerUnit).toLocaleString("id-ID")}
                      </strong>
                    </span>
                  </div>
                </div>

                {ing.remainingQty > 0 && (
                  <div className="flex gap-1.5 pt-1 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => onCreateMenuFromIngredient(ing)}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-[#143628] hover:bg-[#0e271d] text-white text-[11px] font-bold transition cursor-pointer"
                    >
                      + Jadikan Menu Jual
                    </button>
                    {menus.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openUsageModal(ing)}
                        className="py-1.5 px-2.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold transition cursor-pointer"
                      >
                        Pakai ke Menu
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Riwayat Pemakaian Bahan Pokok sebagai Acuan HPP */}
      {usages.length > 0 && (
        <div className="pt-2 border-t border-stone-100 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-1 text-xs">
            <span className="font-bold text-stone-800">
              Riwayat Pemakaian Bahan Pokok ke Menu (Acuan HPP)
            </span>
            <span className="font-semibold text-stone-600">
              Total HPP Bahan Terpakai: Rp {totals.totalUsedHpp.toLocaleString("id-ID")}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
            {usages.map((u) => (
              <div
                key={u.id}
                className="p-2.5 rounded-lg border border-stone-100 bg-stone-50/70 flex justify-between items-center gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-stone-900 truncate">
                    {u.ingredientName} → <span className="text-[#143628]">{u.menuName}</span>
                  </div>
                  <div className="text-[11px] text-stone-600 truncate">
                    Pakai {u.quantityUsed} {u.unit} @ Rp {u.unitCost.toLocaleString("id-ID")} •{" "}
                    {new Date(u.usedAt).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-stone-900">
                    HPP Rp {u.totalCost.toLocaleString("id-ID")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeleteUsageTarget(u)}
                    className="text-stone-500 hover:text-rose-700 p-1 text-xs cursor-pointer"
                    title="Batalkan pemakaian bahan ini (stok dikembalikan)"
                    aria-label={`Hapus pemakaian ${u.ingredientName}`}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Pakai Bahan Pokok ke Menu yang Sudah Ada */}
      <ModalDialog
        isOpen={Boolean(usageTargetIng)}
        onClose={() => setUsageTargetIng(null)}
        titleId={`${baseId}-use-ing-title`}
        maxWidthClass="max-w-md"
      >
        {usageTargetIng && (
          <div className="space-y-4">
            <div className="flex justify-between items-center border-b border-stone-200 pb-3">
              <h3 id={`${baseId}-use-ing-title`} className="font-bold text-stone-900 text-sm">
                Pakai Bahan Pokok: {usageTargetIng.name}
              </h3>
              <button
                type="button"
                onClick={() => setUsageTargetIng(null)}
                className="text-stone-500 hover:text-stone-700 text-sm p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-xs flex justify-between">
              <span className="text-[#143628] font-semibold">Sisa Stok Tersedia:</span>
              <span className="font-extrabold text-[#143628]">
                {usageTargetIng.remainingQty} {usageTargetIng.unit} (@ Rp{" "}
                {usageTargetIng.costPerUnit.toLocaleString("id-ID")}/{usageTargetIng.unit})
              </span>
            </div>

            <form onSubmit={handleSubmitUsage} className="space-y-3">
              <div>
                <label
                  htmlFor={`${baseId}-usage-menu`}
                  className="block text-xs font-medium text-stone-700 mb-1"
                >
                  Pilih Menu Tujuan
                </label>
                <select
                  id={`${baseId}-usage-menu`}
                  required
                  value={usageMenuId}
                  onChange={(e) => setUsageMenuId(e.target.value)}
                  className="w-full border border-stone-300 rounded-lg p-2 text-xs bg-white outline-none focus:border-[#143628]"
                >
                  {menus.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (HPP saat ini: Rp {m.expenseAmount.toLocaleString("id-ID")})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor={`${baseId}-usage-qty`}
                    className="block text-xs font-medium text-stone-700 mb-1"
                  >
                    Jumlah Dipakai ({usageTargetIng.unit})
                  </label>
                  <input
                    id={`${baseId}-usage-qty`}
                    type="number"
                    step="0.001"
                    min="0.001"
                    max={usageTargetIng.remainingQty}
                    required
                    value={usageQty}
                    onChange={(e) => setUsageQty(e.target.value)}
                    className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${baseId}-usage-added-stock`}
                    className="block text-xs font-medium text-stone-700 mb-1"
                  >
                    Tambah Stok Jadi (Opsional)
                  </label>
                  <input
                    id={`${baseId}-usage-added-stock`}
                    type="number"
                    min="0"
                    max="100000"
                    value={usageAddedStock}
                    onChange={(e) => setUsageAddedStock(e.target.value)}
                    className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                  />
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-xs flex justify-between items-center">
                <span className="text-amber-900">Tambahan Acuan HPP Menu:</span>
                <span className="font-extrabold text-amber-900">
                  + Rp {usageEstCost.toLocaleString("id-ID")}
                </span>
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-usage-notes`}
                  className="block text-xs font-medium text-stone-700 mb-1"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id={`${baseId}-usage-notes`}
                  type="text"
                  placeholder="cth: Masak batch siang 20 potong"
                  value={usageNotes}
                  onChange={(e) => setUsageNotes(e.target.value)}
                  className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setUsageTargetIng(null)}
                  className="flex-1 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    parsedUsageQty <= 0 ||
                    parsedUsageQty > usageTargetIng.remainingQty
                  }
                  className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Menyimpan..." : "Potong Stok & Hitung HPP"}
                </button>
              </div>
            </form>
          </div>
        )}
      </ModalDialog>

      {/* Modal Tambah Stok Bahan Pokok Manual */}
      <ModalDialog
        isOpen={isAddIngOpen}
        onClose={() => setIsAddIngOpen(false)}
        titleId={`${baseId}-add-ing-title`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between items-center border-b border-stone-200 pb-3">
            <h3 id={`${baseId}-add-ing-title`} className="font-bold text-stone-900 text-sm">
              Tambah Stok Bahan Pokok Manual
            </h3>
            <button
              type="button"
              onClick={() => setIsAddIngOpen(false)}
              className="text-stone-500 hover:text-stone-700 text-sm p-1 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleAddManualIng} className="space-y-3">
            <div>
              <label
                htmlFor={`${baseId}-manual-ing-name`}
                className="block text-xs font-medium text-stone-700 mb-1"
              >
                Nama Bahan Pokok
              </label>
              <input
                id={`${baseId}-manual-ing-name`}
                type="text"
                required
                placeholder="cth: Dada Ayam Fillet / Tepung Terigu"
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label
                  htmlFor={`${baseId}-manual-ing-qty`}
                  className="block text-xs font-medium text-stone-700 mb-1"
                >
                  Jumlah Beli
                </label>
                <input
                  id={`${baseId}-manual-ing-qty`}
                  type="number"
                  step="0.001"
                  min="0.001"
                  required
                  placeholder="cth: 10"
                  value={ingQty}
                  onChange={(e) => setIngQty(e.target.value)}
                  className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>
              <div>
                <label
                  htmlFor={`${baseId}-manual-ing-unit`}
                  className="block text-xs font-medium text-stone-700 mb-1"
                >
                  Satuan
                </label>
                <input
                  id={`${baseId}-manual-ing-unit`}
                  type="text"
                  required
                  placeholder="kg / liter"
                  value={ingUnit}
                  onChange={(e) => setIngUnit(e.target.value)}
                  className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>
              <div>
                <label
                  htmlFor={`${baseId}-manual-ing-cost`}
                  className="block text-xs font-medium text-stone-700 mb-1"
                >
                  Harga/Unit (Rp)
                </label>
                <input
                  id={`${baseId}-manual-ing-cost`}
                  type="number"
                  min="0"
                  required
                  placeholder="cth: 45000"
                  value={ingCostPerUnit}
                  onChange={(e) => setIngCostPerUnit(e.target.value)}
                  className="w-full border border-stone-300 rounded-lg p-2 text-xs outline-none focus:border-[#143628]"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setIsAddIngOpen(false)}
                className="flex-1 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2 text-xs font-semibold text-white bg-[#143628] hover:bg-[#0e271d] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Menyimpan..." : "Simpan Stok Bahan"}
              </button>
            </div>
          </form>
        </div>
      </ModalDialog>

      <ConfirmDialog
        isOpen={Boolean(deleteUsageTarget)}
        title="Batalkan Pemakaian Bahan Pokok?"
        description={`Pemakaian ${deleteUsageTarget?.quantityUsed} ${deleteUsageTarget?.unit} "${deleteUsageTarget?.ingredientName}" pada "${deleteUsageTarget?.menuName}" akan dihapus, stok bahan dikembalikan, dan HPP menu dikurangi Rp ${(deleteUsageTarget?.totalCost || 0).toLocaleString("id-ID")}.`}
        confirmText="Batalkan Pemakaian"
        isDanger
        isLoading={submitting}
        onConfirm={handleConfirmDeleteUsage}
        onCancel={() => setDeleteUsageTarget(null)}
      />
    </div>
  );
}
