export const INDONESIA_PROVINCES = [
  "Aceh",
  "Sumatera Utara",
  "Sumatera Barat",
  "Riau",
  "Kepulauan Riau",
  "Jambi",
  "Sumatera Selatan",
  "Kepulauan Bangka Belitung",
  "Bengkulu",
  "Lampung",
  "DKI Jakarta",
  "Jawa Barat",
  "Banten",
  "Jawa Tengah",
  "DI Yogyakarta",
  "Jawa Timur",
  "Bali",
  "Nusa Tenggara Barat",
  "Nusa Tenggara Timur",
  "Kalimantan Barat",
  "Kalimantan Tengah",
  "Kalimantan Selatan",
  "Kalimantan Timur",
  "Kalimantan Utara",
  "Sulawesi Utara",
  "Gorontalo",
  "Sulawesi Tengah",
  "Sulawesi Barat",
  "Sulawesi Selatan",
  "Sulawesi Tenggara",
  "Maluku",
  "Maluku Utara",
  "Papua",
  "Papua Barat",
  "Papua Barat Daya",
  "Papua Selatan",
  "Papua Tengah",
  "Papua Pegunungan",
] as const;

export type IndonesiaProvince = (typeof INDONESIA_PROVINCES)[number];

const PROVINCE_ALIASES: Record<string, IndonesiaProvince> = {
  nad: "Aceh",
  "nanggroe aceh darussalam": "Aceh",
  sumut: "Sumatera Utara",
  sumbar: "Sumatera Barat",
  kepri: "Kepulauan Riau",
  sumsel: "Sumatera Selatan",
  babel: "Kepulauan Bangka Belitung",
  "bangka belitung": "Kepulauan Bangka Belitung",
  jakarta: "DKI Jakarta",
  dki: "DKI Jakarta",
  "daerah khusus ibukota jakarta": "DKI Jakarta",
  jabar: "Jawa Barat",
  jateng: "Jawa Tengah",
  diy: "DI Yogyakarta",
  jogja: "DI Yogyakarta",
  yogyakarta: "DI Yogyakarta",
  "daerah istimewa yogyakarta": "DI Yogyakarta",
  jatim: "Jawa Timur",
  ntb: "Nusa Tenggara Barat",
  ntt: "Nusa Tenggara Timur",
  kalbar: "Kalimantan Barat",
  kalteng: "Kalimantan Tengah",
  kalsel: "Kalimantan Selatan",
  kaltim: "Kalimantan Timur",
  kaltara: "Kalimantan Utara",
  sulut: "Sulawesi Utara",
  sulteng: "Sulawesi Tengah",
  sulbar: "Sulawesi Barat",
  sulsel: "Sulawesi Selatan",
  sultra: "Sulawesi Tenggara",
  malut: "Maluku Utara",
};

const CANONICAL_BY_LOWER = new Map<string, IndonesiaProvince>(
  INDONESIA_PROVINCES.map((p) => [p.toLowerCase(), p])
);

function cleanProvinceKey(input?: string | null): string {
  if (!input) return "";
  return input
    .trim()
    .toLowerCase()
    .replace(/^provinsi\s+/i, "")
    .replace(/^prov\.?\s+/i, "")
    .replace(/\s+/g, " ");
}

/**
 * Mengembalikan nama provinsi resmi Indonesia jika cocok (termasuk singkatan seperti "Jabar", "DKI", "DIY").
 * Jika tidak ada di daftar, mengembalikan teks asli yang sudah di-trim.
 */
export function canonicalizeProvince(input?: string | null): string {
  const trimmed = input?.trim() || "";
  if (!trimmed) return "";

  const key = cleanProvinceKey(trimmed);
  const direct = CANONICAL_BY_LOWER.get(key);
  if (direct) return direct;

  const alias = PROVINCE_ALIASES[key];
  if (alias) return alias;

  return trimmed;
}

/**
 * Menormalkan nama provinsi ke bentuk huruf kecil kanonis untuk perbandingan filter wilayah.
 */
export function normalizeProvinceName(input?: string | null): string {
  const canonical = canonicalizeProvince(input);
  return cleanProvinceKey(canonical);
}

/**
 * Membandingkan apakah dua nama provinsi merujuk pada provinsi yang sama.
 */
export function isSameProvince(a?: string | null, b?: string | null): boolean {
  const normA = normalizeProvinceName(a);
  const normB = normalizeProvinceName(b);
  if (!normA || !normB) return false;
  return normA === normB;
}
