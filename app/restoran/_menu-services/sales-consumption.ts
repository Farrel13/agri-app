import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { logServerEvent } from "@/lib/system-logger";
import { sanitizePlainText } from "@/lib/security-validators";
import { notifyMenuOutOfStock } from "@/lib/menu-order-security";
import { lockAndGetRestaurantBalance } from "@/lib/restaurant-balance";
import { checkUserBlockedStatus } from "@/lib/price-mitigation";
import { revalidateRestaurantPaths } from "./helpers";

export async function executeRecordMenuSale(input: {
  menuId: string;
  portionsSold: number;
  soldAt?: string;
  notes?: string;
}) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return {
        success: false,
        message: blockCheck.message || "Akun Anda diblokir oleh Admin.",
      };
    }

    const rateCheck = await checkServerActionRateLimit(
      "record_menu_sale",
      session.user.id,
      30,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const portionsSold = Math.floor(Number(input.portionsSold));
    if (
      !Number.isInteger(portionsSold) ||
      portionsSold <= 0 ||
      portionsSold > 100_000
    ) {
      return {
        success: false,
        message:
          "Jumlah porsi terjual harus bilangan bulat positif (1 - 100.000).",
      };
    }

    const menu = await prisma.restaurantMenu.findUnique({
      where: { id: input.menuId },
    });

    if (!menu || menu.userId !== session.user.id) {
      return {
        success: false,
        message: "Menu tidak ditemukan atau bukan milik Anda.",
      };
    }

    let parsedDate = new Date();
    if (input.soldAt) {
      const candidate = new Date(input.soldAt);
      if (!isNaN(candidate.getTime())) parsedDate = candidate;
    }

    const notes = (input.notes || "").trim().slice(0, 200) || null;
    const totalRevenue = menu.sellingPrice * portionsSold;

    const updatedStock = await prisma.$transaction(async (tx) => {
      // Validasi & kurangi stok secara atomik agar stok menu tidak pernah menjadi MINUS
      const decResult = await tx.restaurantMenu.updateMany({
        where: {
          id: menu.id,
          userId: session.user.id,
          stock: { gte: portionsSold },
        },
        data: {
          soldCount: { increment: portionsSold },
          stock: { decrement: portionsSold },
        },
      });

      if (decResult.count === 0) {
        throw new Error(`STOK_TIDAK_CUKUP:${menu.stock}:${menu.name}`);
      }

      await tx.restaurantMenuSale.create({
        data: {
          menuId: menu.id,
          userId: session.user.id,
          portionsSold,
          sellingPrice: menu.sellingPrice,
          totalRevenue,
          notes,
          soldAt: parsedDate,
        },
      });

      const freshMenu = await tx.restaurantMenu.findUnique({
        where: { id: menu.id },
        select: { stock: true },
      });
      const currentStock = freshMenu?.stock ?? 0;

      if (currentStock <= 0) {
        await notifyMenuOutOfStock(tx, {
          menuName: menu.name,
          currentStock,
          ownerId: session.user.id,
          restaurantUsername: session.user.username,
        });
      }

      return currentStock;
    });

    revalidateRestaurantPaths(session.user.username);

    const stockWarning =
      updatedStock <= 0
        ? ` ⚠️ Stok tersisa ${updatedStock} porsi (habis) — notifikasi dikirim.`
        : "";

    return {
      success: true,
      message: `Penjualan ${portionsSold} porsi "${menu.name}" (+Rp ${totalRevenue.toLocaleString("id-ID")}) berhasil dicatat!${stockWarning}`,
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("STOK_TIDAK_CUKUP:")) {
      const [, availStock, menuName] = error.message.split(":");
      return {
        success: false,
        message: `Stok "${menuName || "menu"}" tidak mencukupi (tersisa ${availStock || 0} porsi). Stok tidak boleh minus — tambah stok menu terlebih dahulu.`,
      };
    }
    console.error("Gagal mencatat penjualan menu:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat mencatat penjualan menu.",
    };
  }
}

export async function executeDeleteMenuSale(saleId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return {
        success: false,
        message: blockCheck.message || "Akun Anda diblokir oleh Admin.",
      };
    }

    const rateCheck = await checkServerActionRateLimit(
      "delete_menu_sale",
      session.user.id,
      20,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const sale = await prisma.restaurantMenuSale.findUnique({
      where: { id: saleId },
      include: { menu: { select: { id: true, soldCount: true, name: true } } },
    });

    if (!sale || sale.userId !== session.user.id) {
      return {
        success: false,
        message: "Riwayat penjualan menu tidak ditemukan.",
      };
    }

    await prisma.$transaction(async (tx) => {
      const balance = await lockAndGetRestaurantBalance(tx, session.user.id);
      if (balance.availableBalance < sale.totalRevenue) {
        throw new Error(
          `SALDO_SUDAH_TERPAKAI:${balance.availableBalance}:${sale.totalRevenue}`
        );
      }

      await tx.restaurantMenuSale.delete({ where: { id: saleId } });

      const nextSold = Math.max(
        0,
        (sale.menu?.soldCount || 0) - sale.portionsSold
      );
      await tx.restaurantMenu.update({
        where: { id: sale.menuId },
        data: {
          soldCount: nextSold,
          stock: { increment: sale.portionsSold },
        },
      });
    });

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Catatan penjualan "${sale.menu?.name || "menu"}" berhasil dihapus.`,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("SALDO_SUDAH_TERPAKAI:")
    ) {
      const [, avail, needed] = error.message.split(":");
      return {
        success: false,
        message: `Penjualan tidak dapat dihapus karena saldo pendapatannya sudah terpakai (saldo tersedia Rp ${Number(avail || 0).toLocaleString("id-ID")}, nominal penjualan Rp ${Number(needed || 0).toLocaleString("id-ID")}).`,
      };
    }
    console.error("Gagal menghapus catatan penjualan menu:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat menghapus catatan penjualan.",
    };
  }
}

export async function executeRecordSelfConsumption(input: {
  menuId: string;
  portions: number;
  consumedAt?: string;
  notes?: string;
}) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return {
        success: false,
        message: blockCheck.message || "Akun Anda diblokir oleh Admin.",
      };
    }

    const rateCheck = await checkServerActionRateLimit(
      "record_self_consumption",
      session.user.id,
      30,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const portions = Math.floor(Number(input.portions));
    if (!Number.isInteger(portions) || portions <= 0 || portions > 100_000) {
      return {
        success: false,
        message:
          "Jumlah porsi konsumsi sendiri harus bilangan bulat positif (1 - 100.000).",
      };
    }

    let parsedDate = new Date();
    if (input.consumedAt) {
      const candidate = new Date(input.consumedAt);
      if (!isNaN(candidate.getTime())) parsedDate = candidate;
    }

    const notes = sanitizePlainText(input.notes, 200) || null;

    const result = await prisma.$transaction(async (tx) => {
      const balance = await lockAndGetRestaurantBalance(tx, session.user.id);

      const menu = await tx.restaurantMenu.findUnique({
        where: { id: input.menuId },
      });

      if (!menu || menu.userId !== session.user.id) {
        throw new Error("MENU_NOT_FOUND");
      }

      const totalAmount = menu.sellingPrice * portions;
      if (balance.availableBalance < totalAmount) {
        throw new Error(
          `SALDO_TIDAK_CUKUP:${balance.availableBalance}:${totalAmount}`
        );
      }

      const decResult = await tx.restaurantMenu.updateMany({
        where: { id: menu.id, userId: session.user.id, stock: { gte: portions } },
        data: { stock: { decrement: portions } },
      });

      if (decResult.count === 0) {
        throw new Error(`STOK_TIDAK_CUKUP:${menu.stock}:${menu.name}`);
      }

      const freshMenu = await tx.restaurantMenu.findUnique({
        where: { id: menu.id },
        select: { stock: true },
      });
      const updatedStock = freshMenu?.stock ?? 0;

      if (updatedStock <= 0) {
        await notifyMenuOutOfStock(tx, {
          menuName: menu.name,
          currentStock: updatedStock,
          ownerId: session.user.id,
          restaurantUsername: session.user.username,
        });
      }

      await tx.restaurantSelfConsumption.create({
        data: {
          menuId: menu.id,
          userId: session.user.id,
          portions,
          unitPrice: menu.sellingPrice,
          totalAmount,
          notes:
            notes || "Konsumsi sendiri dari saldo pendapatan penjualan menu",
          consumedAt: parsedDate,
        },
      });

      return {
        menuName: menu.name,
        totalAmount,
        remainingBalance: balance.availableBalance - totalAmount,
        updatedStock,
      };
    });

    logServerEvent({
      severity: "INFO",
      action: "RESTAURANT_SELF_CONSUMPTION",
      message: `Restoran '${session.user.username}' mencatat konsumsi sendiri ${portions} porsi '${result.menuName}' (-Rp ${result.totalAmount.toLocaleString("id-ID")} dari saldo pendapatan)`,
      userId: session.user.id,
      endpoint: "ServerAction:recordSelfConsumptionAction",
      metadata: {
        menuId: input.menuId,
        portions,
        totalAmount: result.totalAmount,
      },
    }).catch(() => {});

    revalidateRestaurantPaths(session.user.username);

    const stockWarning =
      result.updatedStock <= 0
        ? ` ⚠️ Stok tersisa ${result.updatedStock} porsi (habis) — notifikasi dikirim.`
        : "";

    return {
      success: true,
      message: `Konsumsi sendiri ${portions} porsi "${result.menuName}" (-Rp ${result.totalAmount.toLocaleString("id-ID")} dari Saldo Pendapatan, sisa saldo Rp ${result.remainingBalance.toLocaleString("id-ID")}) berhasil dicatat!${stockWarning}`,
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "MENU_NOT_FOUND") {
        return {
          success: false,
          message: "Menu tidak ditemukan atau bukan milik Anda.",
        };
      }
      if (error.message.startsWith("SALDO_TIDAK_CUKUP:")) {
        const [, avail, needed] = error.message.split(":");
        return {
          success: false,
          message: `Saldo pendapatan penjualan menu tidak mencukupi (tersedia Rp ${Number(avail || 0).toLocaleString("id-ID")}, dibutuhkan Rp ${Number(needed || 0).toLocaleString("id-ID")}).`,
        };
      }
      if (error.message.startsWith("STOK_TIDAK_CUKUP:")) {
        const [, stock, name] = error.message.split(":");
        return {
          success: false,
          message: `Stok "${name || "menu"}" tidak mencukupi untuk konsumsi sendiri (tersisa ${stock || 0} porsi).`,
        };
      }
    }
    console.error("Gagal mencatat konsumsi sendiri:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat mencatat konsumsi sendiri.",
    };
  }
}

export async function executeDeleteSelfConsumption(consumptionId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return {
        success: false,
        message: blockCheck.message || "Akun Anda diblokir oleh Admin.",
      };
    }

    const rateCheck = await checkServerActionRateLimit(
      "delete_self_consumption",
      session.user.id,
      20,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const existing = await prisma.restaurantSelfConsumption.findUnique({
      where: { id: consumptionId },
      include: { menu: { select: { id: true, name: true } } },
    });

    if (!existing || existing.userId !== session.user.id) {
      return {
        success: false,
        message: "Catatan konsumsi sendiri tidak ditemukan.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.restaurantSelfConsumption.delete({
        where: { id: consumptionId },
      });

      await tx.restaurantMenu.update({
        where: { id: existing.menuId },
        data: { stock: { increment: existing.portions } },
      });
    });

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Catatan konsumsi sendiri "${existing.menu?.name || "menu"}" dihapus (saldo & stok porsi dikembalikan).`,
    };
  } catch (error) {
    console.error("Gagal menghapus catatan konsumsi sendiri:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat menghapus catatan konsumsi sendiri.",
    };
  }
}
