"use client";

import { useEffect, useId, useRef } from "react";
import { isLoopbackIp, isValidIpAddress, normalizeIpAddress } from "@/lib/waf-ip";
import type { SerializedSystemLog } from "../../_types";
import { getSeverityBadge } from "../../_utils";

interface LogPayloadDialogProps {
  log: SerializedSystemLog | null;
  blockedIpSet: Set<string>;
  blockingIpLoading: boolean;
  onClose: () => void;
  onBlockIp: (
    rawIp: string,
    reason?: string,
    actionType?: string,
    durationHours?: number | null
  ) => Promise<void>;
  onUnblockIp: (target: { id?: string; ipAddress: string }) => Promise<void>;
}

export default function LogPayloadDialog({
  log,
  blockedIpSet,
  blockingIpLoading,
  onClose,
  onBlockIp,
  onUnblockIp,
}: LogPayloadDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const backdropPressRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (log && !dialog.open) {
      dialog.showModal();
    } else if (!log && dialog.open) {
      dialog.close();
    }
  }, [log]);

  const cleanModalIp = log ? normalizeIpAddress(log.ipAddress) : "";
  const canBlockModalIp = Boolean(
    cleanModalIp && isValidIpAddress(cleanModalIp) && !isLoopbackIp(cleanModalIp)
  );
  const isModalIpBlocked = Boolean(cleanModalIp && blockedIpSet.has(cleanModalIp));

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const r = dialog.getBoundingClientRect();
        backdropPressRef.current =
          e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      }}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || !backdropPressRef.current) return;
        backdropPressRef.current = false;
        const r = dialog.getBoundingClientRect();
        const isOutside =
          e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        if (isOutside) {
          onClose();
        }
      }}
      className="m-auto bg-white rounded-lg border border-stone-200 max-w-xl w-[calc(100%-2rem)] p-0 shadow-xl backdrop:bg-black/50 backdrop:backdrop-blur-[1px] fixed inset-0"
    >
      {log && (
        <div className="p-4 space-y-3">
          <div className="flex justify-between items-center border-b pb-2">
            <div>
              <h1 id={titleId} className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <span>Inspeksi Rincian Payload Log</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[10px] border ${getSeverityBadge(
                    log.severity
                  )}`}
                >
                  {log.severity}
                </span>
              </h1>
              <p className="text-[11px] text-stone-500 font-mono mt-0.5">
                ID: {log.id} | Aksi: {log.action}
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup Inspeksi Payload"
              onClick={onClose}
              className="text-stone-400 hover:text-stone-600 p-1 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div>
              <span className="font-semibold text-stone-700">Pesan:</span>
              <p className="text-stone-900 mt-0.5">{log.message}</p>
            </div>

            {log.endpoint && (
              <div>
                <span className="font-semibold text-stone-700">Target Endpoint / Path:</span>
                <p className="text-stone-800 font-mono text-[11px] bg-stone-50 p-1.5 rounded mt-0.5">
                  {log.method || "HTTP"} {log.endpoint}
                </p>
              </div>
            )}

            {log.ipAddress && (
              <div>
                <span className="font-semibold text-stone-700">Alamat IP Client:</span>
                <div className="flex items-center gap-2 mt-0.5">
                  <p className="text-stone-800 font-mono text-[11px]">{log.ipAddress}</p>
                  {isModalIpBlocked && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-300 text-[10px] font-bold">
                      SUDAH DIBLOKIR WAF
                    </span>
                  )}
                </div>
              </div>
            )}

            {log.userAgent && (
              <div>
                <span className="font-semibold text-stone-700">User Agent:</span>
                <p className="text-stone-600 font-mono text-[10px] bg-stone-50 p-1.5 rounded mt-0.5 break-all">
                  {log.userAgent}
                </p>
              </div>
            )}

            <div>
              <span className="font-semibold text-stone-700">Raw Metadata / Sanitized Payload:</span>
              <pre className="bg-stone-900 text-emerald-300 p-3 rounded text-[11px] font-mono overflow-x-auto max-h-56 mt-1">
                {JSON.stringify(log.metadata ?? {}, null, 2)}
              </pre>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t">
            {canBlockModalIp &&
              (isModalIpBlocked ? (
                <button
                  type="button"
                  disabled={blockingIpLoading}
                  onClick={() => onUnblockIp({ ipAddress: cleanModalIp })}
                  className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-semibold text-xs rounded-md transition cursor-pointer disabled:opacity-50"
                >
                  {blockingIpLoading ? "Memproses..." : `Cabut Blokir (${cleanModalIp})`}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={blockingIpLoading}
                  onClick={() =>
                    onBlockIp(
                      cleanModalIp,
                      `Diblokir dari Inspeksi Log WAF: ${log.action} (${log.endpoint || "-"})`,
                      log.action,
                      null
                    )
                  }
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-md transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {blockingIpLoading ? "Memblokir..." : `Blokir IP Ini (${cleanModalIp})`}
                </button>
              ))}
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium text-xs rounded-md transition cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
