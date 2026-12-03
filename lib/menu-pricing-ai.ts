export interface MenuPricingAiIngredientInput {
  name: string;
  quantityUsed: number;
  unit: string;
  unitCost: number;
  totalCost: number;
}

export interface MenuPricingAiRequest {
  menuName: string;
  category: string;
  yieldUnit: "porsi" | "pcs" | "potong";
  portionProduced: number;
  ingredients: MenuPricingAiIngredientInput[];
  extraCost: number;
  totalBatchHpp: number;
  hppPerUnit: number;
}

export interface MenuPricingAiOption {
  tier: "EKONOMIS" | "IDEAL" | "PREMIUM";
  label: string;
  pricePerUnit: number;
  pricePerMenu: number;
  menuBundleLabel: string;
  marginPercent: number;
  profitPerUnit: number;
  bepUnits: number;
  reason: string;
}

export interface MenuPricingAiResponse {
  source: "GEMINI_AI" | "FORMULA_FALLBACK";
  modelUsed?: string;
  summary: string;
  hppPerUnit: number;
  totalBatchHpp: number;
  yieldUnit: "porsi" | "pcs" | "potong";
  options: MenuPricingAiOption[];
}

export function roundNiceRupiah(amount: number): number {
  const safe = Math.max(500, Math.round(amount));
  if (safe <= 5000) {
    return Math.ceil(safe / 500) * 500;
  }
  return Math.ceil(safe / 1000) * 1000;
}

export function buildFallbackPricingOptions(
  req: MenuPricingAiRequest
): MenuPricingAiResponse {
  const hpp = Math.max(0, Math.round(req.hppPerUnit));
  const batchHpp = Math.max(0, Math.round(req.totalBatchHpp));
  const unit = req.yieldUnit;
  const bundleQty = unit === "pcs" ? 3 : unit === "potong" ? 2 : 1;

  const tiers: Array<{
    tier: "EKONOMIS" | "IDEAL" | "PREMIUM";
    label: string;
    markup: number;
    reason: string;
  }> = [
    {
      tier: "EKONOMIS",
      label: "Opsi Ekonomis (Cepat Laku)",
      markup: 1.25,
      reason: `Harga terjangkau (+25% di atas HPP) untuk menarik pembeli harian dan perputaran stok cepat.`,
    },
    {
      tier: "IDEAL",
      label: "Opsi Ideal (Rekomendasi Seimbang)",
      markup: 1.45,
      reason: `Margin sehat (+45% dari HPP) untuk menutup biaya bahan pokok, operasional dapur, dan laba bersih.`,
    },
    {
      tier: "PREMIUM",
      label: "Opsi Premium (Margin Maksimal)",
      markup: 1.75,
      reason: `Cocok untuk menu andalan atau pemesanan aplikasi/pesan-antar dengan margin lebih tebal.`,
    },
  ];

  const options: MenuPricingAiOption[] = tiers.map((t) => {
    const rawUnitPrice = hpp > 0 ? roundNiceRupiah(hpp * t.markup) : 5000;
    const pricePerUnit = Math.max(hpp + 500, rawUnitPrice);
    const pricePerMenu =
      bundleQty > 1 ? roundNiceRupiah(pricePerUnit * bundleQty * 0.95) : pricePerUnit;
    const profitPerUnit = pricePerUnit - hpp;
    const marginPercent =
      pricePerUnit > 0 ? Math.round((profitPerUnit / pricePerUnit) * 1000) / 10 : 0;
    const bepUnits =
      pricePerUnit > 0 && batchHpp > 0 ? Math.ceil(batchHpp / pricePerUnit) : 0;

    return {
      tier: t.tier,
      label: t.label,
      pricePerUnit,
      pricePerMenu,
      menuBundleLabel:
        bundleQty > 1 ? `Paket 1 Menu (${bundleQty} ${unit})` : `Per 1 ${unit}`,
      marginPercent,
      profitPerUnit,
      bepUnits,
      reason: t.reason,
    };
  });

  return {
    source: "FORMULA_FALLBACK",
    summary: `HPP per ${unit} adalah Rp ${hpp.toLocaleString("id-ID")} dari total modal batch Rp ${batchHpp.toLocaleString("id-ID")} untuk ${req.portionProduced} ${unit}.`,
    hppPerUnit: hpp,
    totalBatchHpp: batchHpp,
    yieldUnit: unit,
    options,
  };
}

export function buildMenuPricingPrompt(req: MenuPricingAiRequest): string {
  const ingLines =
    req.ingredients.length > 0
      ? req.ingredients
          .map(
            (i) =>
              `- ${i.name}: ${i.quantityUsed} ${i.unit} @ Rp ${i.unitCost.toLocaleString("id-ID")} = Rp ${i.totalCost.toLocaleString("id-ID")}`
          )
          .join("\n")
      : "- Tidak ada rincian bahan baku terlampir (total modal diinput langsung)";

  return `Kamu adalah konsultan HPP & strategi harga menu restoran/UMKM kuliner Indonesia.
Analisa data menu berikut dan berikan 3 opsi harga jual (EKONOMIS, IDEAL, PREMIUM) dalam Rupiah yang realistis di pasar Indonesia (bulatkan rapi ke kelipatan Rp 500 atau Rp 1.000).

Data Menu:
- Nama Menu: ${req.menuName || "Menu Baru"}
- Kategori: ${req.category}
- Satuan Hasil: ${req.yieldUnit} (pcs / potong / porsi)
- Jumlah Hasil Produksi Batch: ${req.portionProduced} ${req.yieldUnit}
- Rincian Bahan Pokok Terpakai:
${ingLines}
- Biaya Tambahan (bumbu/gas/kemasan/tenaga): Rp ${req.extraCost.toLocaleString("id-ID")}
- Total HPP Batch: Rp ${req.totalBatchHpp.toLocaleString("id-ID")}
- HPP per ${req.yieldUnit}: Rp ${req.hppPerUnit.toLocaleString("id-ID")}

Aturan wajib:
1. "pricePerUnit" adalah harga jual per 1 ${req.yieldUnit} (harus > HPP per ${req.yieldUnit}).
2. "pricePerMenu" adalah harga jual per 1 menu/porsi/paket di etalase:
   - Jika satuan hasil adalah "pcs" atau "potong", buat "menuBundleLabel" misalnya "Paket 1 Menu (isi 3 pcs)" atau "1 Porsi (isi 2 potong)" dengan "pricePerMenu" yang masuk akal untuk isi tersebut.
   - Jika satuan hasil adalah "porsi", buat "menuBundleLabel" = "Per 1 porsi" dengan "pricePerMenu" = "pricePerUnit" (atau paket hemat jika relevan).
3. Balas HANYA JSON valid dengan struktur persis ini:
{
  "summary": "ringkasan analisis HPP dan strategi harga 1-2 kalimat dalam Bahasa Indonesia",
  "options": [
    {
      "tier": "EKONOMIS",
      "label": "Opsi Ekonomis (...)",
      "pricePerUnit": 10000,
      "pricePerMenu": 10000,
      "menuBundleLabel": "Per 1 porsi",
      "reason": "alasan singkat 1 kalimat"
    },
    {
      "tier": "IDEAL",
      "label": "Opsi Ideal (Rekomendasi)",
      "pricePerUnit": 12000,
      "pricePerMenu": 12000,
      "menuBundleLabel": "Per 1 porsi",
      "reason": "alasan singkat 1 kalimat"
    },
    {
      "tier": "PREMIUM",
      "label": "Opsi Premium (...)",
      "pricePerUnit": 15000,
      "pricePerMenu": 15000,
      "menuBundleLabel": "Per 1 porsi",
      "reason": "alasan singkat 1 kalimat"
    }
  ]
}`;
}

export function normalizeAiPricingJson(
  rawText: string,
  req: MenuPricingAiRequest,
  modelUsed: string
): MenuPricingAiResponse | null {
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as {
      summary?: string;
      options?: Array<{
        tier?: string;
        label?: string;
        pricePerUnit?: number;
        pricePerMenu?: number;
        menuBundleLabel?: string;
        reason?: string;
      }>;
    };

    if (!parsed || !Array.isArray(parsed.options) || parsed.options.length === 0) {
      return null;
    }

    const hpp = Math.max(0, Math.round(req.hppPerUnit));
    const batchHpp = Math.max(0, Math.round(req.totalBatchHpp));
    const allowedTiers = ["EKONOMIS", "IDEAL", "PREMIUM"] as const;

    const normalizedOptions: MenuPricingAiOption[] = parsed.options
      .slice(0, 3)
      .map((opt, idx) => {
        const tier = allowedTiers.includes(opt.tier as (typeof allowedTiers)[number])
          ? (opt.tier as (typeof allowedTiers)[number])
          : allowedTiers[idx] || "IDEAL";

        const rawUnit = Math.floor(Number(opt.pricePerUnit) || 0);
        const pricePerUnit = Math.max(hpp + 500, roundNiceRupiah(rawUnit || hpp * 1.35));
        const rawMenu = Math.floor(Number(opt.pricePerMenu) || 0);
        const pricePerMenu = Math.max(pricePerUnit, roundNiceRupiah(rawMenu || pricePerUnit));
        const profitPerUnit = pricePerUnit - hpp;
        const marginPercent =
          pricePerUnit > 0 ? Math.round((profitPerUnit / pricePerUnit) * 1000) / 10 : 0;
        const bepUnits =
          pricePerUnit > 0 && batchHpp > 0 ? Math.ceil(batchHpp / pricePerUnit) : 0;

        return {
          tier,
          label: String(opt.label || `Opsi ${tier}`).slice(0, 60),
          pricePerUnit,
          pricePerMenu,
          menuBundleLabel: String(
            opt.menuBundleLabel || `Per 1 ${req.yieldUnit}`
          ).slice(0, 50),
          marginPercent,
          profitPerUnit,
          bepUnits,
          reason: String(opt.reason || "Rekomendasi harga berdasarkan HPP dan margin.").slice(
            0,
            200
          ),
        };
      });

    return {
      source: "GEMINI_AI",
      modelUsed,
      summary: String(
        parsed.summary ||
          `Rekomendasi harga jual dari Gemini AI berdasarkan HPP Rp ${hpp.toLocaleString("id-ID")}/${req.yieldUnit}.`
      ).slice(0, 400),
      hppPerUnit: hpp,
      totalBatchHpp: batchHpp,
      yieldUnit: req.yieldUnit,
      options: normalizedOptions,
    };
  } catch {
    return null;
  }
}
