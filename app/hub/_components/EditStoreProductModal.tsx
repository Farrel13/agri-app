"use client";

import { useState } from "react";
import Image from "next/image";
import ModalDialog from "@/components/ModalDialog";
import { compressImage } from "@/lib/compressImage";
import { updateStoreProductAction } from "../actions";
import type { HubProduct, ToastMessage } from "../_types";

interface EditStoreProductModalProps {
  product: HubProduct | null;
  onClose: () => void;
  onToast: (msg: ToastMessage | null) => void;
}

interface EditStoreProductFormProps {
  product: HubProduct;
  onClose: () => void;
  onToast: (msg: ToastMessage | null) => void;
}

function EditStoreProductForm({
  product,
  onClose,
  onToast,
}: EditStoreProductFormProps) {
  const lockedOriginPrice = product.originPriceFarmer ?? product.priceFarmer;
  const lockedNormalPrice =
    product.isClearance && product.normalPriceBeforeClearance
      ? product.normalPriceBeforeClearance
      : (product.priceHub ?? lockedOriginPrice);

  const [editImage, setEditImage] = useState<File | null>(null);
  const [editPreview, setEditPreview] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [isClearance, setIsClearance] = useState<boolean>(Boolean(product.isClearance));
  const [clearanceNote, setClearanceNote] = useState<string>(product.clearanceNote || "");
  const [priceJustification, setPriceJustification] = useState<string>(
    product.priceJustification || ""
  );
  const [priceHubInput, setPriceHubInput] = useState<string>(
    String(product.priceHub || lockedOriginPrice)
  );
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleEditImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        setCompressing(true);
        const compressed = await compressImage(file, 800, 800, 0.7);
        setEditImage(compressed);
        setEditPreview(URL.createObjectURL(compressed));
      } catch (err) {
        console.error("Gagal kompres gambar:", err);
        setEditImage(file);
        setEditPreview(URL.createObjectURL(file));
      } finally {
        setCompressing(false);
      }
    }
  };

  const handleUpdateStore = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setLoading(true);
      onToast(null);

      const formData = new FormData(e.currentTarget);
      formData.set("isClearance", isClearance ? "true" : "false");
      if (isClearance) {
        formData.set("clearanceNote", clearanceNote);
      } else {
        formData.set("priceJustification", priceJustification);
        if (proofFile) {
          formData.set("priceProof", proofFile);
        }
      }
      if (editImage) {
        formData.set("image", editImage);
      }

      const res = await updateStoreProductAction(formData);

      if (res.success) {
        onToast({ type: "success", text: res.message });
        onClose();
      } else {
        onToast({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal memperbarui etalase:", err);
      onToast({
        type: "error",
        text: "Terjadi kesalahan saat memperbarui etalase toko.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center border-b border-stone-200 pb-3">
        <h1 className="font-bold text-stone-900 text-sm">Edit: {product.name}</h1>
        <button
          type="button"
          aria-label="Tutup modal edit produk"
          onClick={onClose}
          className="text-stone-400 hover:text-stone-600 text-sm cursor-pointer"
        >
          ✕
        </button>
      </div>

      <form method="POST" onSubmit={handleUpdateStore} className="space-y-3 text-xs">
        <input type="hidden" name="productId" value={product.id} />

        {/* Penguncian Harga Asal (Immutable Origin Price - Read-Only) */}
        <div className="rounded-lg border border-[#C5D7CA] bg-[#EBF1EC] p-2.5 flex items-center justify-between gap-2">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wide text-[#143628]">
              Harga Beli Asal Petani (Terkunci / Read-Only)
            </span>
            <span className="text-[11px] text-[#143628]/80">
              Ditarik otomatis dari transaksi petani — tidak dapat diubah manual
            </span>
          </div>
          <span className="text-sm font-extrabold text-[#143628] shrink-0">
            Rp {lockedOriginPrice.toLocaleString("id-ID")}
          </span>
        </div>

        <div>
          <label className="block font-medium text-stone-700 mb-1">
            Harga Jual Toko (Rp / {product.unit})
          </label>
          <input
            type="number"
            name="priceHub"
            value={priceHubInput}
            onChange={(e) => setPriceHubInput(e.target.value)}
            min={isClearance ? 1 : lockedOriginPrice}
            required
            className="w-full border border-stone-300 rounded-md p-2 outline-none focus:border-[#143628]"
          />
          {isClearance && Number(priceHubInput) < lockedOriginPrice && (
            <span className="text-[10px] text-amber-700 font-semibold mt-0.5 block">
              Mode Cut-Loss aktif: menjual Rp {(lockedOriginPrice - Number(priceHubInput)).toLocaleString("id-ID")}/{product.unit} di bawah modal asal untuk selamatkan arus kas & cegah food waste.
            </span>
          )}
        </div>

        {/* Mode Diskon Tutup / Cuci Gudang */}
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 space-y-2">
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isClearance}
              onChange={(e) => setIsClearance(e.target.checked)}
              className="mt-0.5 accent-[#143628]"
            />
            <div>
              <span className="block font-bold text-amber-900">
                Aktifkan Mode Diskon Tutup / Cuci Gudang
              </span>
              <span className="block text-[10px] text-amber-800">
                Diizinkan jual di bawah modal/batas BPS tanpa antrean admin. Harga harus di bawah harga normal terkunci (Rp {lockedNormalPrice.toLocaleString("id-ID")}).
              </span>
            </div>
          </label>
          {isClearance && (
            <input
              type="text"
              value={clearanceNote}
              onChange={(e) => setClearanceNote(e.target.value)}
              placeholder="cth: Menjelang tutup toko, stok sisa hari ini masih segar"
              className="w-full border border-amber-300 bg-white rounded-md p-2 text-xs outline-none focus:border-[#143628]"
            />
          )}
        </div>

        {!isClearance && (
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 space-y-1.5">
            <label className="block text-[11px] font-semibold text-stone-700">
              Justifikasi Harga{" "}
              <span className="font-normal text-stone-500">
                (Wajib min. 10 karakter jika di atas batas toleransi BPS/Bapanas)
              </span>
            </label>
            <input
              type="text"
              value={priceJustification}
              onChange={(e) => setPriceJustification(e.target.value)}
              placeholder="cth: Biaya angkut & penyusutan sortir meningkat"
              className="w-full border border-stone-300 bg-white rounded-md p-1.5 text-xs outline-none focus:border-[#143628]"
            />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setProofFile(e.target.files?.[0] || null)}
              className="w-full text-[10px] text-stone-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-stone-200 file:text-stone-700 cursor-pointer"
            />
          </div>
        )}

        <div>
          <label className="block font-medium text-stone-700 mb-1">
            Jumlah Stok Tersedia ({product.unit})
          </label>
          <input
            type="number"
            name="stock"
            defaultValue={product.stock}
            min="0"
            required
            className="w-full border border-stone-300 rounded-md p-2 outline-none focus:border-[#143628]"
          />
        </div>

        <div>
          <label className="block font-medium text-stone-700 mb-1">
            Keterangan Deskripsi (Opsional)
          </label>
          <textarea
            name="description"
            defaultValue={product.description || ""}
            rows={2}
            className="w-full border border-stone-300 rounded-md p-2 outline-none focus:border-[#143628] text-xs"
            placeholder="Keterangan kondisi komoditas..."
          />
        </div>

        {/* Upload Foto */}
        <div>
          <label className="block font-medium text-stone-700 mb-1">
            Perbarui Foto Komoditas
          </label>
          <input
            type="file"
            name="image"
            accept="image/*"
            onChange={handleEditImageChange}
            disabled={compressing}
            className="w-full text-xs text-stone-500 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-stone-100 file:text-stone-700 hover:file:bg-stone-200 cursor-pointer disabled:opacity-50"
          />
          {compressing && <p className="text-[10px] text-stone-500 mt-1">Mengompres foto...</p>}
          {editPreview && !compressing && (
            <div className="mt-2 relative rounded overflow-hidden border border-stone-200 w-full h-24">
              <Image
                src={editPreview}
                alt="Preview Baru"
                fill
                className="object-cover"
                unoptimized
              />
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 rounded-md border border-stone-300 text-stone-700 font-medium hover:bg-stone-50 transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={loading || compressing}
            className="flex-1 py-2 rounded-md bg-[#143628] text-white font-medium hover:bg-[#0e271d] transition cursor-pointer disabled:opacity-50"
          >
            {loading ? "Menyimpan..." : compressing ? "Mengompres..." : "Simpan Perubahan"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function EditStoreProductModal({
  product,
  onClose,
  onToast,
}: EditStoreProductModalProps) {
  return (
    <ModalDialog
      isOpen={!!product}
      onClose={onClose}
      ariaLabel="Edit Produk Toko"
      maxWidthClass="max-w-md"
    >
      {product && (
        <EditStoreProductForm
          key={product.id}
          product={product}
          onClose={onClose}
          onToast={onToast}
        />
      )}
    </ModalDialog>
  );
}
