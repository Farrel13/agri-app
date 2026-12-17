"use client";

interface WafSimulatorPanelProps {
  disabled: boolean;
  onSimulateAttack: (attackType: string) => void;
}

const WAF_SIMULATION_SCENARIOS = [
  {
    type: "SQLI",
    label: "Uji Injeksi SQL (UNION SELECT)",
    className: "text-rose-700 border-rose-200",
  },
  {
    type: "XSS",
    label: "Uji XSS Payload (<script>)",
    className: "text-amber-700 border-amber-200",
  },
  {
    type: "PATH_TRAVERSAL",
    label: "Uji Path Traversal (../../etc/passwd)",
    className: "text-purple-700 border-purple-200",
  },
  {
    type: "RATE_LIMIT",
    label: "Uji Rate Limit (Flood 15 Req)",
    className: "text-orange-700 border-orange-200",
  },
  {
    type: "MAGIC_BYTES",
    label: "Uji Magic Bytes (Polyglot Fake JPG)",
    className: "text-indigo-700 border-indigo-200",
  },
  {
    type: "SSRF",
    label: "Uji SSRF (Cloud Metadata IP)",
    className: "text-red-700 border-red-200",
  },
  {
    type: "UNAUTHORIZED_ADMIN",
    label: "Uji Akses Admin Ilegal (UNAUTHORIZED_ADMIN_ACCESS)",
    className: "text-rose-800 border-rose-300",
  },
] as const;

export default function WafSimulatorPanel({
  disabled,
  onSimulateAttack,
}: WafSimulatorPanelProps) {
  return (
    <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-md space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <span>Simulator Pengujian Pertahanan WAF</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px]">
              Mode Pengujian / Evaluasi TA
            </span>
          </h3>
          <p className="text-[11px] text-slate-500">
            Uji respon dan pencatatan WAF secara langsung terhadap skenario serangan keamanan umum.
          </p>
        </div>
        <span className="text-[11px] text-slate-400">Klik tombol untuk memicu simulasi:</span>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {WAF_SIMULATION_SCENARIOS.map((scenario) => (
          <button
            key={scenario.type}
            type="button"
            onClick={() => onSimulateAttack(scenario.type)}
            disabled={disabled}
            className={`px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-slate-100 border rounded-md transition shadow-sm cursor-pointer disabled:opacity-50 ${scenario.className}`}
          >
            {scenario.label}
          </button>
        ))}
      </div>
    </div>
  );
}
