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
      <div className="flex justify-between items-center border-b border-gray-200 pb-3">
        <h1 className="font-bold text-gray-900 text-lg">Edit Data Panen</h1>
        <button
          type="button"
          aria-label="Tutup modal edit panen"
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 text-lg font-medium cursor-pointer"
        >
          ✕
        </button>
      </div>

      <form method="POST" onSubmit={handleUpdate} className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">Nama Komoditas</label>
          <input
            type="text"
            name="name"
            required
            defaultValue={product.name}
            className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Stok Panen</label>
            <input
              type="number"
              name="stock"
              required
              min="0"
              defaultValue={product.stock}
              className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Satuan</label>
            <select
              name="unit"
              defaultValue={product.unit}
              className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] bg-white text-sm"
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
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Harga Jual Petani (Rp)
            </label>
            <input
              type="number"
              name="priceFarmer"
              required
              min="100"
              defaultValue={product.priceFarmer}
              className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Modal Tani (Rp) <span className="text-gray-400 font-normal"></span>
            </label>
            <input
              type="number"
              name="costFarmer"
              min="0"
              defaultValue={product.costFarmer || 0}
              className="w-full border border-gray-300 rounded-md p-2 outline-none focus:border-[#143628] text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">
            Perbarui Foto Panen (Opsional)
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleEditImageChange}
            className="w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-gray-100 file:text-gray-700 cursor-pointer"
          />
          {editPreview && (
            <div className="mt-2 h-28 w-full relative rounded-md overflow-hidden border border-gray-200">
              <Image src={editPreview} alt="Preview baru" fill className="object-cover" unoptimized />
            </div>
          )}
        </div>

        <div className="flex gap-3 pt-3 border-t border-gray-200">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-md"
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
