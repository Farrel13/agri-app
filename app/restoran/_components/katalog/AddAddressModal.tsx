"use client";

import ModalDialog from "@/components/ModalDialog";
import { INDONESIA_PROVINCES } from "@/lib/indonesia-provinces";

interface AddAddressModalProps {
  isOpen: boolean;
  activeProvince: string | null;
  savingAddress: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

export default function AddAddressModal({
  isOpen,
  activeProvince,
  savingAddress,
  onClose,
  onSubmit,
}: AddAddressModalProps) {
  return (
    <ModalDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Tambah Alamat Dapur atau Cabang"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        {/* Header Modal */}
        <div className="flex justify-between items-center border-b border-stone-100 pb-3">
          <h1 className="font-bold text-stone-900 text-sm">
            Tambah Alamat Dapur / Cabang
          </h1>
          <button
            type="button"
            aria-label="Tutup modal alamat"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 text-lg font-medium cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form method="POST" onSubmit={onSubmit} className="space-y-3">
          {/* Label Alamat */}
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Label Alamat
            </label>
            <input
              type="text"
              name="label"
              required
              placeholder="cth: Dapur Cabang Kemang"
              className="w-full border border-stone-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
            />
          </div>

          {/* Nama Penerima & No. WhatsApp */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Nama Penerima
              </label>
              <input
                type="text"
                name="recipientName"
                required
                placeholder="Chef / Manager"
                className="w-full border border-stone-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                No. WhatsApp
              </label>
              <input
                type="tel"
                name="phoneNumber"
                required
                placeholder="08123456789"
                className="w-full border border-stone-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
              />
            </div>
          </div>

          {/* Alamat Jalan */}
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Alamat Jalan dan No
            </label>
            <input
              type="text"
              name="street"
              required
              placeholder="Jl. Raya Kemang No. 18"
              className="w-full border border-stone-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
            />
          </div>

          {/* Kota & Provinsi */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Kota / Kab
              </label>
              <input
                type="text"
                name="city"
                required
                placeholder="Jakarta Selatan"
                className="w-full border border-stone-200 rounded-xl p-2.5 text-xs outline-none focus:border-[#143628]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Provinsi
              </label>
              <select
                name="province"
                required
                defaultValue={
                  activeProvince &&
                  (INDONESIA_PROVINCES as readonly string[]).includes(
                    activeProvince
                  )
                    ? activeProvince
                    : "DKI Jakarta"
                }
                className="w-full border border-stone-200 rounded-xl p-2.5 text-xs bg-white outline-none focus:border-[#143628]"
              >
                {INDONESIA_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tombol Aksi */}
          <div className="flex gap-2 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-xl hover:bg-stone-200 transition"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingAddress}
              className="flex-1 py-2 text-xs font-medium text-white bg-[#143628] hover:bg-[#0e271d] rounded-xl disabled:opacity-50 transition"
            >
              {savingAddress ? "Menyimpan..." : "Simpan Alamat"}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
