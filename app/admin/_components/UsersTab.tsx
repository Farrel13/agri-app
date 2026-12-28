"use client";

import { useState } from "react";
import { Role } from "@prisma/client";
import ConfirmDialog from "@/components/ConfirmDialog";
import { getRoleLabel } from "@/lib/formatters";
import { changeUserRoleAction, deleteUserAction } from "../actions";
import type { ToastMessage, UserItem } from "../_types";

interface UsersTabProps {
  userList: UserItem[];
  onUsersChange: React.Dispatch<React.SetStateAction<UserItem[]>>;
  onNotify: (msg: ToastMessage | null) => void;
}

export default function UsersTab({
  userList,
  onUsersChange,
  onNotify,
}: UsersTabProps) {
  const [searchUser, setSearchUser] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const filteredUsers = userList.filter((u) => {
    if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
    const q = searchUser.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      (u.email && u.email.toLowerCase().includes(q))
    );
  });

  const handleRoleChange = async (userId: string, newRole: Role) => {
    setLoading(true);
    onNotify(null);
    const res = await changeUserRoleAction(userId, newRole);
    setLoading(false);

    if (res.success) {
      onNotify({ text: res.message, success: true });
      onUsersChange((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
      );
    } else {
      onNotify({ text: res.message, success: false });
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setLoading(true);
    onNotify(null);
    const res = await deleteUserAction(userId);
    setLoading(false);
    setDeleteTarget(null);

    if (res.success) {
      onNotify({ text: res.message, success: true });
      onUsersChange((prev) => prev.filter((u) => u.id !== userId));
    } else {
      onNotify({ text: res.message, success: false });
    }
  };

  return (
    <>
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 space-y-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
          <input
            type="text"
            placeholder="Cari user (nama, username, email)..."
            value={searchUser}
            onChange={(e) => setSearchUser(e.target.value)}
            className="w-full sm:max-w-sm border border-stone-300 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-[#143628]"
          />

          <select
            aria-label="Filter Role Pengguna"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="border border-stone-300 rounded-xl px-3 py-2 text-xs font-semibold text-stone-700 bg-white outline-none focus:border-[#143628] cursor-pointer"
          >
            <option value="ALL">Semua Peran ({userList.length})</option>
            <option value="PETANI">Petani</option>
            <option value="HUB">Toko Hub</option>
            <option value="RESTAURANT">Restoran</option>
            <option value="PEMBELI">Pembeli Restoran</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>

        <div className="scroll-fade-x cv-auto overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-stone-500 border-b border-stone-200 text-xs font-semibold">
              <tr>
                <th className="p-3">Nama Lengkap</th>
                <th className="p-3">Username / Email</th>
                <th className="p-3">Role Saat Ini</th>
                <th className="p-3 text-center">Aktivitas</th>
                <th className="p-3 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-stone-50 transition">
                  <td className="p-3 font-semibold text-stone-800">{u.name}</td>
                  <td className="p-3 text-stone-500">
                    <div>@{u.username}</div>
                    <div className="text-xs text-stone-400">{u.email || "-"}</div>
                  </td>
                  <td className="p-3">
                    <select
                      value={u.role}
                      disabled={loading}
                      onChange={(e) => handleRoleChange(u.id, e.target.value as Role)}
                      className="text-xs font-semibold rounded-xl px-2.5 py-1.5 border border-stone-300 outline-none bg-white text-stone-700 focus:border-[#143628] cursor-pointer"
                    >
                      <option value="PETANI">{getRoleLabel("PETANI")}</option>
                      <option value="HUB">{getRoleLabel("HUB")}</option>
                      <option value="RESTAURANT">{getRoleLabel("RESTAURANT")}</option>
                      <option value="PEMBELI">{getRoleLabel("PEMBELI")}</option>
                      <option value="ADMIN">{getRoleLabel("ADMIN")}</option>
                    </select>
                  </td>
                  <td className="p-3 text-center text-xs text-stone-500">
                    {u.role === "PETANI" && `${u._count.products} Panen`}
                    {u.role === "HUB" && `${u._count.ordersAsHub} Pesanan Masuk`}
                    {u.role === "RESTAURANT" && `${u._count.ordersAsBuyer} Pesanan Dibuat`}
                    {u.role === "PEMBELI" && `Pembeli Makanan`}
                    {u.role === "ADMIN" && `Administrator`}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ id: u.id, name: u.name })}
                      disabled={loading}
                      className="text-rose-600 hover:text-rose-700 font-semibold text-xs border border-rose-200 hover:bg-rose-50 px-3 py-1.5 rounded-xl transition bg-white cursor-pointer"
                    >
                      Hapus Akun
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Hapus Akun Pengguna?"
        description={`Akun "${deleteTarget?.name}" beserta seluruh data terkait akan dihapus secara permanen dari sistem.`}
        confirmText="Hapus Akun"
        cancelText="Batal"
        isDanger
        isLoading={loading}
        onConfirm={() => {
          if (deleteTarget) handleDeleteUser(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
