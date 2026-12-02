"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { logServerEvent } from "@/lib/system-logger";
import { sanitizePlainText } from "@/lib/security-validators";
import { notifyMenuOutOfStock } from "@/lib/menu-order-security";
import type { MenuExpenseDetails, MenuPricingModeType } from "@/lib/restaurant-finance";
import type { Prisma } from "@prisma/client";

const ALLOWED_MENU_CATEGORIES = ["MAKANAN", "MINUMAN", "CAMILAN", "PAKET", "LAINNYA"];
const ALLOWED_PRICING_MODES: MenuPricingModeType[] = ["BIASA_HITUNG", "BELUM_BIASA"];

export interface RestaurantMenuInput {
  name: string;
  category?: string;
  pricingMode: MenuPricingModeType;
  expenseAmount: number;
  expenseDetails?: MenuExpenseDetails | null;
  portionProduced?: number;
  sellingPrice: number;
  stock?: number;
  initialSoldCount?: number;
  notes?: string;
}

function sanitizeExpenseDetails(
  raw?: MenuExpenseDetails | null
): Prisma.InputJsonValue | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const sanitizeNum = (val: unknown, max = 1_000_000_000) => {
    const n = Math.round(Number(val) || 0);
    return Math.min(Math.max(0, n), max);
  };
  return {
    mainIngredientCost: sanitizeNum(raw.mainIngredientCost),
    spiceCost: sanitizeNum(raw.spiceCost),
    gasOilCost: sanitizeNum(raw.gasOilCost),
    packagingCost: sanitizeNum(raw.packagingCost),
    laborOtherCost: sanitizeNum(raw.laborOtherCost),
    targetMarginPercent: sanitizeNum(raw.targetMarginPercent, 1000),
    unitCostInput: sanitizeNum(raw.unitCostInput),
  };
}

function revalidateRestaurantPaths(username?: string) {
  revalidatePath("/restoran");
  revalidatePath("/restoran/keuangan");
  revalidatePath("/menu");
  if (username) {
    revalidatePath(`/menu/${encodeURIComponent(username)}`);
  }
}

export async function createRestaurantMenuAction(input: RestaurantMenuInput) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const rateCheck = await checkServerActionRateLimit(
      "create_restaurant_menu",
      session.user.id,
      30,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const name = sanitizePlainText(input.name, 100);
    const rawCat = (input.category || "").trim().toUpperCase();
    const category = ALLOWED_MENU_CATEGORIES.includes(rawCat) ? rawCat : "MAKANAN";
    const pricingMode: MenuPricingModeType = ALLOWED_PRICING_MODES.includes(input.pricingMode)
      ? input.pricingMode
      : "BELUM_BIASA";

    const expenseAmount = Math.floor(Number(input.expenseAmount));
    const sellingPrice = Math.floor(Number(input.sellingPrice));
    const portionProduced = Math.max(1, Math.floor(Number(input.portionProduced) || 1));
    const rawStock =
      input.stock !== undefined && input.stock !== null && !isNaN(Number(input.stock))
        ? Math.floor(Number(input.stock))
        : Math.max(10, portionProduced);
    const stock = Math.min(Math.max(0, rawStock), 100_000);
    const initialSoldCount = Math.max(0, Math.floor(Number(input.initialSoldCount) || 0));
    const notes = sanitizePlainText(input.notes, 250) || null;

    if (!name) {
      return { success: false, message: "Nama menu wajib diisi." };
    }
    if (isNaN(expenseAmount) || expenseAmount < 0 || expenseAmount > 1_000_000_000) {
      return {
        success: false,
        message: "Pengeluaran per menu harus berupa angka valid (0 - Rp 1 Miliar).",
      };
    }
    if (isNaN(sellingPrice) || sellingPrice <= 0 || sellingPrice > 100_000_000) {
      return {
        success: false,
        message: "Harga jual per menu harus lebih dari Rp 0 (maks Rp 100 Juta).",
      };
    }
    if (portionProduced > 100_000 || initialSoldCount > 100_000) {
      return {
        success: false,
        message: "Jumlah porsi tidak valid (maksimal 100.000 porsi).",
      };
    }

    const expenseDetailsJson = sanitizeExpenseDetails(input.expenseDetails);

    const createdMenu = await prisma.$transaction(async (tx) => {
      const menu = await tx.restaurantMenu.create({
        data: {
          name,
          category,
          pricingMode,
          expenseAmount,
          expenseDetails: expenseDetailsJson,
          portionProduced,
          sellingPrice,
          stock,
          soldCount: initialSoldCount,
          notes,
          userId: session.user.id,
        },
      });

      if (stock <= 0) {
        await notifyMenuOutOfStock(tx, {
          menuName: name,
          currentStock: stock,
          ownerId: session.user.id,
          restaurantUsername: session.user.username,
        });
      }

      if (initialSoldCount > 0) {
        await tx.restaurantMenuSale.create({
          data: {
            menuId: menu.id,
            userId: session.user.id,
            portionsSold: initialSoldCount,
            sellingPrice,
            totalRevenue: sellingPrice * initialSoldCount,
            notes: "Penjualan awal saat input menu",
            soldAt: new Date(),
          },
        });
      }

      return menu;
    });

    logServerEvent({
      severity: "INFO",
      action: "RESTAURANT_CREATE_MENU",
      message: `Restoran '${session.user.username}' menambah menu '${name}' (Mode: ${pricingMode}, Pengeluaran: Rp ${expenseAmount.toLocaleString("id-ID")}, Harga Jual: Rp ${sellingPrice.toLocaleString("id-ID")})`,
      userId: session.user.id,
      endpoint: "ServerAction:createRestaurantMenuAction",
      metadata: { menuId: createdMenu.id, pricingMode, expenseAmount, sellingPrice },
    }).catch(() => {});

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Menu "${name}" dan hitungannya berhasil disimpan!`,
    };
  } catch (error) {
    console.error("Gagal menambah menu restoran:", error);
    return {
      success: false,
      message: "Terjadi kesalahan saat menyimpan menu restoran.",
    };
  }
}

export async function updateRestaurantMenuAction(
  menuId: string,
  input: Omit<RestaurantMenuInput, "initialSoldCount">
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const rateCheck = await checkServerActionRateLimit(
      "update_restaurant_menu",
      session.user.id,
      30,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const existing = await prisma.restaurantMenu.findUnique({
      where: { id: menuId },
    });

    if (!existing || existing.userId !== session.user.id) {
      return { success: false, message: "Menu tidak ditemukan atau bukan milik Anda." };
    }

    const name = sanitizePlainText(input.name, 100);
    const rawCat = (input.category || "").trim().toUpperCase();
    const category = ALLOWED_MENU_CATEGORIES.includes(rawCat) ? rawCat : existing.category;
    const pricingMode: MenuPricingModeType = ALLOWED_PRICING_MODES.includes(input.pricingMode)
      ? input.pricingMode
      : (existing.pricingMode as MenuPricingModeType);

    const expenseAmount = Math.floor(Number(input.expenseAmount));
    const sellingPrice = Math.floor(Number(input.sellingPrice));
    const portionProduced = Math.max(1, Math.floor(Number(input.portionProduced) || 1));
    const stock =
      input.stock !== undefined && input.stock !== null && !isNaN(Number(input.stock))
        ? Math.min(Math.max(0, Math.floor(Number(input.stock))), 100_000)
        : existing.stock;
    const notes = sanitizePlainText(input.notes, 250) || null;

    if (!name) {
      return { success: false, message: "Nama menu wajib diisi." };
    }
    if (isNaN(expenseAmount) || expenseAmount < 0 || expenseAmount > 1_000_000_000) {
      return {
        success: false,
        message: "Pengeluaran per menu harus valid (0 - Rp 1 Miliar).",
      };
    }
    if (isNaN(sellingPrice) || sellingPrice <= 0 || sellingPrice > 100_000_000) {
      return {
        success: false,
        message: "Harga jual per menu harus lebih dari Rp 0.",
      };
    }

    const expenseDetailsJson = sanitizeExpenseDetails(input.expenseDetails);

    await prisma.$transaction(async (tx) => {
      await tx.restaurantMenu.update({
        where: { id: menuId },
        data: {
          name,
          category,
          pricingMode,
          expenseAmount,
          expenseDetails: expenseDetailsJson,
          portionProduced,
          sellingPrice,
          stock,
          notes,
        },
      });

      if (stock <= 0 && existing.stock > 0) {
        await notifyMenuOutOfStock(tx, {
          menuName: name,
          currentStock: stock,
          ownerId: session.user.id,
          restaurantUsername: session.user.username,
        });
      }
    });

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Menu "${name}" berhasil diperbarui!`,
    };
  } catch (error) {
    console.error("Gagal mengupdate menu restoran:", error);
    return { success: false, message: "Terjadi kesalahan saat memperbarui menu." };
  }
}

export async function deleteRestaurantMenuAction(menuId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const rateCheck = await checkServerActionRateLimit(
      "delete_restaurant_menu",
      session.user.id,
      20,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const existing = await prisma.restaurantMenu.findUnique({
      where: { id: menuId },
    });

    if (!existing || existing.userId !== session.user.id) {
      return { success: false, message: "Menu tidak ditemukan atau bukan milik Anda." };
    }

    await prisma.restaurantMenu.delete({
      where: { id: menuId },
    });

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Menu "${existing.name}" berhasil dihapus.`,
    };
  } catch (error) {
    console.error("Gagal menghapus menu restoran:", error);
    return { success: false, message: "Terjadi kesalahan saat menghapus menu." };
  }
}

export async function recordMenuSaleAction(input: {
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
    if (!Number.isInteger(portionsSold) || portionsSold <= 0 || portionsSold > 100_000) {
      return {
        success: false,
        message: "Jumlah porsi terjual harus bilangan bulat positif (1 - 100.000).",
      };
    }

    const menu = await prisma.restaurantMenu.findUnique({
      where: { id: input.menuId },
    });

    if (!menu || menu.userId !== session.user.id) {
      return { success: false, message: "Menu tidak ditemukan atau bukan milik Anda." };
    }

    let parsedDate = new Date();
    if (input.soldAt) {
      const candidate = new Date(input.soldAt);
      if (!isNaN(candidate.getTime())) {
        parsedDate = candidate;
      }
    }

    const notes = (input.notes || "").trim().slice(0, 200) || null;
    const totalRevenue = menu.sellingPrice * portionsSold;

    const updatedStock = await prisma.$transaction(async (tx) => {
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

      const updatedMenu = await tx.restaurantMenu.update({
        where: { id: menu.id },
        data: {
          soldCount: { increment: portionsSold },
          stock: { decrement: portionsSold },
        },
        select: { stock: true },
      });

      if (updatedMenu.stock <= 0) {
        await notifyMenuOutOfStock(tx, {
          menuName: menu.name,
          currentStock: updatedMenu.stock,
          ownerId: session.user.id,
          restaurantUsername: session.user.username,
        });
      }

      return updatedMenu.stock;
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
    console.error("Gagal mencatat penjualan menu:", error);
    return { success: false, message: "Terjadi kesalahan saat mencatat penjualan menu." };
  }
}

export async function deleteMenuSaleAction(saleId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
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
      return { success: false, message: "Riwayat penjualan menu tidak ditemukan." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.restaurantMenuSale.delete({
        where: { id: saleId },
      });

      const nextSold = Math.max(0, (sale.menu?.soldCount || 0) - sale.portionsSold);
      await tx.restaurantMenu.update({
        where: { id: sale.menuId },
        data: { soldCount: nextSold },
      });
    });

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Catatan penjualan "${sale.menu?.name || "menu"}" berhasil dihapus.`,
    };
  } catch (error) {
    console.error("Gagal menghapus catatan penjualan menu:", error);
    return { success: false, message: "Terjadi kesalahan saat menghapus catatan penjualan." };
  }
}
