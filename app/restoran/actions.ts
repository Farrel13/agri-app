"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { lockAndGetRestaurantBalance } from "@/lib/restaurant-balance";
import { canonicalizeProvince } from "@/lib/indonesia-provinces";
import { Address } from "@prisma/client";

export interface CartItemInput {
  productId: string;
  quantity: number;
}

export interface PlaceOrderPayload {
  items: CartItemInput[];
  addressId?: string;
  notes?: string;
  paymentMethod?: "QRIS" | "TRANSFER_BANK" | "E_WALLET" | "COD" | "SALDO_PENDAPATAN";
}

export interface PlaceOrderResult {
  success: boolean;
  message: string;
  orderNumbers?: string[];
}

export interface SimulatePaymentResult {
  success: boolean;
  message: string;
}

export interface AddAddressResult {
  success: boolean;
  message: string;
  address?: Address;
}

// 1. Checkout dengan Split Order otomatis per Toko Hub
export async function placeOrderAction(payload: PlaceOrderPayload): Promise<PlaceOrderResult> {
  try {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    // Rate limiting: cegah spam checkout / order (maks 10 per menit)
    const rateCheck = await checkServerActionRateLimit("place_order", session.user.id, 10, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const { items, addressId, notes, paymentMethod = "QRIS" } = payload;

    if (!items || items.length === 0) {
      return { success: false, message: "Keranjang belanja kosong." };
    }

    if (items.length > 50) {
      return { success: false, message: "Maksimal 50 jenis produk dalam satu kali checkout." };
    }

    // Ambil atau buat alamat pengiriman jika belum ada (dengan verifikasi kepemilikan anti-IDOR)
    let finalAddressId: string;
    if (addressId) {
      const ownedAddress = await prisma.address.findFirst({
        where: { id: addressId, userId: session.user.id },
        select: { id: true },
      });
      if (!ownedAddress) {
        return { success: false, message: "Alamat pengiriman tidak ditemukan atau bukan milik Anda." };
      }
      finalAddressId = ownedAddress.id;
    } else {
      const primaryAddress = await prisma.address.findFirst({
        where: { userId: session.user.id },
        orderBy: { isPrimary: "desc" },
      });

      if (primaryAddress) {
        finalAddressId = primaryAddress.id;
      } else {
        const newAddress = await prisma.address.create({
          data: {
            label: "Dapur Restoran Utama",
            recipientName: session.user.name || "Restoran",
            phoneNumber: "081234567890",
            street: "Jl. Dapur Sejahtera No. 12",
            city: "Jakarta",
            province: "DKI Jakarta",
            postalCode: "12000",
            isPrimary: true,
            userId: session.user.id,
          },
        });
        finalAddressId = newAddress.id;
      }
    }

    // Ambil detail seluruh produk dalam keranjang
    const productIds = items.map((i) => i.productId);
    const dbProducts = await prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    // Kelompokkan item berdasarkan Penjual (Toko Hub atau Petani Langsung)
    const itemsBySeller = new Map<
      string,
      { isDirectFarmer: boolean; items: { product: typeof dbProducts[0]; quantity: number }[] }
    >();

    const defaultHub = await prisma.user.findFirst({ where: { role: "HUB" } });

    for (const item of items) {
      // Validasi ketat kuantitas: harus bilangan bulat positif > 0 untuk mencegah Integer Manipulation
      if (!Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 100000) {
        throw new Error("Jumlah pesanan (kuantitas) harus berupa bilangan bulat positif yang valid.");
      }

      const product = productMap.get(item.productId);
      if (!product) {
        throw new Error("Satu atau lebih produk tidak ditemukan.");
      }
      if (product.stock < item.quantity) {
        throw new Error(`Stok untuk "${product.name}" tidak mencukupi (tersisa ${product.stock} ${product.unit}).`);
      }

      const isDirectFarmer = !product.isVerified && !product.verifiedById;
      const sellerId = isDirectFarmer ? product.userId : (product.verifiedById || defaultHub?.id);
      if (!sellerId) {
        throw new Error(`Produk "${product.name}" belum memiliki penjual yang valid.`);
      }

      if (!itemsBySeller.has(sellerId)) {
        itemsBySeller.set(sellerId, { isDirectFarmer, items: [] });
      }
      itemsBySeller.get(sellerId)!.items.push({ product, quantity: item.quantity });
    }

    const createdOrderNumbers: string[] = [];
    const isBalancePayment = paymentMethod === "SALDO_PENDAPATAN";
    let grandTotalAllHubs = 0;
    for (const [, sellerGroup] of itemsBySeller.entries()) {
      let sub = 0;
      for (const { product, quantity } of sellerGroup.items) {
        sub += (product.priceHub || product.priceFarmer) * quantity;
      }
      grandTotalAllHubs += sub + 15000;
    }

    // Eksekusi transaksi database: Buat pesanan per Penjual secara independen
    await prisma.$transaction(async (tx) => {
      if (isBalancePayment) {
        const balance = await lockAndGetRestaurantBalance(tx, session.user.id);
        if (balance.availableBalance < grandTotalAllHubs) {
          throw new Error(
            `SALDO_TIDAK_CUKUP:${balance.availableBalance}:${grandTotalAllHubs}`
          );
        }
      }

      let sellerIndex = 1;
      const paidAtNow = new Date();

      for (const [sellerId, sellerGroup] of itemsBySeller.entries()) {
        const { isDirectFarmer, items: sellerItems } = sellerGroup;
        const orderNumber = `ORD-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}${itemsBySeller.size > 1 ? `-${sellerIndex++}` : ""}`;
        const deliveryFee = 15000; // Ongkir per penjual
        let totalAmount = 0;
        const orderItemsData = [];

        for (const { product, quantity } of sellerItems) {
          const price = product.priceHub || product.priceFarmer;
          const subtotal = price * quantity;
          totalAmount += subtotal;

          // Kurangi stok produk secara atomik dengan syarat stok mencukupi (Cegah Race Condition)
          const updateResult = await tx.product.updateMany({
            where: {
              id: product.id,
              stock: { gte: quantity },
            },
            data: { stock: { decrement: quantity } },
          });

          if (updateResult.count === 0) {
            throw new Error(`STOK_HABIS:${product.name}`);
          }

          orderItemsData.push({
            productId: product.id,
            quantity: quantity,
            pricePerUnit: price,
            subtotal: subtotal,
            isClearance: Boolean(product.isClearance),
          });
        }

        const finalAmount = totalAmount + deliveryFee;

        // Buat Order (langsung LUNAS & DIPROSES_HUB jika dibayar pakai Saldo Pendapatan Menu)
        await tx.order.create({
          data: {
            orderNumber,
            buyerId: session.user.id,
            hubId: sellerId,
            addressId: finalAddressId,
            totalAmount,
            deliveryFee,
            finalAmount,
            status: isBalancePayment ? "DIPROSES_HUB" : "MENUNGGU_PEMBAYARAN",
            notes:
              notes ||
              (isDirectFarmer
                ? "Pembelian panen langsung dari Petani oleh Restoran."
                : "Pesanan bahan baku restoran segar."),
            items: {
              create: orderItemsData,
            },
            payment: {
              create: {
                amount: finalAmount,
                method: paymentMethod,
                status: isBalancePayment ? "LUNAS" : "PENDING",
                paidAt: isBalancePayment ? paidAtNow : null,
              },
            },
          },
        });

        // Kirim notifikasi ke Penjual (Petani langsung atau Toko Hub)
        await tx.notification.create({
          data: {
            userId: sellerId,
            title: isDirectFarmer
              ? isBalancePayment
                ? `Panen Dibeli Langsung Restoran #${orderNumber} (LUNAS) 🌾`
                : `Pesanan Langsung Restoran #${orderNumber} Masuk 🌾`
              : isBalancePayment
              ? `Pesanan Baru #${orderNumber} (LUNAS) 📦`
              : `Pesanan Baru #${orderNumber} Masuk 📦`,
            message: isDirectFarmer
              ? isBalancePayment
                ? `Restoran ${session.user.name} membeli hasil panen Anda secara langsung senilai Rp ${finalAmount.toLocaleString("id-ID")} (LUNAS via Saldo Pendapatan).`
                : `Restoran ${session.user.name} memesan hasil panen Anda secara langsung senilai Rp ${finalAmount.toLocaleString("id-ID")} (Menunggu Pembayaran).`
              : isBalancePayment
              ? `Restoran ${session.user.name} membuat dan membayar pesanan senilai Rp ${finalAmount.toLocaleString("id-ID")} via Saldo Pendapatan. Mohon siapkan barang.`
              : `Restoran ${session.user.name} membuat pesanan baru senilai Rp ${finalAmount.toLocaleString("id-ID")} (Menunggu Pembayaran).`,
            type: "PESANAN_BARU",
            linkUrl: isDirectFarmer ? "/petani" : "/hub/pesanan",
          },
        });

        createdOrderNumbers.push(orderNumber);
      }
    }, { timeout: 10_000 });

    revalidatePath("/restoran");
    revalidatePath("/restoran/keuangan");
    revalidatePath("/restoran/pesanan");
    revalidatePath("/hub/pesanan");
    revalidatePath("/petani");

    const message = isBalancePayment
      ? createdOrderNumbers.length > 1
        ? `Berhasil membuat & membayar ${createdOrderNumbers.length} pesanan dengan Saldo Pendapatan: ${createdOrderNumbers.join(", ")}.`
        : `Pesanan #${createdOrderNumbers[0]} berhasil dibayar lunas dengan Saldo Pendapatan dan diteruskan ke Hub!`
      : createdOrderNumbers.length > 1
      ? `Berhasil membuat ${createdOrderNumbers.length} pesanan terpisah untuk masing-masing Toko Hub: ${createdOrderNumbers.join(", ")}.`
      : `Pesanan #${createdOrderNumbers[0]} berhasil dibuat! Silakan selesaikan pembayaran.`;

    return {
      success: true,
      message,
      orderNumbers: createdOrderNumbers,
    };
  } catch (error) {
    console.error("Gagal membuat pesanan:", error);
    if (error instanceof Error) {
      if (error.message.startsWith("SALDO_TIDAK_CUKUP:")) {
        const [, avail, needed] = error.message.split(":");
        return {
          success: false,
          message: `Saldo pendapatan penjualan menu tidak mencukupi (tersedia Rp ${Number(avail || 0).toLocaleString("id-ID")}, total tagihan Rp ${Number(needed || 0).toLocaleString("id-ID")}).`,
        };
      }
      if (error.message.startsWith("STOK_HABIS:")) {
        const prodName = error.message.replace("STOK_HABIS:", "");
        return {
          success: false,
          message: `Stok untuk "${prodName}" baru saja habis atau tidak mencukupi permintaan Anda.`,
        };
      }
      const safeValidationErrors = [
        "Keranjang belanja kosong",
        "Jumlah pesanan (kuantitas)",
        "Satu atau lebih produk tidak ditemukan",
        "belum memiliki toko Hub",
      ];
      if (safeValidationErrors.some((v) => error.message.includes(v))) {
        return { success: false, message: error.message };
      }
    }
    // Pesan aman default untuk mencegah kebocoran informasi database/Prisma
    return {
      success: false,
      message: "Terjadi kesalahan saat memproses pesanan Anda. Silakan coba beberapa saat lagi.",
    };
  }
}

// 2. Simulasi Payment Gateway atau Pembayaran Saldo Pendapatan Menu
export async function simulatePaymentAction(
  orderId: string,
  method: "QRIS" | "TRANSFER_BANK" | "E_WALLET" | "SALDO_PENDAPATAN"
): Promise<SimulatePaymentResult> {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    // Rate limiting: cegah spam stimulasi pembayaran (maks 10 per menit)
    const rateCheck = await checkServerActionRateLimit("simulate_payment", session.user.id, 10, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true, hub: true },
    });

    if (!order || order.buyerId !== session.user.id) {
      return { success: false, message: "Pesanan tidak ditemukan." };
    }

    if (order.status !== "MENUNGGU_PEMBAYARAN" || order.payment?.status === "LUNAS") {
      return {
        success: false,
        message: "Pesanan ini sudah dibayar atau tidak dalam status menunggu pembayaran.",
      };
    }

    await prisma.$transaction(async (tx) => {
      if (method === "SALDO_PENDAPATAN") {
        const balance = await lockAndGetRestaurantBalance(tx, session.user.id);
        if (balance.availableBalance < order.finalAmount) {
          throw new Error(
            `SALDO_TIDAK_CUKUP:${balance.availableBalance}:${order.finalAmount}`
          );
        }
      }

      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          buyerId: session.user.id,
          status: "MENUNGGU_PEMBAYARAN",
        },
        data: {
          status: "DIPROSES_HUB",
        },
      });

      if (claimed.count === 0) {
        throw new Error("ORDER_ALREADY_PAID");
      }

      await tx.payment.update({
        where: { orderId: order.id },
        data: {
          status: "LUNAS",
          method: method,
          paidAt: new Date(),
        },
      });

      await tx.notification.create({
        data: {
          userId: order.hubId,
          title: "Pembayaran Diterima! Siap Diproses 💰",
          message: `Pembayaran pesanan #${order.orderNumber} dari ${session.user.name} telah LUNAS via ${method === "SALDO_PENDAPATAN" ? "Saldo Pendapatan Restoran" : method}. Mohon siapkan barang.`,
          type: "PESANAN_BARU",
          linkUrl: order.hub?.role === "PETANI" ? "/petani" : "/hub/pesanan",
        },
      });
    });

    revalidatePath("/restoran");
    revalidatePath("/restoran/keuangan");
    revalidatePath("/restoran/pesanan");
    revalidatePath("/hub/pesanan");
    revalidatePath("/petani");

    return {
      success: true,
      message: `Pembayaran pesanan #${order.orderNumber} sebesar Rp ${order.finalAmount.toLocaleString("id-ID")} ${method === "SALDO_PENDAPATAN" ? "via Saldo Pendapatan Menu " : ""}berhasil diverifikasi! Pesanan kini sedang diproses oleh Hub.`,
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.startsWith("SALDO_TIDAK_CUKUP:")) {
        const [, avail, needed] = error.message.split(":");
        return {
          success: false,
          message: `Saldo pendapatan penjualan menu tidak mencukupi (tersedia Rp ${Number(avail || 0).toLocaleString("id-ID")}, dibutuhkan Rp ${Number(needed || 0).toLocaleString("id-ID")}).`,
        };
      }
      if (error.message === "ORDER_ALREADY_PAID") {
        return {
          success: false,
          message: "Pesanan ini sudah dibayar sebelumnya.",
        };
      }
    }
    console.error("Gagal simulasi pembayaran:", error);
    return { success: false, message: "Gagal memproses pembayaran." };
  }
}

// 3. Tambah Alamat Baru untuk Restoran
export async function addRestaurantAddressAction(formData: FormData): Promise<AddAddressResult> {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    // Rate limiting: cegah spam penambahan alamat (maks 10 per menit)
    const rateCheck = await checkServerActionRateLimit("add_address", session.user.id, 10, 60 * 1000);
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const label = (formData.get("label") as string)?.trim() || "Dapur Cabang";
    const recipientName = (formData.get("recipientName") as string)?.trim() || session.user.name || "Restoran";
    const phoneNumber = (formData.get("phoneNumber") as string)?.trim() || "081234567890";
    const street = (formData.get("street") as string)?.trim();
    const city = (formData.get("city") as string)?.trim();
    const province =
      canonicalizeProvince((formData.get("province") as string)?.trim()) || "DKI Jakarta";
    const postalCode = (formData.get("postalCode") as string)?.trim() || null;

    if (!street || !city) {
      return { success: false, message: "Jalan dan kota wajib diisi." };
    }

    const address = await prisma.address.create({
      data: {
        label,
        recipientName,
        phoneNumber,
        street,
        city,
        province,
        postalCode,
        isPrimary: false,
        userId: session.user.id,
      },
    });

    revalidatePath("/restoran");
    return { success: true, message: "Alamat baru berhasil ditambahkan!", address };
  } catch (error) {
    console.error("Gagal menambah alamat:", error);
    return { success: false, message: "Terjadi kesalahan saat menambah alamat." };
  }
}
