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
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editPreview, setEditPreview] = useState<string | null>(null);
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
      <div className="flex justify-between items-center border-b border-gray-200 pb-3">
        <h1 className="font-bold text-gray-900 text-sm">Edit: {product.name}</h1>
        <button
          type="button"
          aria-label="Tutup modal edit produk"
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
        >
          ✕
        </button>
      </div>

      <form method="POST" onSubmit={handleUpdateStore} className="space-y-3 text-xs">
        <input type="hidden" name="productId" value={product.id} />

        <div>
          <label className="block font-medium text-gray-700 mb-1">
            Harga Jual Toko (Rp / {product.unit})
          </label>
          <input
            type="number"
            name="priceHub"
            defaultValue={product.priceHub || product.priceFarmer}
            min={product.priceFarmer}
            required
            className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628]"
          />
          <span className="text-[10px] text-gray-400 mt-0.5 block">
            Harga beli modal petani: Rp {product.priceFarmer.toLocaleString("id-ID")}
          </span>
        </div>

        <div>
          <label className="block font-medium text-gray-700 mb-1">
            Jumlah Stok Tersedia ({product.unit})
          </label>
          <input
            type="number"
            name="stock"
            defaultValue={product.stock}
            min="0"
            required
            className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628]"
          />
        </div>

        <div>
          <label className="block font-medium text-gray-700 mb-1">
            Keterangan Deskripsi (Opsional)
          </label>
          <textarea
            name="description"
            defaultValue={product.description || ""}
            rows={2}
            className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-xs"
            placeholder="Keterangan kondisi komoditas..."
          />
        </div>

        {/* Upload Foto */}
        <div>
          <label className="block font-medium text-gray-700 mb-1">
            Perbarui Foto Komoditas
          </label>
          <input
            type="file"
            name="image"
            accept="image/*"
            onChange={handleEditImageChange}
            disabled={compressing}
            className="w-full text-xs text-gray-500 file:mr-2 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-medium file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200 cursor-pointer disabled:opacity-50"
          />
          {compressing && <p className="text-[10px] text-gray-500 mt-1">Mengompres foto...</p>}
          {editPreview && !compressing && (
            <div className="mt-2 relative rounded overflow-hidden border border-gray-200 w-full h-24">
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
            className="flex-1 py-2 rounded-md border border-gray-300 text-gray-700 font-medium hover:bg-gray-50 transition cursor-pointer"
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
