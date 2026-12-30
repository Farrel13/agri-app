"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";
import { parseUploadedImageDataUri } from "@/lib/file-validator";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { logServerEvent } from "@/lib/system-logger";
import {
  checkUserBlockedStatus,
  computeWeightedOriginPrice,
  evaluateHppMarkupGuard,
  evaluatePriceDeviation,
  findServerBenchmarkForProduct,
  notifyAdminsPriceAlert,
  recordPriceAuditLog,
} from "@/lib/price-mitigation";
import { getCommodityMarketSignal } from "@/lib/supply-demand-pricing";

// Verifikasi / Pembelian hasil panen petani oleh toko Hub (Mendukung Pembelian Parsial & Anti Race Condition)
export async function verifyProductAction(formData: FormData) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "HUB") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit("verify_product", session.user.id, 20, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const productId = formData.get("productId") as string;
    const priceHub = Math.floor(Number(formData.get("priceHub")));
    const rawOfferPrice = formData.get("offerPriceFarmer");
    const parsedOfferPrice =
      rawOfferPrice !== null && rawOfferPrice !== undefined && String(rawOfferPrice).trim() !== ""
        ? Math.floor(Number(rawOfferPrice))
        : null;
    const rawPaymentMethod = ((formData.get("paymentMethod") as string) || "QRIS").trim().toUpperCase();
    const allowedPaymentMethods = new Set(["QRIS", "TRANSFER_BANK", "E_WALLET", "SALDO_PENDAPATAN"]);
    const paymentMethod = allowedPaymentMethods.has(rawPaymentMethod)
      ? rawPaymentMethod
      : "QRIS";
    const paymentLabelMap: Record<string, string> = {
      QRIS: "QRIS",
      TRANSFER_BANK: "Transfer Bank",
      E_WALLET: "E-Wallet",
      SALDO_PENDAPATAN: "Saldo Pendapatan",
    };
    const paymentLabel = paymentLabelMap[paymentMethod] || "QRIS";
    const rawQuantity = formData.get("quantity");
    const description = (formData.get("description") as string)?.trim().slice(0, 500) || null;
    const priceJustification = (formData.get("priceJustification") as string | null)?.trim().slice(0, 500) || null;
    const proofFile = formData.get("priceProof") as File | null;

    if (!productId || isNaN(priceHub) || priceHub <= 0 || priceHub > 1_000_000_000) {
      return { success: false, message: "Harga jual toko harus diisi dengan benar (maks Rp 1 Miliar)." };
    }

    if (
      parsedOfferPrice !== null &&
      (isNaN(parsedOfferPrice) || parsedOfferPrice <= 0 || parsedOfferPrice > 1_000_000_000)
    ) {
      return { success: false, message: "Penawaran harga ke petani harus berupa angka positif yang valid." };
    }

    const uploadedProof = await parseUploadedImageDataUri(proofFile, 1.5 * 1024 * 1024);
    if (!uploadedProof.ok) {
      return { success: false, message: uploadedProof.error };
    }
    const proofUrl = uploadedProof.dataUri ?? null;

    const buyQuantity = rawQuantity !== null && rawQuantity !== undefined && rawQuantity !== ""
      ? Math.floor(Number(rawQuantity))
      : null;

    if (buyQuantity === null || isNaN(buyQuantity) || buyQuantity <= 0 || buyQuantity > 100_000_000) {
      return { success: false, message: "Jumlah kuantitas pembelian harus berupa bilangan bulat positif yang valid (> 0)." };
    }

    // Eksekusi transaksi atomik basis data
    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil data panen awal untuk verifikasi batasan
      const source = await tx.product.findUnique({
        where: { id: productId },
        include: { user: { select: { id: true, name: true, username: true } } },
      });

      if (!source) {
        throw new Error("NOT_FOUND:Komoditas hasil panen tidak ditemukan.");
      }

      // Pastikan komoditas adalah listing terbuka dari petani
      if (source.isVerified && source.verifiedById && source.verifiedById !== session.user.id) {
        throw new Error("ALREADY_VERIFIED:Produk ini sudah diverifikasi oleh toko Hub lain.");
      }

      const agreedPurchasePrice = parsedOfferPrice ?? source.priceFarmer;
      const totalPurchaseAmount = buyQuantity * agreedPurchasePrice;

      // Validasi harga jual Hub tidak boleh di bawah harga beli ke petani (saat pembelian awal)
      if (priceHub < agreedPurchasePrice) {
        throw new Error(
          `PRICE_TOO_LOW:Harga jual toko tidak boleh lebih rendah dari harga beli ke petani (Rp ${agreedPurchasePrice.toLocaleString("id-ID")}).`
        );
      }

      // Validasi kecukupan Saldo Pendapatan di server jika pedagang membayar pakai Saldo Pendapatan
      if (paymentMethod === "SALDO_PENDAPATAN") {
        const [paidOrders, existingExpenses] = await Promise.all([
          tx.order.findMany({
            where: {
              hubId: session.user.id,
              status: { in: ["DIPROSES_HUB", "DIKIRIM", "SELESAI"] },
            },
            include: {
              items: {
                include: {
                  product: {
                    select: { originPriceFarmer: true, priceFarmer: true },
                  },
                },
              },
            },
          }),
          tx.expense.aggregate({
            where: { userId: session.user.id },
            _sum: { amount: true },
          }),
        ]);

        let totalGrossMargin = 0;
        for (const ord of paidOrders) {
          for (const it of ord.items) {
            const farmerUnit = it.product.originPriceFarmer ?? it.product.priceFarmer;
            totalGrossMargin += it.subtotal - farmerUnit * it.quantity;
          }
        }
        const totalRecordedExpenses = existingExpenses._sum.amount ?? 0;
        const availableBalance = Math.max(0, totalGrossMargin - totalRecordedExpenses);

        if (availableBalance < totalPurchaseAmount) {
          throw new Error(
            `SALDO_TIDAK_CUKUP:Saldo pendapatan tidak mencukupi (tersedia Rp ${availableBalance.toLocaleString("id-ID")}, dibutuhkan Rp ${totalPurchaseAmount.toLocaleString("id-ID")}).`
          );
        }
      }

      // Evaluasi Asymmetric Tolerance Band + Sinyal Supply-Demand terhadap HET Konsumen BPS/Bapanas
      const benchmark = await findServerBenchmarkForProduct(tx, source.name);
      const marketSignal = await getCommodityMarketSignal(
        tx,
        source.name,
        benchmark?.priceConsumer ?? priceHub,
        benchmark?.category ?? null
      );
      const deviationCheck = evaluatePriceDeviation({
        price: priceHub,
        benchmarkPrice: benchmark?.priceConsumer ?? null,
        benchmarkSource: benchmark?.source ?? null,
        category: benchmark?.category ?? null,
        isClearance: false,
        justification: priceJustification,
        marketSurgePct: marketSignal.fairSurgePct,
        marketConditionLabel: marketSignal.label,
      });

      if (!deviationCheck.allowed) {
        throw new Error(`TOLERANCE_BREACH:${deviationCheck.errorMessage}`);
      }

      // Evaluasi Celah HPP Pokok Hub (memperhitungkan kenaikan wajar supply-demand)
      const hppCheck = evaluateHppMarkupGuard({
        sellingPrice: priceHub,
        hppPokok: agreedPurchasePrice,
        isClearance: false,
        justification: priceJustification,
        proofUrl,
        roleLabel: "Toko Hub",
        marketSurgePct: marketSignal.fairSurgePct,
      });

      if (!hppCheck.allowed) {
        throw new Error(`HPP_PROOF_REQUIRED:${hppCheck.errorMessage}`);
      }

      const triggersAdminAlert =
        hppCheck.triggersAdminAlert ||
        (deviationCheck.deviationPercent !== null && deviationCheck.deviationPercent > 25);
      const finalReviewStatus = triggersAdminAlert ? "PENDING_REVIEW" : deviationCheck.reviewStatus;
      const finalDeviationPct =
        hppCheck.exceeds25Pct && hppCheck.hppMarkupPct !== null
          ? hppCheck.hppMarkupPct
          : deviationCheck.deviationPercent;

      if (source.stock <= 0) {
        throw new Error("OUT_OF_STOCK:Stok hasil panen ini sudah habis.");
      }

      if (buyQuantity > source.stock) {
        throw new Error(
          `INSUFFICIENT_STOCK:Jumlah pembelian (${buyQuantity} ${source.unit}) melebihi stok panen yang tersedia (${source.stock} ${source.unit}).`
        );
      }

      // 2. Lakukan pengurangan stok panen petani secara ATOMIK
      // Kondisi 'stock: { gte: buyQuantity }' menjamin:
      // a. Stok tidak pernah minus (< 0)
      // b. Mencegah bentrok / race condition jika dua pedagang membeli bersamaan
      const updateResult = await tx.product.updateMany({
        where: {
          id: productId,
          stock: { gte: buyQuantity },
        },
        data: {
          stock: { decrement: buyQuantity },
        },
      });

      if (updateResult.count === 0) {
        // Terjadi bentrok dengan pedagang lain yang mengeksekusi pembelian di saat bersamaan
        const refreshed = await tx.product.findUnique({ where: { id: productId } });
        const remaining = refreshed?.stock ?? 0;
        if (remaining <= 0) {
          throw new Error("RACE_CONFLICT:Stok panen baru saja habis dibeli oleh pedagang lain.");
        }
        throw new Error(
          `RACE_CONFLICT:Stok panen baru saja dibeli pedagang lain. Sisa stok saat ini tinggal ${remaining} ${source.unit}. Silakan sesuaikan jumlah pembelian Anda.`
        );
      }

      // 3. Masukkan hasil panen yang dibeli ke etalase Toko Hub pedagang
      const hubExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      // Cek apakah Toko Hub ini sudah memiliki produk aktif untuk komoditas & petani yang sama
      const existingHubProduct = await tx.product.findFirst({
        where: {
          userId: source.userId,
          name: source.name,
          verifiedById: session.user.id,
          isVerified: true,
        },
      });

      let targetHubProductId: string;
      let lockedOriginPrice: number;
      let previousHubPrice: number | null = null;

      if (existingHubProduct) {
        // Penguncian Harga Asal (Immutable Origin Price) menggunakan rata-rata tertimbang saat restock
        const currentOrigin = existingHubProduct.originPriceFarmer ?? existingHubProduct.priceFarmer;
        lockedOriginPrice = computeWeightedOriginPrice(
          existingHubProduct.stock,
          currentOrigin,
          buyQuantity,
          agreedPurchasePrice
        );
        previousHubPrice = existingHubProduct.priceHub;

        const updatedHub = await tx.product.update({
          where: { id: existingHubProduct.id },
          data: {
            stock: { increment: buyQuantity },
            priceFarmer: lockedOriginPrice,
            originPriceFarmer: lockedOriginPrice,
            priceHub: priceHub,
            description: description || existingHubProduct.description,
            imageExpiresAt: hubExpiresAt,
            priceReviewStatus: finalReviewStatus,
            priceDeviationPercent: finalDeviationPct,
            priceJustification: priceJustification ?? existingHubProduct.priceJustification,
            ...(proofUrl && { priceProofUrl: proofUrl }),
            isClearance: false,
            clearanceNote: null,
            normalPriceBeforeClearance: null,
            clearanceActivatedAt: null,
          },
        });
        targetHubProductId = updatedHub.id;
      } else {
        // Penguncian Harga Asal (Immutable Origin Price) langsung dari transaksi pembelian petani
        lockedOriginPrice = agreedPurchasePrice;
        const createdHub = await tx.product.create({
          data: {
            name: source.name,
            description: description,
            stock: buyQuantity,
            unit: source.unit,
            priceFarmer: lockedOriginPrice,
            originPriceFarmer: lockedOriginPrice,
            costFarmer: source.costFarmer || 0,
            priceHub: priceHub,
            isVerified: true,
            userId: source.userId,
            verifiedById: session.user.id,
            imageUrl: source.imageUrl,
            imageExpiresAt: hubExpiresAt,
            priceReviewStatus: finalReviewStatus,
            priceDeviationPercent: finalDeviationPct,
            priceJustification: priceJustification,
            priceProofUrl: proofUrl,
          },
        });
        targetHubProductId = createdHub.id;
      }

      // 3b. Catat riwayat pembelian panen ke buku kas/pengeluaran Hub agar muncul di Laporan Keuangan & memotong Saldo Pendapatan
      await tx.expense.create({
        data: {
          userId: session.user.id,
          productId: targetHubProductId,
          title: `Beli Panen: ${source.name} (${buyQuantity} ${source.unit})`,
          category: "BELI_PANEN",
          amount: totalPurchaseAmount,
          notes: `Dari petani ${source.user?.name || "Mitra Tani"} @ Rp ${agreedPurchasePrice.toLocaleString("id-ID")}/${source.unit} · Metode: ${paymentLabel}`,
          date: new Date(),
        },
      });

      // Catat Jejak Audit Harga Permanen (Append-Only)
      await recordPriceAuditLog(tx, {
        entityType: "PRODUCT_HUB",
        entityName: source.name,
        action: "HUB_VERIFY_PRICE",
        oldPrice: previousHubPrice,
        newPrice: priceHub,
        originPrice: lockedOriginPrice,
        benchmarkPrice: benchmark?.priceConsumer ?? null,
        benchmarkSource: benchmark?.source ?? null,
        deviationPercent: finalDeviationPct,
        isClearance: false,
        reviewStatus: finalReviewStatus,
        reason:
          priceJustification ||
          `Penetapan harga etalase Hub (harga beli ke petani Rp ${agreedPurchasePrice.toLocaleString("id-ID")}, pembayaran ${paymentLabel})`,
        proofUrl,
        actorId: session.user.id,
        actorRole: "HUB",
        productId: targetHubProductId,
      });

      if (triggersAdminAlert) {
        await notifyAdminsPriceAlert(tx, {
          actorName: session.user.name || "Toko Hub",
          actorUsername: session.user.username || session.user.id,
          actorRole: "HUB",
          entityName: source.name,
          hppPokok: lockedOriginPrice,
          sellingPrice: priceHub,
          deviationPercent: finalDeviationPct ?? 25,
          reason: priceJustification,
        });
      }

      // 4. Kirim notifikasi sistem ke Petani
      await tx.notification.create({
        data: {
          userId: source.userId,
          title: `Panen Dibeli Toko Hub! 🛒`,
          message: `Toko Hub '${session.user.name}' membeli ${buyQuantity} ${source.unit} komoditas "${source.name}" @ Rp ${agreedPurchasePrice.toLocaleString("id-ID")}/${source.unit} (Total: Rp ${(buyQuantity * agreedPurchasePrice).toLocaleString("id-ID")}) dengan metode ${paymentLabel}.`,
          type: "PANEN_TERVERIFIKASI",
          linkUrl: "/petani",
        },
      });

      return {
        productName: source.name,
        quantity: buyQuantity,
        unit: source.unit,
        farmerName: source.user?.name || "Petani",
        reviewStatus: deviationCheck.reviewStatus,
        warningMessage: deviationCheck.warningMessage,
      };
    });

    logServerEvent({
      severity: "INFO",
      action: "HUB_BUY_HARVEST",
      message: `Toko Hub '${session.user.username}' membeli ${result.quantity} ${result.unit} '${result.productName}' dari ${result.farmerName} seharga Rp ${priceHub.toLocaleString("id-ID")}`,
      userId: session.user.id,
      endpoint: "ServerAction:verifyProductAction",
      metadata: { productId, quantity: result.quantity, priceHub },
    }).catch(() => {});

    revalidatePath("/hub");
    revalidatePath("/restoran");
    revalidatePath("/petani");
    revalidatePath("/admin");
    return {
      success: true,
      message:
        result.reviewStatus === "PENDING_REVIEW"
          ? `Berhasil membeli ${result.quantity} ${result.unit} "${result.productName}"! ${result.warningMessage || "Harga masuk antrean verifikasi admin."}`
          : `Berhasil membeli ${result.quantity} ${result.unit} "${result.productName}" dan memajangnya di etalase tokomu!`,
    };
  } catch (error: unknown) {
    const rawMessage = (error as { message?: string })?.message || "";
    if (rawMessage.includes(":")) {
      const parts = rawMessage.split(":");
      return { success: false, message: parts.slice(1).join(":") };
    }
    console.error("Error verifikasi/pembelian panen:", error);
    return { success: false, message: "Terjadi kesalahan saat memproses pembelian panen." };
  }
}

// Hub mengupdate harga / deskripsi / stok / foto bahan yang dijual di tokonya
export async function updateStoreProductAction(formData: FormData) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "HUB") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit("update_store_product", session.user.id, 15, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const productId = formData.get("productId") as string;
    const priceHub = Math.floor(Number(formData.get("priceHub")));
    const stock = Math.floor(Number(formData.get("stock")));
    const description = (formData.get("description") as string)?.trim() || null;
    const file = formData.get("image") as File | null;
    const isClearance = formData.get("isClearance") === "true" || formData.get("isClearance") === "on";
    const clearanceNote = (formData.get("clearanceNote") as string | null)?.trim().slice(0, 200) || null;
    const priceJustification = (formData.get("priceJustification") as string | null)?.trim().slice(0, 500) || null;
    const proofFile = formData.get("priceProof") as File | null;

    if (
      !productId ||
      isNaN(priceHub) ||
      isNaN(stock) ||
      priceHub <= 0 ||
      priceHub > 1_000_000_000 ||
      stock < 0 ||
      stock > 100_000_000
    ) {
      return { success: false, message: "Data harga atau kuantitas stok tidak valid." };
    }

    // Pastikan produk adalah milik toko Hub yang bersangkutan
    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing || existing.verifiedById !== session.user.id) {
      return { success: false, message: "Anda tidak berhak mengubah produk ini." };
    }

    // Penguncian Harga Asal (Immutable Origin Price): selalu baca dari database, tidak pernah bisa diubah pedagang
    const lockedOriginPrice = existing.originPriceFarmer ?? existing.priceFarmer;

    // Jika BUKAN Mode Diskon Tutup, harga jual Hub tetap dijaga minimal >= harga beli asal petani.
    // Jika Mode Diskon Tutup (Clearance) aktif, Hub diizinkan jual di bawah modal (cut-loss) untuk menyelamatkan cashflow & cegah food waste!
    if (!isClearance && priceHub < lockedOriginPrice) {
      return {
        success: false,
        message: `Harga jual toko tidak boleh lebih rendah dari harga beli asal petani terkunci (Rp ${lockedOriginPrice.toLocaleString("id-ID")}). Jika ingin obral tutup toko / cut-loss, aktifkan "Mode Diskon Tutup".`,
      };
    }

    // Kunci harga normal sebelumnya sebelum diskon (anti diskon palsu)
    const lockedNormalPrice = isClearance
      ? existing.isClearance && existing.normalPriceBeforeClearance
        ? existing.normalPriceBeforeClearance
        : (existing.priceHub ?? lockedOriginPrice)
      : null;

    const benchmark = await findServerBenchmarkForProduct(prisma, existing.name);
    const marketSignal = await getCommodityMarketSignal(
      prisma,
      existing.name,
      benchmark?.priceConsumer ?? priceHub,
      benchmark?.category ?? null
    );
    const deviationCheck = evaluatePriceDeviation({
      price: priceHub,
      benchmarkPrice: benchmark?.priceConsumer ?? null,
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
        message: deviationCheck.errorMessage || "Harga melebihi batas toleransi wajar.",
      };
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

    // Evaluasi Celah HPP Pokok Hub (memperhitungkan kenaikan wajar supply-demand)
    const hppCheck = evaluateHppMarkupGuard({
      sellingPrice: priceHub,
      hppPokok: lockedOriginPrice,
      isClearance,
      justification: effectiveJustification,
      proofUrl: effectiveProofUrl,
      roleLabel: "Toko Hub",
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

    const storeExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const priceChanged = existing.priceHub !== priceHub;
    const clearanceChanged = existing.isClearance !== isClearance;

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          priceHub,
          stock,
          description,
          imageExpiresAt: storeExpiresAt,
          // Pastikan originPriceFarmer terisi jika data lama belum memilikinya
          originPriceFarmer: lockedOriginPrice,
          priceReviewStatus: finalReviewStatus,
          priceDeviationPercent: finalDeviationPct,
          priceJustification: effectiveJustification,
          ...(newProofUrl && { priceProofUrl: newProofUrl }),
          isClearance,
          clearanceNote: isClearance ? (clearanceNote || "Cuci gudang menjelang tutup toko") : null,
          normalPriceBeforeClearance: lockedNormalPrice,
          clearanceActivatedAt: isClearance
            ? existing.clearanceActivatedAt ?? new Date()
            : null,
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
          entityType: "PRODUCT_HUB",
          entityName: existing.name,
          action: auditAction,
          oldPrice: existing.priceHub,
          newPrice: priceHub,
          originPrice: lockedOriginPrice,
          benchmarkPrice: benchmark?.priceConsumer ?? null,
          benchmarkSource: benchmark?.source ?? null,
          deviationPercent: finalDeviationPct,
          isClearance,
          reviewStatus: finalReviewStatus,
          reason: isClearance
            ? clearanceNote || "Aktivasi Mode Diskon Tutup / Cuci Gudang Hub"
            : effectiveJustification || "Perubahan harga etalase oleh Hub",
          proofUrl: effectiveProofUrl,
          actorId: session.user.id,
          actorRole: "HUB",
          productId: existing.id,
        });

        if (triggersAdminAlert) {
          await notifyAdminsPriceAlert(tx, {
            actorName: session.user.name || "Toko Hub",
            actorUsername: session.user.username || session.user.id,
            actorRole: "HUB",
            entityName: existing.name,
            hppPokok: lockedOriginPrice,
            sellingPrice: priceHub,
            deviationPercent: finalDeviationPct ?? 25,
            reason: effectiveJustification,
          });
        }
      }
    });

    revalidatePath("/hub");
    revalidatePath("/restoran");
    revalidatePath("/admin");
    return {
      success: true,
      message: isClearance
        ? `Mode Diskon Tutup aktif untuk "${existing.name}" (Rp ${priceHub.toLocaleString("id-ID")}/${existing.unit})!`
        : triggersAdminAlert
        ? `Perubahan etalase disimpan dengan bukti kuat! Alert deviasi >25% otomatis dikirim ke Dashboard Admin.`
        : "Perubahan etalase toko berhasil disimpan!",
    };
  } catch (error) {
    console.error("Error update produk toko:", error);
    return { success: false, message: "Gagal memperbarui produk." };
  }
}

// Cabut produk dari etalase toko Hub (panen petani tetap aman & utuh)
export async function removeStoreProductAction(productId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "HUB") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit("remove_store_product", session.user.id, 15, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const existing = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!existing || existing.verifiedById !== session.user.id) {
      return { success: false, message: "Produk tidak ditemukan di etalase Anda." };
    }

    // Cabut dari etalase Hub tanpa menghapus data komoditas asli milik petani
    await prisma.product.update({
      where: { id: productId },
      data: {
        isVerified: false,
        verifiedById: null,
        priceHub: null,
        imageExpiresAt: null,
      },
    });

    logServerEvent({
      severity: "INFO",
      action: "HUB_REMOVE_PRODUCT",
      message: `Toko Hub '${session.user.username}' menurunkan komoditas '${existing.name}' dari etalase`,
      userId: session.user.id,
      endpoint: "ServerAction:removeStoreProductAction",
      metadata: { productId, name: existing.name },
    }).catch(() => {});

    revalidatePath("/hub");
    revalidatePath("/restoran");
    return { success: true, message: `Bahan "${existing.name}" berhasil diturunkan dari etalase tokomu.` };
  } catch (error) {
    console.error("Gagal menurunkan produk:", error);
    return { success: false, message: "Terjadi kesalahan saat menurunkan produk." };
  }
}
