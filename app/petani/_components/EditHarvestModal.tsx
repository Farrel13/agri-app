"use client";

import { useState } from "react";
import Image from "next/image";
import { updateProductFarmerAction } from "../actions";
import { compressImage } from "@/lib/compressImage";
import ModalDialog from "@/components/ModalDialog";
import type { Product, ToastMessage } from "../_types";

interface EditHarvestModalProps {
  product: Product | null;
  onClose: () => void;
  onMessage: (msg: ToastMessage | null) => void;
}

interface EditHarvestFormProps {
  product: Product;
  onClose: () => void;
  onMessage: (msg: ToastMessage | null) => void;
}

function EditHarvestForm({ product, onClose, onMessage }: EditHarvestFormProps) {
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editPreview, setEditPreview] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [isClearance, setIsClearance] = useState<boolean>(Boolean(product.isClearance));
  const [clearanceNote, setClearanceNote] = useState<string>(product.clearanceNote || "");
  const [priceJustification, setPriceJustification] = useState<string>(
    product.priceJustification || ""
  );
  const [priceFarmerInput, setPriceFarmerInput] = useState<string>(String(product.priceFarmer));
  const [compressing, setCompressing] = useState(false);
  const [loading, setLoading] = useState(false);

  const lockedNormalPrice =
    product.isClearance && product.normalPriceBeforeClearance
      ? product.normalPriceBeforeClearance
      : product.priceFarmer;

  const handleEditImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        setCompressing(true);
        const compressed = await compressImage(file, 800, 800, 0.7);
        setEditImage(compressed);
        setEditPreview(URL.createObjectURL(compressed));
      } catch (err) {
        console.error("Gagal kompres:", err);
        setEditImage(file);
        setEditPreview(URL.createObjectURL(file));
      } finally {
        setCompressing(false);
      }
    }
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setLoading(true);
      onMessage(null);

      const formData = new FormData(e.currentTarget);
      formData.append("productId", product.id);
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
        formData.append("image", editImage);
      }

      const res = await updateProductFarmerAction(formData);

      if (res.success) {
        onMessage({ type: "success", text: res.message });
        onClose();
      } else {
        onMessage({ type: "error", text: res.message });
      }
    } catch (err) {
      console.error("Gagal memperbarui panen:", err);
      onMessage({
        type: "error",
        text: "Terjadi kesalahan saat memperbarui panen. Silakan coba lagi.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center border-b border-stone-200 pb-3">
        <h1 className="font-bold text-stone-900 text-lg">Edit Data Panen</h1>
        <button
          type="button"
          aria-label="Tutup modal edit panen"
          onClick={onClose}
          className="text-stone-400 hover:text-stone-600 text-lg font-medium cursor-pointer"
        >
          ✕
        </button>
      </div>

      <form method="POST" onSubmit={handleUpdate} className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Nama Komoditas</label>
          <input
            type="text"
            name="name"
            required
            defaultValue={product.name}
            className="w-full border border-stone-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Stok Panen</label>
            <input
              type="number"
              name="stock"
              required
              min="0"
              defaultValue={product.stock}
              className="w-full border border-stone-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">Satuan</label>
            <select
              name="unit"
              defaultValue={product.unit}
              className="w-full border border-stone-300 rounded-md p-2 outline-none focus:border-[#143628] bg-white text-sm"
            >
              <option value="kg">kg (Kilogram)</option>
              <option value="ton">ton</option>
              <option value="ikat">ikat</option>
              <option value="karung">karung</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Harga Jual Petani (Rp)
            </label>
            <input
              type="number"
              name="priceFarmer"
              required
              min="100"
              value={priceFarmerInput}
              onChange={(e) => setPriceFarmerInput(e.target.value)}
              className="w-full border border-stone-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Modal Tani (Rp) <span className="text-stone-400 font-normal"></span>
            </label>
            <input
              type="number"
              name="costFarmer"
              min="0"
              defaultValue={product.costFarmer || 0}
              className="w-full border border-stone-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
            />
          </div>
        </div>

        {/* Mode Diskon Tutup / Cuci Gudang (Anti Food Waste) */}
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isClearance}
              onChange={(e) => setIsClearance(e.target.checked)}
              className="mt-0.5 accent-[#143628]"
            />
            <div>
              <span className="block text-xs font-bold text-amber-900">
                Aktifkan Mode Diskon Tutup / Cuci Gudang (Anti Food Waste)
              </span>
              <span className="block text-[11px] text-amber-800/90">
                Bebas batas bawah acuan BPS tanpa antrean admin. Harga harus lebih rendah dari harga normal terkunci (Rp {lockedNormalPrice.toLocaleString("id-ID")}).
              </span>
            </div>
          </label>
          {isClearance && (
            <input
              type="text"
              value={clearanceNote}
              onChange={(e) => setClearanceNote(e.target.value)}
              placeholder="cth: Panen sore, habiskan stok untuk tutup biaya operasional"
              className="w-full border border-amber-300 bg-white rounded-md p-2 text-xs outline-none focus:border-[#143628]"
            />
          )}
        </div>

        {/* Justifikasi & Bukti Nota bila harga di atas batas toleransi BPS */}
        {!isClearance && (
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 space-y-2">
            <label className="block text-[11px] font-semibold text-stone-700">
              Catatan Justifikasi Harga{" "}
              <span className="font-normal text-stone-500">
                (Wajib diisi min. 10 karakter jika harga melebihi batas wajar BPS/Bapanas)
              </span>
            </label>
            <input
              type="text"
              value={priceJustification}
              onChange={(e) => setPriceJustification(e.target.value)}
              placeholder="cth: Biaya pupuk & angkut naik, kualitas organik Grade A"
              className="w-full border border-stone-300 bg-white rounded-md p-2 text-xs outline-none focus:border-[#143628]"
            />
            <div>
              <label className="block text-[11px] text-stone-600 mb-1">
                Unggah Bukti Nota Pupuk/Ongkir (Opsional)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                className="w-full text-[11px] text-stone-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-stone-200 file:text-stone-700 cursor-pointer"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Perbarui Foto Panen (Opsional)
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleEditImageChange}
            className="w-full text-xs text-stone-500 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-stone-100 file:text-stone-700 cursor-pointer"
          />
          {editPreview && (
            <div className="mt-2 h-28 w-full relative rounded-md overflow-hidden border border-stone-200">
              <Image src={editPreview} alt="Preview baru" fill className="object-cover" unoptimized />
            </div>
          )}
        </div>

        <div className="flex gap-3 pt-3 border-t border-stone-200">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 hover:bg-stone-200 rounded-md"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={loading || compressing}
            className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-md disabled:opacity-50"
          >
            {loading ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function EditHarvestModal({
  product,
  onClose,
  onMessage,
}: EditHarvestModalProps) {
  return (
    <ModalDialog
      isOpen={!!product}
      onClose={onClose}
      ariaLabel="Edit Data Panen"
      maxWidthClass="max-w-lg"
    >
      {product && (
        <EditHarvestForm
          key={product.id}
          product={product}
          onClose={onClose}
          onMessage={onMessage}
        />
      )}
    </ModalDialog>
  );
}
