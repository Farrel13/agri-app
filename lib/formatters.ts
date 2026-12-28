export function formatRelativeTime(date: Date | string | null | undefined): string {
  if (!date) return "-";
  const now = Date.now();
  const target = new Date(date).getTime();
  if (isNaN(target)) return "-";

  const diffMs = now - target;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSec < 45) return "Baru saja";
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  if (diffHours < 24) return `${diffHours} jam lalu`;
  if (diffDays === 1) return "Kemarin";
  if (diffDays < 7) return `${diffDays} hari lalu`;

  return new Date(date).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

export function formatRupiah(amount: number): string {
  return "Rp " + (amount || 0).toLocaleString("id-ID");
}

export function getOrderStatusInfo(status: string): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "MENUNGGU_PEMBAYARAN":
      return {
        label: "Menunggu Pembayaran",
        badgeClass: "bg-amber-50 text-amber-800 border border-amber-200",
      };
    case "DIPROSES_HUB":
      return {
        label: "Diproses Hub",
        badgeClass: "bg-blue-50 text-blue-800 border border-blue-200",
      };
    case "DIKIRIM":
      return {
        label: "Dalam Pengiriman",
        badgeClass: "bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA]",
      };
    case "SELESAI":
      return {
        label: "Selesai",
        badgeClass: "bg-[#143628] text-white border border-[#143628]",
      };
    case "DIBATALKAN":
      return {
        label: "Dibatalkan",
        badgeClass: "bg-rose-50 text-rose-700 border border-rose-200",
      };
    default:
      return {
        label: status,
        badgeClass: "bg-stone-100 text-stone-700 border border-stone-200",
      };
  }
}

export function getRoleLabel(role?: string | null): string {
  switch (role) {
    case "PETANI":
      return "Petani";
    case "HUB":
      return "Toko Hub";
    case "RESTAURANT":
      return "Restoran";
    case "PEMBELI":
      return "Pembeli Restoran";
    case "ADMIN":
      return "Admin";
    default:
      return role || "Pengguna";
  }
}
