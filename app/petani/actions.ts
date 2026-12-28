"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";
import { parseUploadedImageDataUri } from "@/lib/file-validator";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import {
  checkUserBlockedStatus,
  evaluateHppMarkupGuard,
  evaluatePriceDeviation,
  findServerBenchmarkForProduct,
  notifyAdminsPriceAlert,
  recordPriceAuditLog,
} from "@/lib/price-mitigation";
import { getCommodityMarketSignal } from "@/lib/supply-demand-pricing";
import { Prisma } from "@prisma/client";

export interface TambahPanenInput {
  name: string;
  stock: number;
  unit: string;
  priceFarmer: number;
  costFarmer?: number; // Estimasi modal tani per unit (Opsi A)
  costDetails?: Prisma.InputJsonValue; // Rincian kalkulasi kebutuhan tanaman
  imageUrl?: string | null;
  priceJustification?: string | null;
  priceProofUrl?: string | null;
}

// 1. Fungsi simpan produk panen baru
export async function tambahPanen(data: TambahPanenInput) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "PETANI") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit("tambah_panen", session.user.id, 5, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const {
      name,
      stock,
      unit,
      priceFarmer,
      costFarmer,
      costDetails,
      imageUrl,
      priceJustification,
      priceProofUrl,
    } = data;

    const cleanName = (name || "").trim().slice(0, 100);
    const cleanUnit = ["kg", "ton", "ikat", "karung"].includes(unit) ? unit : "kg";
    const parsedCostFarmer = Math.max(0, Math.floor(Number(costFarmer || 0)));
    const parsedPriceFarmer = Math.floor(Number(priceFarmer));

    if (
      !cleanName ||
      isNaN(stock) ||
      isNaN(priceFarmer) ||
      stock <= 0 ||
      stock > 100_000_000 ||
      parsedPriceFarmer <= 0 ||
      parsedPriceFarmer > 1_000_000_000 ||
      parsedCostFarmer > 1_000_000_000
    ) {
      return { success: false, message: "Mohon isi semua data panen dengan benar (nilai dalam batas wajar)." };
    }

    // Evaluasi Batas Toleransi Deviasi + Sinyal Supply-Demand (naik wajar saat demand tinggi & supply sedikit)
    const benchmark = await findServerBenchmarkForProduct(prisma, cleanName);
    const marketSignal = await getCommodityMarketSignal(
      prisma,
      cleanName,
      benchmark?.priceFarmer ?? parsedPriceFarmer,
      benchmark?.category ?? null
    );
    const cleanJustification = (priceJustification || "").trim().slice(0, 500) || null;
    const deviationCheck = evaluatePriceDeviation({
      price: parsedPriceFarmer,
      benchmarkPrice: benchmark?.priceFarmer ?? null,
      benchmarkSource: benchmark?.source ?? null,
      category: benchmark?.category ?? null,
      isClearance: false,
      justification: cleanJustification,
      marketSurgePct: marketSignal.fairSurgePct,
      marketConditionLabel: marketSignal.label,
    });

    if (!deviationCheck.allowed) {
      return {
        success: false,
        message: deviationCheck.errorMessage || "Harga melebihi batas toleransi wajar.",
        requiresJustification: deviationCheck.requiresJustification,
        deviationPercent: deviationCheck.deviationPercent,
      };
    }

    // Evaluasi Celah HPP Pokok (otomatis memperhitungkan kenaikan wajar supply-demand)
    const hppCheck = evaluateHppMarkupGuard({
      sellingPrice: parsedPriceFarmer,
      hppPokok: parsedCostFarmer > 0 ? parsedCostFarmer : null,
      isClearance: false,
      justification: cleanJustification,
      proofUrl: priceProofUrl || null,
      roleLabel: "Petani",
      marketSurgePct: marketSignal.fairSurgePct,
    });

    if (!hppCheck.allowed) {
      return {
        success: false,
        message: hppCheck.errorMessage || "Wajib melampirkan bukti kuat untuk margin di atas 25% dari HPP pokok.",
        requiresJustification: true,
        deviationPercent: hppCheck.hppMarkupPct,
      };
    }

    const triggersAdminAlert =
      hppCheck.triggersAdminAlert ||
      (deviationCheck.deviationPercent !== null && deviationCheck.deviationPercent > 25);
    const finalReviewStatus = triggersAdminAlert ? "PENDING_REVIEW" : deviationCheck.reviewStatus;
    const finalDeviationPct =
      hppCheck.exceeds25Pct && hppCheck.hppMarkupPct !== null
        ? hppCheck.hppMarkupPct
        : deviationCheck.deviationPercent;

    // Masa aktif panen petani bertahan berdasarkan ketersediaan stok hasil panen (tidak otomatis dihapus per 24 jam)
    await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          name: cleanName,
          stock: Math.floor(Number(stock)),
          unit: cleanUnit,
          priceFarmer: parsedPriceFarmer,
          originPriceFarmer: parsedPriceFarmer,
          costFarmer: parsedCostFarmer,
          costDetails: costDetails ?? Prisma.JsonNull,
          userId: session.user.id,
          isVerified: false,
          imageUrl: imageUrl || null,
          imageExpiresAt: null, // Panen petani tidak dihapus harian
          priceReviewStatus: finalReviewStatus,
          priceDeviationPercent: finalDeviationPct,
          priceJustification: cleanJustification,
          priceProofUrl: priceProofUrl || null,
        },
      });

      await recordPriceAuditLog(tx, {
        entityType: "PRODUCT_FARMER",
        entityName: cleanName,
        action: "INITIAL_PRICE",
        oldPrice: null,
        newPrice: parsedPriceFarmer,
        originPrice: parsedCostFarmer > 0 ? parsedCostFarmer : parsedPriceFarmer,
        benchmarkPrice: benchmark?.priceFarmer ?? null,
        benchmarkSource: benchmark?.source ?? null,
        deviationPercent: finalDeviationPct,
        isClearance: false,
        reviewStatus: finalReviewStatus,
        reason: cleanJustification || "Penetapan harga panen awal",
        proofUrl: priceProofUrl || null,
        actorId: session.user.id,
        actorRole: "PETANI",
        productId: created.id,
      });

      if (triggersAdminAlert) {
        await notifyAdminsPriceAlert(tx, {
          actorName: session.user.name || "Petani",
          actorUsername: session.user.username || session.user.id,
          actorRole: "PETANI",
          entityName: cleanName,
          hppPokok: parsedCostFarmer > 0 ? parsedCostFarmer : null,
          sellingPrice: parsedPriceFarmer,
          deviationPercent: finalDeviationPct ?? 25,
          reason: cleanJustification,
        });
      }
    });

    revalidatePath("/petani");
    revalidatePath("/hub");
    revalidatePath("/admin");
    return {
      success: true,
      message: triggersAdminAlert
        ? "Hasil panen didaftarkan dengan bukti kuat! Notifikasi pengawasan deviasi >25% telah dikirim ke Dashboard Admin."
        : "Hasil panen berhasil didaftarkan!",
    };
  } catch (error) {
    console.error("Gagal menambah produk:", error);
    return { success: false, message: "Terjadi kesalahan pada server." };
  }
}

// 2. Menerima FormData dengan uji forensik biner
export async function addProductAction(formData: FormData) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "PETANI") {
    return { success: false, message: "Akses tidak diizinkan." };
  }

  // Rate limiting: cegah spam pendaftaran panen & upload masif
  const rateCheck = await checkServerActionRateLimit("add_product", session.user.id, 5, 60 * 1000);
  if (!rateCheck.allowed) {
    return { success: false, message: rateCheck.message };
  }

  const name = formData.get("name") as string;
  const stock = Number(formData.get("stock"));
  const unit = formData.get("unit") as string;
  const priceFarmer = Number(formData.get("priceFarmer"));
  const rawCostFarmer = formData.get("costFarmer");
  const costFarmer = rawCostFarmer ? Math.max(0, Math.floor(Number(rawCostFarmer))) : 0;
  const rawCostDetails = formData.get("costDetails") as string | null;
  let costDetails: Prisma.InputJsonValue | undefined = undefined;
  if (rawCostDetails) {
    try {
      costDetails = JSON.parse(rawCostDetails);
    } catch {
      // ignore json parse error
    }
  }
  const file = formData.get("image") as File | null;
  const priceJustification = (formData.get("priceJustification") as string | null)?.trim() || null;
  const proofFile = formData.get("priceProof") as File | null;

  const uploadedImage = await parseUploadedImageDataUri(file, 1.5 * 1024 * 1024);
  if (!uploadedImage.ok) {
    return { success: false, message: uploadedImage.error };
  }

  const uploadedProof = await parseUploadedImageDataUri(proofFile, 1.5 * 1024 * 1024);
  if (!uploadedProof.ok) {
    return { success: false, message: uploadedProof.error };
  }

  return tambahPanen({
    name,
    stock,
    unit,
    priceFarmer,
    costFarmer,
    costDetails,
    imageUrl: uploadedImage.dataUri,
    priceJustification,
    priceProofUrl: uploadedProof.dataUri,
  });
}

// 3. Edit Panen oleh Petani
export async function updateProductFarmerAction(formData: FormData) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "PETANI") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit("update_product", session.user.id, 10, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const productId = formData.get("productId") as string;
    const name = (formData.get("name") as string)?.trim();
    const stock = Number(formData.get("stock"));
    const unit = formData.get("unit") as string;
    const priceFarmer = Math.floor(Number(formData.get("priceFarmer")));
    const file = formData.get("image") as File | null;
    const isClearance = formData.get("isClearance") === "true" || formData.get("isClearance") === "on";
    const clearanceNote = (formData.get("clearanceNote") as string | null)?.trim().slice(0, 200) || null;
    const priceJustification = (formData.get("priceJustification") as string | null)?.trim().slice(0, 500) || null;
    const proofFile = formData.get("priceProof") as File | null;

    if (
      !productId ||
      !name ||
      isNaN(stock) ||
      isNaN(priceFarmer) ||
      stock < 0 ||
      stock > 100_000_000 ||
      priceFarmer <= 0 ||
      priceFarmer > 1_000_000_000
    ) {
      return { success: false, message: "Data yang dimasukkan tidak valid." };
    }

    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing || existing.userId !== session.user.id) {
      return { success: false, message: "Produk panen tidak ditemukan atau bukan milik Anda." };
    }

    // Kunci harga normal sebelumnya saat Mode Diskon Tutup diaktifkan (anti diskon palsu)
    const lockedNormalPrice = isClearance
      ? existing.isClearance && existing.normalPriceBeforeClearance
        ? existing.normalPriceBeforeClearance
        : existing.priceFarmer
      : null;

    const benchmark = await findServerBenchmarkForProduct(prisma, name);
    const marketSignal = await getCommodityMarketSignal(
      prisma,
      name,
      benchmark?.priceFarmer ?? priceFarmer,
      benchmark?.category ?? null
    );
    const deviationCheck = evaluatePriceDeviation({
      price: priceFarmer,
      benchmarkPrice: benchmark?.priceFarmer ?? null,
      benchmarkSource: benchmark?.source ?? null,
      category: benchmark?.category ?? null,
      isClearance,
      normalPriceBeforeClearance: lockedNormalPrice,
      justification: priceJustification ?? existing.priceJustification,
      marketSurgePct: marketSignal.fairSurgePct,
      marketConditionLabel: marketSignal.label,
    });

    if (!deviationCheck.allowed) {
      return {
        success: false,
        message: deviationCheck.errorMessage || "Harga tidak memenuhi batas toleransi wajar.",
      };
    }

    const rawCostFarmer = formData.get("costFarmer");
    const costFarmer =
      rawCostFarmer !== null && rawCostFarmer !== "" && !isNaN(Number(rawCostFarmer))
        ? Math.min(1_000_000_000, Math.max(0, Math.floor(Number(rawCostFarmer))))
        : (existing.costFarmer || 0);

    const rawCostDetails = formData.get("costDetails") as string | null;
    let costDetails: Prisma.InputJsonValue | undefined = undefined;
    if (rawCostDetails) {
      try {
        costDetails = JSON.parse(rawCostDetails);
      } catch {
        // ignore json parse error
      }
    }

    const uploadedImage = await parseUploadedImageDataUri(file, 1.5 * 1024 * 1024);
    if (!uploadedImage.ok) {
      return { success: false, message: uploadedImage.error };
    }
    const newImageUrl = uploadedImage.dataUri ?? undefined;

    const uploadedProof = await parseUploadedImageDataUri(proofFile, 1.5 * 1024 * 1024);
    if (!uploadedProof.ok) {
      return { success: false, message: uploadedProof.error };
    }
    const newProofUrl = uploadedProof.dataUri ?? undefined;
    const effectiveProofUrl = newProofUrl ?? existing.priceProofUrl ?? null;
    const effectiveJustification = isClearance
      ? null
      : (priceJustification ?? existing.priceJustification);

    // Evaluasi Celah HPP Pokok Petani (memperhitungkan kenaikan wajar supply-demand)
    const hppCheck = evaluateHppMarkupGuard({
      sellingPrice: priceFarmer,
      hppPokok: costFarmer > 0 ? costFarmer : null,
      isClearance,
      justification: effectiveJustification,
      proofUrl: effectiveProofUrl,
      roleLabel: "Petani",
      marketSurgePct: marketSignal.fairSurgePct,
    });

    if (!hppCheck.allowed) {
      return {
        success: false,
        message: hppCheck.errorMessage || "Wajib melampirkan bukti kuat untuk margin >25% dari HPP pokok.",
      };
    }

    const triggersAdminAlert =
      !isClearance &&
      (hppCheck.triggersAdminAlert ||
        (deviationCheck.deviationPercent !== null && deviationCheck.deviationPercent > 25));
    const finalReviewStatus = triggersAdminAlert ? "PENDING_REVIEW" : deviationCheck.reviewStatus;
    const finalDeviationPct =
      hppCheck.exceeds25Pct && hppCheck.hppMarkupPct !== null
        ? hppCheck.hppMarkupPct
        : deviationCheck.deviationPercent;

    const priceChanged = existing.priceFarmer !== priceFarmer;
    const clearanceChanged = existing.isClearance !== isClearance;

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          name,
          stock: Math.floor(stock),
          unit: ["kg", "ton", "ikat", "karung"].includes(unit) ? unit : existing.unit,
          priceFarmer,
          originPriceFarmer: existing.isVerified ? existing.originPriceFarmer : priceFarmer,
          costFarmer: Math.floor(costFarmer),
          priceReviewStatus: finalReviewStatus,
          priceDeviationPercent: finalDeviationPct,
          priceJustification: effectiveJustification,
          ...(newProofUrl && { priceProofUrl: newProofUrl }),
          isClearance,
          clearanceNote: isClearance ? (clearanceNote || "Diskon tutup panen / habiskan stok") : null,
          normalPriceBeforeClearance: lockedNormalPrice,
          clearanceActivatedAt: isClearance
            ? existing.clearanceActivatedAt ?? new Date()
            : null,
          ...(costDetails !== undefined && {
            costDetails: costDetails ?? Prisma.JsonNull,
          }),
          ...(newImageUrl && {
            imageUrl: newImageUrl,
          }),
        },
      });

      if (priceChanged || clearanceChanged) {
        const auditAction =
          clearanceChanged && isClearance
            ? "CLEARANCE_ENABLED"
            : clearanceChanged && !isClearance
            ? "CLEARANCE_DISABLED"
            : "PRICE_UPDATE";

        await recordPriceAuditLog(tx, {
          entityType: "PRODUCT_FARMER",
          entityName: name,
          action: auditAction,
          oldPrice: existing.priceFarmer,
          newPrice: priceFarmer,
          originPrice: costFarmer > 0 ? costFarmer : (existing.originPriceFarmer ?? priceFarmer),
          benchmarkPrice: benchmark?.priceFarmer ?? null,
          benchmarkSource: benchmark?.source ?? null,
          deviationPercent: finalDeviationPct,
          isClearance,
          reviewStatus: finalReviewStatus,
          reason: isClearance
            ? clearanceNote || "Aktivasi Mode Diskon Tutup / Cuci Gudang Petani"
            : effectiveJustification || "Perubahan harga jual panen oleh Petani",
          proofUrl: effectiveProofUrl,
          actorId: session.user.id,
          actorRole: "PETANI",
          productId: existing.id,
        });

        if (triggersAdminAlert) {
          await notifyAdminsPriceAlert(tx, {
            actorName: session.user.name || "Petani",
            actorUsername: session.user.username || session.user.id,
            actorRole: "PETANI",
            entityName: name,
            hppPokok: costFarmer > 0 ? costFarmer : null,
            sellingPrice: priceFarmer,
            deviationPercent: finalDeviationPct ?? 25,
            reason: effectiveJustification,
          });
        }
      }
    });

    revalidatePath("/petani");
    revalidatePath("/hub");
    revalidatePath("/admin");
    return {
      success: true,
      message: isClearance
        ? `Mode Diskon Tutup aktif untuk "${name}"! Stok siap cepat terjual.`
        : triggersAdminAlert
        ? `Data panen diperbarui dengan bukti kuat! Alert deviasi >25% otomatis dikirim ke Dashboard Admin.`
        : "Data panen berhasil diperbarui!",
    };
  } catch (error) {
    console.error("Gagal mengupdate panen:", error);
    return { success: false, message: "Terjadi kesalahan saat memperbarui data." };
  }
}

// 4. Hapus Panen oleh Petani
export async function deleteProductFarmerAction(productId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "PETANI") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit("delete_product", session.user.id, 10, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const existing = await prisma.product.findUnique({
      where: { id: productId },
      include: { orderItems: true },
    });

    if (!existing || existing.userId !== session.user.id) {
      return { success: false, message: "Produk tidak ditemukan atau bukan milik Anda." };
    }

    // Jika produk sudah memiliki riwayat transaksi di OrderItem, jangan hard-delete
    if (existing.orderItems && existing.orderItems.length > 0) {
      // Set stok menjadi 0 agar tidak bisa dipesan lagi dan cabut verifikasi hub
      await prisma.product.update({
        where: { id: productId },
        data: {
          stock: 0,
          isVerified: false,
          imageExpiresAt: null,
        },
      });
      revalidatePath("/petani");
      revalidatePath("/hub");
      revalidatePath("/restoran");
      return {
        success: true,
        message: `Komoditas "${existing.name}" memiliki riwayat transaksi, stok berhasil dikosongkan (diarsipkan).`,
      };
    }

    await prisma.product.delete({
      where: { id: productId },
    });

    revalidatePath("/petani");
    revalidatePath("/hub");
    revalidatePath("/restoran");
    return { success: true, message: `Hasil panen "${existing.name}" berhasil dihapus permanen!` };
  } catch (error) {
    console.error("Gagal menghapus panen:", error);
    return { success: false, message: "Terjadi kesalahan saat menghapus data." };
  }
}

// 5. Tandai Panen Selesai / Tutup Stok Panen secara manual oleh Petani
export async function markHarvestFinishedAction(productId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "PETANI") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit("finish_harvest", session.user.id, 15, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing || existing.userId !== session.user.id) {
      return { success: false, message: "Produk tidak ditemukan atau bukan milik Anda." };
    }

    // Set stok menjadi 0 agar berstatus panen habis/selesai, serta lepaskan verifikasi hub
    await prisma.product.update({
      where: { id: productId },
      data: {
        stock: 0,
        isVerified: false,
        imageExpiresAt: null,
      },
    });

    revalidatePath("/petani");
    revalidatePath("/hub");
    revalidatePath("/restoran");
    return { success: true, message: `Panen "${existing.name}" berhasil ditandai selesai (stok ditutup).` };
  } catch (error) {
    console.error("Gagal menandai panen selesai:", error);
    return { success: false, message: "Terjadi kesalahan saat menutup stok panen." };
  }
}

// 6. Ambil semua harga acuan pangan pemerintah untuk kalkulasi & perbandingan petani
export async function getBenchmarkPricesAction() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return { success: false, message: "Akses ditolak: Silakan login terlebih dahulu.", benchmarks: [] };
    }

    const rateCheck = await checkServerActionRateLimit("get_benchmarks", session.user.id, 30, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message, benchmarks: [] };
    }

    const list = await prisma.benchmarkPrice.findMany({
      orderBy: { commodityName: "asc" },
      take: 200,
    });
    return {
      success: true,
      benchmarks: list.map((b) => ({
        id: b.id,
        commodityName: b.commodityName,
        category: b.category,
        unit: b.unit,
        priceFarmer: b.priceFarmer,
        priceConsumer: b.priceConsumer,
        source: b.source,
        region: b.region,
        notes: b.notes,
      })),
    };
  } catch (error) {
    console.error("Gagal mengambil harga acuan:", error);
    return { success: false, benchmarks: [] };
  }
}
