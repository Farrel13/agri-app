import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";
import type { Role } from "@prisma/client";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { computeWeightedOriginPrice } from "@/lib/price-mitigation";

/**
 * Mengonversi hasil negosiasi yang sudah SEPAKAT (ACCEPTED) menjadi transaksi nyata
 * menggunakan harga kesepakatan (agreedPrice) antara penjual dan pembeli.
 */
export async function executeCheckoutFromNegotiation(negotiationId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return { success: false, message: "Silakan login terlebih dahulu." };
    }

    if (session.user.role === "ADMIN") {
      return {
        success: false,
        message: "Role Admin dibatasi dari aktivitas transaksi jual-beli.",
      };
    }

    const rateCheck = await checkServerActionRateLimit(
      "checkout_negotiation",
      session.user.id,
      10,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const negotiation = await prisma.negotiation.findUnique({
      where: { id: negotiationId },
      include: {
        product: true,
        seller: { select: { id: true, name: true, role: true } },
        buyer: { select: { id: true, name: true, role: true } },
        messages: {
          where: { message: { startsWith: "[TRANSAKSI DIBUAT]" } },
          take: 1,
        },
      },
    });

    if (!negotiation) {
      return { success: false, message: "Data negosiasi tidak ditemukan." };
    }

    if (negotiation.buyerId !== session.user.id) {
      return {
        success: false,
        message: "Hanya pihak pembeli yang dapat memproses transaksi dari kesepakatan ini.",
      };
    }

    if (negotiation.status !== "ACCEPTED" || !negotiation.agreedPrice) {
      return {
        success: false,
        message: "Negosiasi harus berstatus Sepakat (ACCEPTED) terlebih dahulu.",
      };
    }

    if (negotiation.messages.length > 0) {
      return {
        success: false,
        message: "Transaksi untuk kesepakatan negosiasi ini sudah pernah dibuat.",
      };
    }

    const qty = negotiation.quantity;
    const agreedPrice = negotiation.agreedPrice;
    const product = negotiation.product;

    if (product.stock < qty) {
      return {
        success: false,
        message: `Stok "${product.name}" tidak mencukupi (tersisa ${product.stock} ${product.unit}, dibutuhkan ${qty} ${product.unit}).`,
      };
    }

    // Kasus 1: Pembeli adalah HUB yang membeli panen langsung dari PETANI -> masuk etalase Hub
    if (session.user.role === "HUB" && negotiation.isDirectFarmer) {
      await prisma.$transaction(async (tx) => {
        const dec = await tx.product.updateMany({
          where: { id: product.id, stock: { gte: qty } },
          data: { stock: { decrement: qty } },
        });
        if (dec.count === 0) {
          throw new Error("STOK_HABIS");
        }

        const hubExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const existingHub = await tx.product.findFirst({
          where: {
            userId: product.userId,
            name: product.name,
            verifiedById: session.user.id,
            isVerified: true,
          },
        });

        if (existingHub) {
          const lockedOrigin = computeWeightedOriginPrice(
            existingHub.stock,
            existingHub.originPriceFarmer ?? existingHub.priceFarmer,
            qty,
            agreedPrice
          );
          await tx.product.update({
            where: { id: existingHub.id },
            data: {
              stock: { increment: qty },
              priceFarmer: lockedOrigin,
              originPriceFarmer: lockedOrigin,
              imageExpiresAt: hubExpiresAt,
            },
          });
        } else {
          await tx.product.create({
            data: {
              name: product.name,
              stock: qty,
              unit: product.unit,
              priceFarmer: agreedPrice,
              originPriceFarmer: agreedPrice,
              costFarmer: product.costFarmer || 0,
              priceHub: Math.round(agreedPrice * 1.15),
              isVerified: true,
              userId: product.userId,
              verifiedById: session.user.id,
              imageUrl: product.imageUrl,
              imageExpiresAt: hubExpiresAt,
            },
          });
        }

        await tx.negotiationMessage.create({
          data: {
            negotiationId: negotiation.id,
            senderId: session.user.id,
            senderRole: session.user.role as Role,
            message: `[TRANSAKSI DIBUAT] Pembelian ${qty} ${product.unit} "${product.name}" di harga kesepakatan Rp ${agreedPrice.toLocaleString("id-ID")}/${product.unit} selesai dan masuk etalase Hub.`,
            proposedPrice: agreedPrice,
            proposedQty: qty,
          },
        });

        await tx.notification.create({
          data: {
            userId: negotiation.sellerId,
            title: `Panen Terjual via Negosiasi: ${product.name}`,
            message: `${session.user.name} menyelesaikan pembelian ${qty} ${product.unit} "${product.name}" di harga kesepakatan Rp ${agreedPrice.toLocaleString("id-ID")}/${product.unit}.`,
            type: "PANEN_TERVERIFIKASI",
            linkUrl: "/petani",
          },
        });
      });

      revalidatePath("/negosiasi");
      revalidatePath("/hub");
      revalidatePath("/petani");
      return {
        success: true,
        redirectTo: "/hub",
        message: `Pembelian panen ${qty} ${product.unit} "${product.name}" di harga kesepakatan Rp ${agreedPrice.toLocaleString("id-ID")} berhasil dan masuk etalase Hub!`,
      };
    }

    // Kasus 2: Pembeli (Restoran / Pembeli) membuat Order resmi ke Penjual (Hub / Petani langsung)
    const orderNumber = `NEGO-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const totalAmount = agreedPrice * qty;
    const deliveryFee = 15000;
    const finalAmount = totalAmount + deliveryFee;

    const primaryAddress = await prisma.address.findFirst({
      where: { userId: session.user.id },
      orderBy: { isPrimary: "desc" },
      select: { id: true },
    });

    await prisma.$transaction(async (tx) => {
      const dec = await tx.product.updateMany({
        where: { id: product.id, stock: { gte: qty } },
        data: { stock: { decrement: qty } },
      });
      if (dec.count === 0) {
        throw new Error("STOK_HABIS");
      }

      await tx.order.create({
        data: {
          orderNumber,
          buyerId: session.user.id,
          hubId: negotiation.sellerId,
          addressId: primaryAddress?.id ?? null,
          totalAmount,
          deliveryFee,
          finalAmount,
          status: "MENUNGGU_PEMBAYARAN",
          notes: `Pesanan hasil negosiasi langsung (${qty} ${product.unit} @ Rp ${agreedPrice.toLocaleString("id-ID")}).`,
          items: {
            create: [
              {
                productId: product.id,
                quantity: qty,
                pricePerUnit: agreedPrice,
                subtotal: totalAmount,
                isClearance: Boolean(product.isClearance),
              },
            ],
          },
          payment: {
            create: {
              amount: finalAmount,
              method: "QRIS",
              status: "PENDING",
            },
          },
        },
      });

      await tx.negotiationMessage.create({
        data: {
          negotiationId: negotiation.id,
          senderId: session.user.id,
          senderRole: session.user.role as Role,
          message: `[TRANSAKSI DIBUAT] Pesanan resmi #${orderNumber} telah dibuat untuk ${qty} ${product.unit} @ Rp ${agreedPrice.toLocaleString("id-ID")} (Total + Ongkir: Rp ${finalAmount.toLocaleString("id-ID")}).`,
          proposedPrice: agreedPrice,
          proposedQty: qty,
        },
      });

      await tx.notification.create({
        data: {
          userId: negotiation.sellerId,
          title: `Pesanan Hasil Negosiasi #${orderNumber}`,
          message: `${session.user.name} membuat pesanan resmi #${orderNumber} dari harga kesepakatan Rp ${agreedPrice.toLocaleString("id-ID")}/${product.unit} (${qty} ${product.unit}).`,
          type: "PESANAN_BARU",
          linkUrl: negotiation.isDirectFarmer ? "/petani" : "/hub/pesanan",
        },
      });
    });

    revalidatePath("/negosiasi");
    revalidatePath("/restoran/pesanan");
    revalidatePath("/hub/pesanan");
    revalidatePath("/petani");

    return {
      success: true,
      redirectTo: session.user.role === "RESTAURANT" ? "/restoran/pesanan" : "/negosiasi",
      message: `Pesanan resmi #${orderNumber} berhasil dibuat di harga kesepakatan Rp ${agreedPrice.toLocaleString("id-ID")}/${product.unit}!`,
    };
  } catch (error) {
    if (error instanceof Error && error.message === "STOK_HABIS") {
      return {
        success: false,
        message: "Stok produk baru saja habis atau tidak mencukupi jumlah kesepakatan.",
      };
    }
    console.error("Gagal membuat pesanan dari negosiasi:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat memproses pesanan dari negosiasi.",
    };
  }
}
