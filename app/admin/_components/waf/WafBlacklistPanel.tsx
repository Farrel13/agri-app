"use client";

import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import type { SerializedBlockedIp } from "../../_types";
import { formatTime } from "../../_utils";

interface WafBlacklistPanelProps {
  blockedIps: SerializedBlockedIp[];
  blockingIpLoading: boolean;
  onRefresh: () => void;
  onBlockIp: (
    rawIp: string,
    reason?: string,
    actionType?: string,
    durationHours?: number | null
  ) => Promise<void>;
  onUnblockIp: (target: { id?: string; ipAddress: string }) => Promise<void>;
}

export default function WafBlacklistPanel({
  blockedIps,
  blockingIpLoading,
  onRefresh,
  onBlockIp,
  onUnblockIp,
}: WafBlacklistPanelProps) {
  const [manualBlockIp, setManualBlockIp] = useState("");
  const [manualBlockReason, setManualBlockReason] = useState("");
  const [manualBlockDuration, setManualBlockDuration] = useState<string>("PERMANENT");
  const [unblockTarget, setUnblockTarget] = useState<{ id?: string; ipAddress: string } | null>(
    null
  );

  const handleManualBlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const durationHours =
      manualBlockDuration === "PERMANENT" ? null : Number(manualBlockDuration);
    await onBlockIp(
      manualBlockIp,
      manualBlockReason.trim() || "Diblokir manual melalui panel Blacklist WAF",
      "MANUAL_ADMIN_BLOCK",
      durationHours
    );
    setManualBlockIp("");
    setManualBlockReason("");
  };

  const handleConfirmUnblock = async () => {
    if (!unblockTarget) return;
    await onUnblockIp(unblockTarget);
    setUnblockTarget(null);
  };

  return (
    <>
      <div className="bg-white rounded-md border border-stone-200 p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-stone-900 flex items-center gap-2">
              <span>Daftar Hitam IP WAF (Pre-check Blacklist)</span>
              <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                {blockedIps.length} Aktif
              </span>
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Setiap request diperiksa pada tahap awal WAF berdasarkan header IP terkunci platform (
              <code className="font-mono text-[10px] bg-stone-100 px-1 rounded">x-real-ip</code> /{" "}
              <code className="font-mono text-[10px] bg-stone-100 px-1 rounded">
                cf-connecting-ip
              </code>
              ) sebelum inspeksi payload maupun otorisasi.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={blockingIpLoading}
            className="px-3 py-1.5 text-xs font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-md transition cursor-pointer self-start md:self-auto"
          >
            Refresh Blacklist
          </button>
        </div>

        {/* Form Blokir IP Manual Instan */}
        <form
          onSubmit={handleManualBlockSubmit}
          className="grid grid-cols-1 md:grid-cols-12 gap-2 bg-rose-50/40 border border-rose-100 p-3 rounded-md"
        >
          <input
            type="text"
            required
            placeholder="Alamat IP (cth: 103.53.20.241)"
            value={manualBlockIp}
            onChange={(e) => setManualBlockIp(e.target.value)}
            className="md:col-span-3 border border-stone-300 bg-white rounded-md px-3 py-1.5 text-xs font-mono outline-none focus:border-rose-600"
          />
          <input
            type="text"
            placeholder="Alasan blokir (opsional)..."
            value={manualBlockReason}
            onChange={(e) => setManualBlockReason(e.target.value)}
            className="md:col-span-5 border border-stone-300 bg-white rounded-md px-3 py-1.5 text-xs outline-none focus:border-rose-600"
          />
          <select
            aria-label="Durasi Blokir IP"
            value={manualBlockDuration}
            onChange={(e) => setManualBlockDuration(e.target.value)}
            className="md:col-span-2 border border-stone-300 bg-white rounded-md px-2.5 py-1.5 text-xs outline-none focus:border-rose-600 cursor-pointer"
          >
            <option value="PERMANENT">Permanen</option>
            <option value="1">1 Jam</option>
            <option value="24">24 Jam</option>
            <option value="168">7 Hari</option>
          </select>
          <button
            type="submit"
            disabled={blockingIpLoading}
            className="md:col-span-2 px-3 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-md transition cursor-pointer disabled:opacity-50"
          >
            {blockingIpLoading ? "Memblokir..." : "+ Blokir IP"}
          </button>
        </form>

        {/* Tabel IP Terblokir */}
        <div className="scroll-fade-x cv-auto overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-stone-500 border-b border-stone-200 font-medium">
              <tr>
                <th className="p-2.5">Alamat IP</th>
                <th className="p-2.5">Sumber</th>
                <th className="p-2.5">Pemicu & Alasan</th>
                <th className="p-2.5 text-center">Hit Diblokir</th>
                <th className="p-2.5">Berlaku Hingga</th>
                <th className="p-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {blockedIps.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-5 text-center text-stone-400">
                    Belum ada IP yang masuk daftar hitam WAF. Anda dapat memblokir IP secara manual di atas atau langsung dari modal Inspeksi Payload Log.
                  </td>
                </tr>
              ) : (
                blockedIps.map((item) => (
                  <tr key={item.id} className="hover:bg-rose-50/30 transition">
                    <td className="p-2.5 font-mono font-bold text-rose-700 whitespace-nowrap">
                      {item.ipAddress}
                    </td>
                    <td className="p-2.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          item.source === "AUTO_BAN"
                            ? "bg-amber-100 text-amber-800 border-amber-300"
                            : "bg-rose-100 text-rose-800 border-rose-300"
                        }`}
                      >
                        {item.source === "AUTO_BAN" ? "AUTO-BAN" : "MANUAL"}
                      </span>
                    </td>
                    <td className="p-2.5 text-stone-700">
                      <div className="font-medium text-stone-900">{item.reason}</div>
                      <div className="text-[10px] text-stone-400 font-mono">
                        {item.actionType || "MANUAL_ADMIN_BLOCK"}
                        {item.blockedBy?.username ? ` • oleh @${item.blockedBy.username}` : ""}
                      </div>
                    </td>
                    <td className="p-2.5 text-center font-mono font-semibold text-stone-700">
                      {item.hitCount}x
                    </td>
                    <td className="p-2.5 text-[11px] text-stone-600 whitespace-nowrap">
                      {item.expiresAt ? (
                        formatTime(item.expiresAt)
                      ) : (
                        <span className="font-semibold text-rose-700">Permanen</span>
                      )}
                    </td>
                    <td className="p-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setUnblockTarget({ id: item.id, ipAddress: item.ipAddress })
                        }
                        disabled={blockingIpLoading}
                        className="px-2.5 py-1 text-[11px] font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-md transition cursor-pointer disabled:opacity-50"
                      >
                        Buka Blokir
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        isOpen={!!unblockTarget}
        title="Cabut Blokir Alamat IP?"
        description={`Alamat IP "${unblockTarget?.ipAddress}" akan dihapus dari daftar hitam WAF dan dapat kembali mengakses platform.`}
        confirmText="Buka Blokir IP"
        cancelText="Batal"
        isLoading={blockingIpLoading}
        onConfirm={handleConfirmUnblock}
        onCancel={() => setUnblockTarget(null)}
      />
    </>
  );
}
