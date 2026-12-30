"use server";

import { prisma } from "@/lib/prisma";
import type { Role } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { sanitizePlainText } from "@/lib/security-validators";
import { findServerBenchmarkForProduct } from "@/lib/price-mitigation";
import { getCommodityMarketSignal } from "@/lib/supply-demand-pricing";
import { executeCheckoutFromNegotiation } from "./_services/checkout";

async function getAuthorizedNegotiatorSession() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return { ok: false as const, message: "Silakan login terlebih dahulu." };
  }

  // Batasan Tegas Role Admin: Admin dilarang masuk/mengintervensi ruang negosiasi penjual-pembeli
  if (session.user.role === "ADMIN") {
    return {
      ok: false as const,
      message:
        "Akses dibatasi: Role Admin tidak diperkenankan masuk atau mengintervensi ruang negosiasi antara penjual dan pembeli.",
    };
  }

  return { ok: true as const, session };
}

export interface StartNegotiationInput {
  productId: string;
  quantity: number;
  offeredPrice: number;
  message?: string;
}

/**
 * Membuka ruang negosiasi langsung antara Pembeli dan Penjual (Petani atau Hub)
 * tanpa perantara tengkulak dan tanpa intervensi Admin.
 */
export async function startNegotiationAction(input: StartNegotiationInput) {
  try {
    const auth = await getAuthorizedNegotiatorSession();
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    const { session } = auth;

    const rateCheck = await checkServerActionRateLimit(
      "start_negotiation",
      session.user.id,
      15,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const productId = (input.productId || "").trim();
    const quantity = Math.floor(Number(input.quantity));
    const offeredPrice = Math.floor(Number(input.offeredPrice));
    const cleanMessage =
      sanitizePlainText(input.message, 400) ||
      `Halo, saya tertarik membeli ${quantity} unit dengan penawaran Rp ${offeredPrice.toLocaleString("id-ID")}/unit.`;

    if (
      !productId ||
      !Number.isInteger(quantity) ||
      quantity <= 0 ||
      quantity > 100_000_000 ||
      !Number.isInteger(offeredPrice) ||
      offeredPrice <= 0 ||
      offeredPrice > 1_000_000_000
    ) {
      return {
        success: false,
        message: "Jumlah dan harga penawaran harus berupa angka positif yang valid.",
      };
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        user: { select: { id: true, name: true, role: true } },
        verifiedBy: { select: { id: true, name: true, role: true } },
      },
    });

    if (!product || product.stock <= 0) {
      return {
        success: false,
        message: "Produk tidak ditemukan atau stok sedang habis.",
      };
    }

    if (quantity > product.stock) {
      return {
        success: false,
        message: `Jumlah negosiasi (${quantity} ${product.unit}) melebihi stok tersedia (${product.stock} ${product.unit}).`,
      };
    }

    // Tentukan penjual: jika produk sudah diverifikasi Hub maka penjualnya Hub;
    // jika masih listing panen asli Petani maka negosiasi LANGSUNG ke Petani (Anti-Tengkulak!)
    const isHubListing = Boolean(product.isVerified && product.verifiedById);
    const sellerId = isHubListing ? product.verifiedById! : product.userId;
    const isDirectFarmer = !isHubListing;
    const initialPrice = isHubListing
      ? (product.priceHub ?? product.priceFarmer)
      : product.priceFarmer;

    if (sellerId === session.user.id) {
      return {
        success: false,
        message: "Anda tidak dapat bernegosiasi pada produk milik Anda sendiri.",
      };
    }

    if (isDirectFarmer && !product.isNegotiable) {
      return {
        success: false,
        message: `Produk panen "${product.name}" belum dibuka untuk negosiasi oleh petani.`,
      };
    }

    const minQty =
      product.minNegotiationQty && product.minNegotiationQty > 0
        ? product.minNegotiationQty
        : 1;
    if (quantity < minQty) {
      return {
        success: false,
        message: `Minimal pembelian untuk negosiasi "${product.name}" adalah ${minQty} ${product.unit}.`,
      };
    }

    // Cek apakah sudah ada negosiasi aktif untuk produk & pasangan ini
    const existingOpen = await prisma.negotiation.findFirst({
      where: {
        productId: product.id,
        sellerId,
        buyerId: session.user.id,
        status: { in: ["OPEN", "COUNTERED"] },
      },
      select: { id: true },
    });

    if (existingOpen) {
      return {
        success: false,
        message:
          "Anda sudah memiliki ruang negosiasi aktif untuk produk ini. Silakan lanjutkan tawar-menawar pada ruang tersebut.",
      };
    }

    // Hitung sinyal pasar Supply & Demand real-time sebagai referensi transparan (bukan paksaan)
    const benchmark = await findServerBenchmarkForProduct(prisma, product.name);
    const baseRefPrice = isDirectFarmer
      ? (benchmark?.priceFarmer ?? initialPrice)
      : (benchmark?.priceConsumer ?? initialPrice);
    const marketSignal = await getCommodityMarketSignal(
      prisma,
      product.name,
      baseRefPrice,
      benchmark?.category ?? null
    );

    const created = await prisma.$transaction(async (tx) => {
      const negotiation = await tx.negotiation.create({
        data: {
          productId: product.id,
          sellerId,
          buyerId: session.user.id,
          quantity,
          initialPrice,
          offeredPrice,
          lastOfferById: session.user.id,
          isDirectFarmer,
          status: "OPEN",
          marketSurgePct: marketSignal.fairSurgePct,
          fairPriceMin: marketSignal.fairPriceMin,
          fairPriceMax: marketSignal.fairPriceMax,
          marketLabel: marketSignal.label,
          notes: cleanMessage,
          messages: {
            create: {
              senderId: session.user.id,
              senderRole: session.user.role as Role,
              message: cleanMessage,
              proposedPrice: offeredPrice,
              proposedQty: quantity,
            },
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: sellerId,
          title: isDirectFarmer
            ? `Negosiasi Langsung Panen: ${product.name}`
            : `Tawaran Negosiasi Baru: ${product.name}`,
          message: `${session.user.name} mengajukan negosiasi ${quantity} ${product.unit} "${product.name}" di harga Rp ${offeredPrice.toLocaleString("id-ID")}/${product.unit}. Ruang ini bebas & privat tanpa perantara.`,
          type: "PESANAN_BARU",
          linkUrl: "/negosiasi",
        },
      });

      return negotiation;
    });

    revalidatePath("/negosiasi");
    const isPriceUnfair =
      (marketSignal.fairPriceMax !== null && offeredPrice > marketSignal.fairPriceMax) ||
      (marketSignal.fairPriceMin !== null && offeredPrice < marketSignal.fairPriceMin);
    const unfairAlert = isPriceUnfair
      ? ` (Peringatan: harga Rp ${offeredPrice.toLocaleString("id-ID")}/${product.unit} di luar rentang wajar Rp ${marketSignal.fairPriceMin?.toLocaleString("id-ID")}–Rp ${marketSignal.fairPriceMax?.toLocaleString("id-ID")}, namun negosiasi tetap dilanjutkan)`
      : "";
    return {
      success: true,
      negotiationId: created.id,
      priceWarning: isPriceUnfair
        ? `Harga penawaran berada di luar rentang wajar pasar, namun negosiasi & transaksi tetap dapat dilanjutkan.`
        : null,
      message: isDirectFarmer
        ? `Ruang negosiasi langsung dengan Petani untuk "${product.name}" berhasil dibuka!${unfairAlert}`
        : `Ruang negosiasi untuk "${product.name}" berhasil dibuka!${unfairAlert}`,
    };
  } catch (error) {
    console.error("Gagal memulai negosiasi:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat membuka ruang negosiasi.",
    };
  }
}

export interface CounterNegotiationInput {
  negotiationId: string;
  message: string;
  proposedPrice?: number | null;
  proposedQty?: number | null;
}

/**
 * Penjual dan Pembeli bebas berdiskusi & mengirim penawaran balik (counter-offer)
 * tanpa persetujuan atau campur tangan Admin.
 */
export async function sendNegotiationCounterAction(input: CounterNegotiationInput) {
  try {
    const auth = await getAuthorizedNegotiatorSession();
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    const { session } = auth;

    const rateCheck = await checkServerActionRateLimit(
      "counter_negotiation",
      session.user.id,
      30,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const negotiationId = (input.negotiationId || "").trim();
    const cleanMessage = sanitizePlainText(input.message, 500);
    const hasPrice =
      input.proposedPrice !== undefined &&
      input.proposedPrice !== null &&
      String(input.proposedPrice).trim() !== "";
    const hasQty =
      input.proposedQty !== undefined &&
      input.proposedQty !== null &&
      String(input.proposedQty).trim() !== "";

    const parsedPrice = hasPrice ? Math.floor(Number(input.proposedPrice)) : null;
    const parsedQty = hasQty ? Math.floor(Number(input.proposedQty)) : null;

    if (!negotiationId || !cleanMessage) {
      return { success: false, message: "Pesan negosiasi wajib diisi." };
    }

    if (parsedPrice !== null && (isNaN(parsedPrice) || parsedPrice <= 0 || parsedPrice > 1_000_000_000)) {
      return { success: false, message: "Harga penawaran balik tidak valid." };
    }

    if (parsedQty !== null && (isNaN(parsedQty) || parsedQty <= 0 || parsedQty > 100_000_000)) {
      return { success: false, message: "Jumlah kuantitas penawaran tidak valid." };
    }

    const negotiation = await prisma.negotiation.findUnique({
      where: { id: negotiationId },
      include: {
        product: {
          select: { name: true, unit: true, stock: true, minNegotiationQty: true },
        },
      },
    });

    if (!negotiation) {
      return { success: false, message: "Ruang negosiasi tidak ditemukan." };
    }

    // Isolasi privat: hanya penjual & pembeli dalam negosiasi ini yang boleh berinteraksi
    const isParticipant =
      negotiation.sellerId === session.user.id || negotiation.buyerId === session.user.id;
    if (!isParticipant) {
      return {
        success: false,
        message: "Ruang negosiasi ini bersifat privat hanya untuk penjual dan pembeli terkait.",
      };
    }

    if (negotiation.status !== "OPEN" && negotiation.status !== "COUNTERED") {
      return {
        success: false,
        message: "Negosiasi ini sudah ditutup dan tidak dapat diubah lagi.",
      };
    }

    if (parsedQty !== null && parsedQty > negotiation.product.stock) {
      return {
        success: false,
        message: `Jumlah melebihi stok tersedia (${negotiation.product.stock} ${negotiation.product.unit}).`,
      };
    }

    const minQty =
      negotiation.product.minNegotiationQty && negotiation.product.minNegotiationQty > 0
        ? negotiation.product.minNegotiationQty
        : 1;
    if (parsedQty !== null && parsedQty < minQty) {
      return {
        success: false,
        message: `Minimal pembelian untuk negosiasi produk ini adalah ${minQty} ${negotiation.product.unit}.`,
      };
    }

    const nextOfferedPrice = parsedPrice ?? negotiation.offeredPrice;
    const nextQty = parsedQty ?? negotiation.quantity;
    const counterpartyId =
      negotiation.sellerId === session.user.id ? negotiation.buyerId : negotiation.sellerId;

    await prisma.$transaction(async (tx) => {
      await tx.negotiation.update({
        where: { id: negotiation.id },
        data: {
          offeredPrice: nextOfferedPrice,
          quantity: nextQty,
          lastOfferById: parsedPrice !== null || parsedQty !== null
            ? session.user.id
            : negotiation.lastOfferById,
          status: parsedPrice !== null || parsedQty !== null ? "COUNTERED" : negotiation.status,
        },
      });

      await tx.negotiationMessage.create({
        data: {
          negotiationId: negotiation.id,
          senderId: session.user.id,
          senderRole: session.user.role as Role,
          message: cleanMessage,
          proposedPrice: parsedPrice,
          proposedQty: parsedQty,
        },
      });

      await tx.notification.create({
        data: {
          userId: counterpartyId,
          title: `Balasan Negosiasi: ${negotiation.product.name}`,
          message: `${session.user.name} mengirim balasan${parsedPrice ? ` dengan tawaran Rp ${parsedPrice.toLocaleString("id-ID")}/${negotiation.product.unit}` : ""}: "${cleanMessage.slice(0, 120)}"`,
          type: "STATUS_PESANAN",
          linkUrl: "/negosiasi",
        },
      });
    });

    revalidatePath("/negosiasi");
    const isCounterUnfair =
      parsedPrice !== null &&
      ((negotiation.fairPriceMax !== null && parsedPrice > negotiation.fairPriceMax) ||
        (negotiation.fairPriceMin !== null && parsedPrice < negotiation.fairPriceMin));
    const unfairNote = isCounterUnfair
      ? ` (Peringatan: harga di luar rentang wajar Rp ${negotiation.fairPriceMin?.toLocaleString("id-ID")}–Rp ${negotiation.fairPriceMax?.toLocaleString("id-ID")}, transaksi tetap berjalan)`
      : "";
    return {
      success: true,
      message: parsedPrice
        ? `Penawaran balik Rp ${parsedPrice.toLocaleString("id-ID")}/${negotiation.product.unit} berhasil dikirim!${unfairNote}`
        : "Pesan negosiasi berhasil dikirim!",
    };
  } catch (error) {
    console.error("Gagal mengirim pesan negosiasi:", error);
    return { success: false, message: "Gagal mengirim balasan negosiasi." };
  }
}

/**
 * Menyepakati (ACCEPTED), menolak (REJECTED), atau membatalkan (CANCELLED) negosiasi.
 * Keputusan murni di tangan Penjual dan Pembeli tanpa campur tangan Admin.
 */
export async function respondNegotiationAction(
  negotiationId: string,
  decision: "ACCEPTED" | "REJECTED" | "CANCELLED"
) {
  try {
    const auth = await getAuthorizedNegotiatorSession();
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    const { session } = auth;

    const negotiation = await prisma.negotiation.findUnique({
      where: { id: negotiationId },
      include: { product: { select: { name: true, unit: true } } },
    });

    if (!negotiation) {
      return { success: false, message: "Ruang negosiasi tidak ditemukan." };
    }

    const isParticipant =
      negotiation.sellerId === session.user.id || negotiation.buyerId === session.user.id;
    if (!isParticipant) {
      return {
        success: false,
        message: "Anda bukan pihak dalam ruang negosiasi ini.",
      };
    }

    if (negotiation.status !== "OPEN" && negotiation.status !== "COUNTERED") {
      return { success: false, message: "Negosiasi ini sudah selesai." };
    }

    if (decision === "ACCEPTED" && negotiation.lastOfferById === session.user.id) {
      return {
        success: false,
        message: "Menunggu pihak lawan menyepakati tawaran terakhir Anda.",
      };
    }

    const counterpartyId =
      negotiation.sellerId === session.user.id ? negotiation.buyerId : negotiation.sellerId;

    const systemText =
      decision === "ACCEPTED"
        ? `Kesepakatan tercapai di harga Rp ${negotiation.offeredPrice.toLocaleString("id-ID")}/${negotiation.product.unit} untuk ${negotiation.quantity} ${negotiation.product.unit}.`
        : decision === "REJECTED"
        ? "Penawaran ditolak oleh pihak lawan."
        : "Negosiasi dibatalkan.";

    await prisma.$transaction(async (tx) => {
      await tx.negotiation.update({
        where: { id: negotiation.id },
        data: {
          status: decision,
          agreedPrice: decision === "ACCEPTED" ? negotiation.offeredPrice : null,
        },
      });

      await tx.negotiationMessage.create({
        data: {
          negotiationId: negotiation.id,
          senderId: session.user.id,
          senderRole: session.user.role as Role,
          message: systemText,
          proposedPrice: decision === "ACCEPTED" ? negotiation.offeredPrice : null,
          proposedQty: decision === "ACCEPTED" ? negotiation.quantity : null,
        },
      });

      await tx.notification.create({
        data: {
          userId: counterpartyId,
          title:
            decision === "ACCEPTED"
              ? `Kesepakatan Negosiasi Tercapai: ${negotiation.product.name}`
              : `Status Negosiasi Diperbarui: ${negotiation.product.name}`,
          message: `${session.user.name}: ${systemText}`,
          type: "STATUS_PESANAN",
          linkUrl: "/negosiasi",
        },
      });
    });

    revalidatePath("/negosiasi");
    return {
      success: true,
      message:
        decision === "ACCEPTED"
          ? `Harga Rp ${negotiation.offeredPrice.toLocaleString("id-ID")}/${negotiation.product.unit} resmi disepakati antara penjual & pembeli!`
          : decision === "REJECTED"
          ? "Penawaran negosiasi ditolak."
          : "Negosiasi dibatalkan.",
    };
  } catch (error) {
    console.error("Gagal merespons negosiasi:", error);
    return { success: false, message: "Terjadi kesalahan saat memproses keputusan negosiasi." };
  }
}

export async function createOrderFromNegotiationAction(negotiationId: string) {
  return executeCheckoutFromNegotiation(negotiationId);
}

export interface UpdateProductNegotiationSettingsInput {
  productId: string;
  isNegotiable: boolean;
  minNegotiationQty: number | null;
}

/**
 * Mengatur apakah produk panen milik Petani bisa dinegosiasikan beserta minimal jumlah belinya.
 */
export async function updateProductNegotiationSettingsAction(
  input: UpdateProductNegotiationSettingsInput
) {
  try {
    const auth = await getAuthorizedNegotiatorSession();
    if (!auth.ok) {
      return { success: false, message: auth.message };
    }
    const { session } = auth;

    if (session.user.role !== "PETANI") {
      return {
        success: false,
        message: "Pengaturan produk yang dapat dinego hanya tersedia untuk role Petani.",
      };
    }

    const rateCheck = await checkServerActionRateLimit(
      "update_nego_settings",
      session.user.id,
      30,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const productId = (input.productId || "").trim();
    const isNegotiable = Boolean(input.isNegotiable);
    const parsedMinQty =
      input.minNegotiationQty !== null &&
      input.minNegotiationQty !== undefined &&
      String(input.minNegotiationQty).trim() !== ""
        ? Math.floor(Number(input.minNegotiationQty))
        : null;

    if (!productId) {
      return { success: false, message: "Produk tidak valid." };
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        name: true,
        unit: true,
        stock: true,
        userId: true,
        isVerified: true,
      },
    });

    if (!product || product.userId !== session.user.id || product.isVerified) {
      return {
        success: false,
        message: "Komoditas panen milik Anda tidak ditemukan.",
      };
    }

    if (isNegotiable) {
      if (parsedMinQty === null || !Number.isInteger(parsedMinQty) || parsedMinQty < 1) {
        return {
          success: false,
          message: "Isi minimal beli untuk negosiasi (minimal 1).",
        };
      }
      if (parsedMinQty > product.stock) {
        return {
          success: false,
          message: `Minimal beli (${parsedMinQty} ${product.unit}) tidak boleh melebihi stok tersedia (${product.stock} ${product.unit}).`,
        };
      }
    }

    await prisma.product.update({
      where: { id: product.id },
      data: {
        isNegotiable,
        minNegotiationQty: isNegotiable ? parsedMinQty : null,
      },
    });

    revalidatePath("/negosiasi");
    revalidatePath("/hub");
    revalidatePath("/petani");

    return {
      success: true,
      message: isNegotiable
        ? `"${product.name}" dibuka untuk negosiasi (minimal beli ${parsedMinQty} ${product.unit}).`
        : `Negosiasi untuk "${product.name}" dinonaktifkan.`,
    };
  } catch (error) {
    console.error("Gagal memperbarui pengaturan negosiasi produk:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat menyimpan pengaturan negosiasi.",
    };
  }
}
