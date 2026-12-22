"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { logServerEvent } from "@/lib/system-logger";
import { sanitizePlainText } from "@/lib/security-validators";
import { notifyMenuOutOfStock } from "@/lib/menu-order-security";
import { lockAndGetRestaurantBalance } from "@/lib/restaurant-balance";
import {
  checkUserBlockedStatus,
  evaluateHppMarkupGuard,
  notifyAdminsPriceAlert,
  recordPriceAuditLog,
} from "@/lib/price-mitigation";
import type {
  MenuExpenseDetails,
  MenuIngredientInput,
  MenuPricingModeType,
} from "@/lib/restaurant-finance";
import type { Prisma } from "@prisma/client";

const ALLOWED_MENU_CATEGORIES = ["MAKANAN", "MINUMAN", "CAMILAN", "PAKET", "LAINNYA"];
const ALLOWED_PRICING_MODES: MenuPricingModeType[] = ["BIASA_HITUNG", "BELUM_BIASA"];
const ALLOWED_YIELD_UNITS = ["porsi", "pcs", "potong"];

export interface RestaurantMenuInput {
  name: string;
  category?: string;
  pricingMode: MenuPricingModeType;
  expenseAmount: number;
  expenseDetails?: MenuExpenseDetails | null;
  portionProduced?: number;
  yieldUnit?: string;
  sellingPrice: number;
  stock?: number;
  initialSoldCount?: number;
  notes?: string;
  usedIngredients?: MenuIngredientInput[];
  isClearance?: boolean;
  clearanceNote?: string;
  priceChangeReason?: string;
  priceJustification?: string;
  priceProofUrl?: string | null;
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

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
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
    const rawYieldUnit = (input.yieldUnit || "porsi").trim().toLowerCase();
    const yieldUnit = ALLOWED_YIELD_UNITS.includes(rawYieldUnit) ? rawYieldUnit : "porsi";
    const rawStock =
      input.stock !== undefined && input.stock !== null && !isNaN(Number(input.stock))
        ? Math.floor(Number(input.stock))
        : portionProduced;
    const stock = Math.min(Math.max(0, rawStock), 100_000);
    const initialSoldCount = Math.max(0, Math.floor(Number(input.initialSoldCount) || 0));
    const notes = sanitizePlainText(input.notes, 250) || null;

    // Agregasi bahan pokok yang dipakai dari stok yang sudah dibeli (batasi maks 50 bahan per menu)
    const mergedIngredients = new Map<string, number>();
    if (Array.isArray(input.usedIngredients)) {
      if (input.usedIngredients.length > 50) {
        return { success: false, message: "Maksimal 50 bahan pokok per menu." };
      }
      for (const item of input.usedIngredients) {
        const ingId = (item?.ingredientId || "").trim();
        const qty = Math.round((Number(item?.quantityUsed) || 0) * 1000) / 1000;
        if (!ingId || !Number.isFinite(qty) || qty <= 0 || qty > 100_000) continue;
        mergedIngredients.set(
          ingId,
          Math.round(((mergedIngredients.get(ingId) || 0) + qty) * 1000) / 1000
        );
      }
    }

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

    if (mergedIngredients.size === 0) {
      const availableIngredientCount = await prisma.restaurantIngredient.count({
        where: { userId: session.user.id, remainingQty: { gt: 0 } },
      });
      return {
        success: false,
        message:
          availableIngredientCount === 0
            ? "Bahan untuk menu tidak ada! Selesaikan pesanan bahan baku dari Hub atau tambah stok bahan dapur terlebih dahulu."
            : "Bahan untuk menu belum dipilih. Pilih minimal 1 bahan pokok dari stok yang tersedia di restoran.",
      };
    }

    const expenseDetailsJson = sanitizeExpenseDetails(input.expenseDetails);

    const createdMenu = await prisma.$transaction(async (tx) => {
      let ingredientCostSum = 0;
      const usageRows: Array<{
        ingredientId: string;
        quantityUsed: number;
        unit: string;
        unitCost: number;
        totalCost: number;
      }> = [];

      if (mergedIngredients.size > 0) {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${session.user.id} FOR UPDATE`;
        const ingIds = Array.from(mergedIngredients.keys());
        const dbIngredients = await tx.restaurantIngredient.findMany({
          where: { id: { in: ingIds }, userId: session.user.id },
        });
        if (dbIngredients.length !== ingIds.length) {
          throw new Error("INGREDIENT_NOT_FOUND");
        }
        const ingMap = new Map(dbIngredients.map((i) => [i.id, i]));

        for (const [ingId, qtyUsed] of mergedIngredients.entries()) {
          const ing = ingMap.get(ingId)!;
          if (ing.remainingQty + 1e-6 < qtyUsed) {
            throw new Error(`BAHAN_TIDAK_CUKUP:${ing.name}:${ing.remainingQty}:${ing.unit}`);
          }
          const nextRemaining = Math.max(
            0,
            Math.round((ing.remainingQty - qtyUsed) * 1000) / 1000
          );
          await tx.restaurantIngredient.update({
            where: { id: ing.id },
            data: { remainingQty: nextRemaining },
          });

          const totalCost = Math.round(qtyUsed * ing.costPerUnit);
          ingredientCostSum += totalCost;
          usageRows.push({
            ingredientId: ing.id,
            quantityUsed: qtyUsed,
            unit: ing.unit,
            unitCost: ing.costPerUnit,
            totalCost,
          });
        }
      }

      const finalExpenseAmount = Math.max(expenseAmount, ingredientCostSum);
      const hppPerPortion =
        portionProduced > 0 ? Math.round(finalExpenseAmount / portionProduced) : finalExpenseAmount;
      const cleanJustification = sanitizePlainText(input.priceJustification, 500) || null;
      const cleanProofUrl =
        typeof input.priceProofUrl === "string" && input.priceProofUrl.startsWith("data:image/")
          ? input.priceProofUrl.slice(0, 2_200_000)
          : null;

      const hppCheck = evaluateHppMarkupGuard({
        sellingPrice,
        hppPokok: hppPerPortion,
        isClearance: false,
        justification: cleanJustification,
        proofUrl: cleanProofUrl,
        roleLabel: "Restoran",
      });

      if (!hppCheck.allowed) {
        throw new Error(`HPP_PROOF_REQUIRED:${hppCheck.errorMessage}`);
      }

      const finalReviewStatus = hppCheck.triggersAdminAlert ? "PENDING_REVIEW" : "NORMAL";

      const menu = await tx.restaurantMenu.create({
        data: {
          name,
          category,
          pricingMode,
          expenseAmount: finalExpenseAmount,
          expenseDetails: expenseDetailsJson,
          portionProduced,
          yieldUnit,
          sellingPrice,
          stock,
          soldCount: initialSoldCount,
          notes,
          priceReviewStatus: finalReviewStatus,
          priceDeviationPercent: hppCheck.hppMarkupPct,
          priceJustification: cleanJustification,
          priceProofUrl: cleanProofUrl,
          userId: session.user.id,
        },
      });

      if (usageRows.length > 0) {
        await tx.restaurantMenuIngredient.createMany({
          data: usageRows.map((u) => ({
            menuId: menu.id,
            userId: session.user.id,
            ingredientId: u.ingredientId,
            quantityUsed: u.quantityUsed,
            unit: u.unit,
            unitCost: u.unitCost,
            totalCost: u.totalCost,
            notes: `Pemakaian awal bahan pokok untuk menu "${name}"`,
          })),
        });
      }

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

      await recordPriceAuditLog(tx, {
        entityType: "RESTAURANT_MENU",
        entityName: name,
        action: "INITIAL_PRICE",
        oldPrice: null,
        newPrice: sellingPrice,
        originPrice: hppPerPortion,
        deviationPercent: hppCheck.hppMarkupPct,
        isClearance: false,
        reviewStatus: finalReviewStatus,
        reason: cleanJustification || "Penetapan harga menu awal restoran",
        proofUrl: cleanProofUrl,
        actorId: session.user.id,
        actorRole: "RESTAURANT",
        menuId: menu.id,
      });

      if (hppCheck.triggersAdminAlert) {
        await notifyAdminsPriceAlert(tx, {
          actorName: session.user.name || "Restoran",
          actorUsername: session.user.username || session.user.id,
          actorRole: "RESTAURANT",
          entityName: name,
          hppPokok: hppPerPortion,
          sellingPrice,
          deviationPercent: hppCheck.hppMarkupPct ?? 25,
          reason: cleanJustification,
        });
      }

      return menu;
    });

    logServerEvent({
      severity: "INFO",
      action: "RESTAURANT_CREATE_MENU",
      message: `Restoran '${session.user.username}' menambah menu '${name}' (Mode: ${pricingMode}, Pengeluaran: Rp ${createdMenu.expenseAmount.toLocaleString("id-ID")}, Harga Jual: Rp ${sellingPrice.toLocaleString("id-ID")}/${yieldUnit})`,
      userId: session.user.id,
      endpoint: "ServerAction:createRestaurantMenuAction",
      metadata: {
        menuId: createdMenu.id,
        pricingMode,
        expenseAmount: createdMenu.expenseAmount,
        sellingPrice,
        yieldUnit,
      },
    }).catch(() => {});

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Menu "${name}" (${portionProduced} ${yieldUnit}) berhasil disimpan & tampil di halaman menu!`,
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.startsWith("HPP_PROOF_REQUIRED:")) {
        return { success: false, message: error.message.slice("HPP_PROOF_REQUIRED:".length) };
      }
      if (error.message === "INGREDIENT_NOT_FOUND") {
        return { success: false, message: "Sebagian bahan pokok tidak ditemukan di stok Anda." };
      }
      if (error.message.startsWith("BAHAN_TIDAK_CUKUP:")) {
        const [, ingName, rem, unit] = error.message.split(":");
        return {
          success: false,
          message: `Stok bahan "${ingName}" tidak mencukupi (tersisa ${rem} ${unit}).`,
        };
      }
    }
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

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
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
    const rawYieldUnit = (input.yieldUnit || existing.yieldUnit || "porsi").trim().toLowerCase();
    const yieldUnit = ALLOWED_YIELD_UNITS.includes(rawYieldUnit) ? rawYieldUnit : existing.yieldUnit;
    const stock =
      input.stock !== undefined && input.stock !== null && !isNaN(Number(input.stock))
        ? Math.min(Math.max(0, Math.floor(Number(input.stock))), 100_000)
        : existing.stock;
    const notes = sanitizePlainText(input.notes, 250) || null;
    const isClearance = Boolean(input.isClearance);
    const clearanceNote = sanitizePlainText(input.clearanceNote, 200) || null;
    const priceChangeReason = sanitizePlainText(input.priceChangeReason, 300) || null;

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

    // Kunci harga normal sebelumnya saat Mode Diskon Tutup Restoran diaktifkan (anti diskon palsu)
    const lockedNormalPrice = isClearance
      ? existing.isClearance && existing.normalPriceBeforeClearance
        ? existing.normalPriceBeforeClearance
        : existing.sellingPrice
      : null;

    if (isClearance && lockedNormalPrice !== null && sellingPrice >= lockedNormalPrice) {
      return {
        success: false,
        message: `Mode Diskon Tutup mensyaratkan harga jual lebih rendah dari harga normal sebelumnya (Rp ${lockedNormalPrice.toLocaleString("id-ID")}).`,
      };
    }

    const expenseDetailsJson = sanitizeExpenseDetails(input.expenseDetails);
    const hppPerPortion =
      portionProduced > 0 ? Math.round(expenseAmount / portionProduced) : expenseAmount;
    const cleanJustification =
      sanitizePlainText(input.priceJustification, 500) ||
      existing.priceJustification ||
      null;
    const incomingProofUrl =
      typeof input.priceProofUrl === "string" && input.priceProofUrl.startsWith("data:image/")
        ? input.priceProofUrl.slice(0, 2_200_000)
        : null;
    const effectiveProofUrl = incomingProofUrl ?? existing.priceProofUrl ?? null;

    const hppCheck = evaluateHppMarkupGuard({
      sellingPrice,
      hppPokok: hppPerPortion,
      isClearance,
      justification: isClearance ? null : cleanJustification,
      proofUrl: effectiveProofUrl,
      roleLabel: "Restoran",
    });

    if (!hppCheck.allowed) {
      return {
        success: false,
        message: hppCheck.errorMessage || "Wajib melampirkan bukti kuat untuk margin >25% dari HPP pokok.",
      };
    }

    const finalReviewStatus = hppCheck.triggersAdminAlert ? "PENDING_REVIEW" : "NORMAL";
    const priceChanged = existing.sellingPrice !== sellingPrice;
    const clearanceChanged = existing.isClearance !== isClearance;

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
          yieldUnit,
          sellingPrice,
          stock,
          notes,
          priceReviewStatus: finalReviewStatus,
          priceDeviationPercent: hppCheck.hppMarkupPct,
          priceJustification: isClearance ? null : cleanJustification,
          ...(incomingProofUrl && { priceProofUrl: incomingProofUrl }),
          isClearance,
          clearanceNote: isClearance ? (clearanceNote || "Diskon menjelang tutup restoran") : null,
          normalPriceBeforeClearance: lockedNormalPrice,
          clearanceActivatedAt: isClearance
            ? existing.clearanceActivatedAt ?? new Date()
            : null,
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
          entityType: "RESTAURANT_MENU",
          entityName: name,
          action: auditAction,
          oldPrice: existing.sellingPrice,
          newPrice: sellingPrice,
          originPrice: hppPerPortion,
          deviationPercent: hppCheck.hppMarkupPct,
          isClearance,
          reviewStatus: finalReviewStatus,
          reason: isClearance
            ? clearanceNote || "Aktivasi Mode Diskon Tutup Restoran (habiskan stok / tutup biaya)"
            : cleanJustification || priceChangeReason || "Perubahan harga jual menu restoran",
          proofUrl: effectiveProofUrl,
          actorId: session.user.id,
          actorRole: "RESTAURANT",
          menuId: existing.id,
        });

        if (hppCheck.triggersAdminAlert) {
          await notifyAdminsPriceAlert(tx, {
            actorName: session.user.name || "Restoran",
            actorUsername: session.user.username || session.user.id,
            actorRole: "RESTAURANT",
            entityName: name,
            hppPokok: hppPerPortion,
            sellingPrice,
            deviationPercent: hppCheck.hppMarkupPct ?? 25,
            reason: cleanJustification,
          });
        }
      }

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
    revalidatePath("/admin");

    return {
      success: true,
      message: isClearance
        ? `Mode Diskon Tutup aktif untuk menu "${name}" (Rp ${sellingPrice.toLocaleString("id-ID")}/${yieldUnit})!`
        : `Menu "${name}" berhasil diperbarui!`,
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

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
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

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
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

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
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
      const balance = await lockAndGetRestaurantBalance(tx, session.user.id);
      if (balance.availableBalance < sale.totalRevenue) {
        throw new Error(
          `SALDO_SUDAH_TERPAKAI:${balance.availableBalance}:${sale.totalRevenue}`
        );
      }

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
    if (error instanceof Error && error.message.startsWith("SALDO_SUDAH_TERPAKAI:")) {
      const [, avail, needed] = error.message.split(":");
      return {
        success: false,
        message: `Penjualan tidak dapat dihapus karena saldo pendapatannya sudah terpakai (saldo tersedia Rp ${Number(avail || 0).toLocaleString("id-ID")}, nominal penjualan Rp ${Number(needed || 0).toLocaleString("id-ID")}).`,
      };
    }
    console.error("Gagal menghapus catatan penjualan menu:", error);
    return { success: false, message: "Terjadi kesalahan saat menghapus catatan penjualan." };
  }
}

export async function recordSelfConsumptionAction(input: {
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
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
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
        message: "Jumlah porsi konsumsi sendiri harus bilangan bulat positif (1 - 100.000).",
      };
    }

    let parsedDate = new Date();
    if (input.consumedAt) {
      const candidate = new Date(input.consumedAt);
      if (!isNaN(candidate.getTime())) {
        parsedDate = candidate;
      }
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
        where: {
          id: menu.id,
          userId: session.user.id,
          stock: { gte: portions },
        },
        data: {
          stock: { decrement: portions },
        },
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
          notes: notes || "Konsumsi sendiri dari saldo pendapatan penjualan menu",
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
        return { success: false, message: "Menu tidak ditemukan atau bukan milik Anda." };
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

export async function deleteSelfConsumptionAction(consumptionId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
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
      return { success: false, message: "Catatan konsumsi sendiri tidak ditemukan." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.restaurantSelfConsumption.delete({
        where: { id: consumptionId },
      });

      await tx.restaurantMenu.update({
        where: { id: existing.menuId },
        data: {
          stock: { increment: existing.portions },
        },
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

export async function addIngredientUsageToMenuAction(input: {
  menuId: string;
  ingredientId: string;
  quantityUsed: number;
  addedStock?: number;
  notes?: string;
}) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit(
      "add_menu_ingredient_usage",
      session.user.id,
      30,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const quantityUsed = Math.round((Number(input.quantityUsed) || 0) * 1000) / 1000;
    if (!Number.isFinite(quantityUsed) || quantityUsed <= 0 || quantityUsed > 100_000) {
      return {
        success: false,
        message: "Jumlah pemakaian bahan pokok harus lebih dari 0.",
      };
    }

    const addedStock = Math.max(0, Math.min(100_000, Math.floor(Number(input.addedStock) || 0)));
    const notes = sanitizePlainText(input.notes, 200) || null;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${session.user.id} FOR UPDATE`;

      const [menu, ing] = await Promise.all([
        tx.restaurantMenu.findUnique({ where: { id: input.menuId } }),
        tx.restaurantIngredient.findUnique({ where: { id: input.ingredientId } }),
      ]);

      if (!menu || menu.userId !== session.user.id) {
        throw new Error("MENU_NOT_FOUND");
      }
      if (!ing || ing.userId !== session.user.id) {
        throw new Error("INGREDIENT_NOT_FOUND");
      }
      if (ing.remainingQty + 1e-6 < quantityUsed) {
        throw new Error(`BAHAN_TIDAK_CUKUP:${ing.name}:${ing.remainingQty}:${ing.unit}`);
      }

      const nextRemaining = Math.max(
        0,
        Math.round((ing.remainingQty - quantityUsed) * 1000) / 1000
      );
      const totalCost = Math.round(quantityUsed * ing.costPerUnit);

      await tx.restaurantIngredient.update({
        where: { id: ing.id },
        data: { remainingQty: nextRemaining },
      });

      await tx.restaurantMenuIngredient.create({
        data: {
          menuId: menu.id,
          ingredientId: ing.id,
          userId: session.user.id,
          quantityUsed,
          unit: ing.unit,
          unitCost: ing.costPerUnit,
          totalCost,
          notes: notes || `Pemakaian bahan untuk menu "${menu.name}"`,
        },
      });

      await tx.restaurantMenu.update({
        where: { id: menu.id },
        data: {
          expenseAmount: { increment: totalCost },
          ...(addedStock > 0
            ? {
                stock: { increment: addedStock },
                portionProduced: { increment: addedStock },
              }
            : {}),
        },
      });

      return {
        menuName: menu.name,
        ingName: ing.name,
        unit: ing.unit,
        totalCost,
        nextRemaining,
      };
    });

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Pemakaian ${quantityUsed} ${result.unit} "${result.ingName}" (+HPP Rp ${result.totalCost.toLocaleString("id-ID")}) dicatat ke "${result.menuName}"! Sisa stok bahan: ${result.nextRemaining} ${result.unit}.`,
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "MENU_NOT_FOUND") {
        return { success: false, message: "Menu tidak ditemukan." };
      }
      if (error.message === "INGREDIENT_NOT_FOUND") {
        return { success: false, message: "Stok bahan pokok tidak ditemukan." };
      }
      if (error.message.startsWith("BAHAN_TIDAK_CUKUP:")) {
        const [, ingName, rem, unit] = error.message.split(":");
        return {
          success: false,
          message: `Stok bahan "${ingName}" tidak mencukupi (tersisa ${rem} ${unit}).`,
        };
      }
    }
    console.error("Gagal mencatat pemakaian bahan:", error);
    return { success: false, message: "Terjadi kesalahan saat mencatat pemakaian bahan." };
  }
}

export async function deleteMenuIngredientUsageAction(usageId: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit(
      "delete_menu_ingredient_usage",
      session.user.id,
      20,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const usage = await prisma.restaurantMenuIngredient.findUnique({
      where: { id: usageId },
      include: {
        menu: { select: { id: true, name: true, expenseAmount: true } },
        ingredient: { select: { id: true, name: true, remainingQty: true } },
      },
    });

    if (!usage || usage.userId !== session.user.id) {
      return { success: false, message: "Catatan pemakaian bahan tidak ditemukan." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${session.user.id} FOR UPDATE`;

      await tx.restaurantMenuIngredient.delete({ where: { id: usageId } });

      if (usage.ingredient) {
        const restored = Math.round((usage.ingredient.remainingQty + usage.quantityUsed) * 1000) / 1000;
        await tx.restaurantIngredient.update({
          where: { id: usage.ingredientId },
          data: { remainingQty: restored },
        });
      }

      if (usage.menu) {
        await tx.restaurantMenu.update({
          where: { id: usage.menuId },
          data: {
            expenseAmount: Math.max(0, usage.menu.expenseAmount - usage.totalCost),
          },
        });
      }
    });

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Pemakaian "${usage.ingredient?.name || "bahan"}" dihapus — stok bahan dikembalikan & HPP menu disesuaikan.`,
    };
  } catch (error) {
    console.error("Gagal menghapus pemakaian bahan:", error);
    return { success: false, message: "Terjadi kesalahan saat menghapus catatan pemakaian bahan." };
  }
}

export async function addManualIngredientAction(input: {
  name: string;
  unit: string;
  purchasedQty: number;
  costPerUnit: number;
}) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return { success: false, message: "Akses tidak diizinkan." };
    }

    const blockCheck = await checkUserBlockedStatus(prisma, session.user.id);
    if (blockCheck.blocked) {
      return { success: false, message: blockCheck.message || "Akun Anda diblokir oleh Admin." };
    }

    const rateCheck = await checkServerActionRateLimit(
      "add_manual_ingredient",
      session.user.id,
      20,
      60 * 1000
    );
    if (!rateCheck.allowed) {
      return { success: false, message: rateCheck.message };
    }

    const name = sanitizePlainText(input.name, 100);
    const unit = sanitizePlainText(input.unit, 20) || "kg";
    const purchasedQty = Math.round((Number(input.purchasedQty) || 0) * 1000) / 1000;
    const costPerUnit = Math.floor(Number(input.costPerUnit));

    if (!name || !Number.isFinite(purchasedQty) || purchasedQty <= 0 || purchasedQty > 100_000) {
      return { success: false, message: "Nama bahan dan jumlah stok (> 0) wajib diisi." };
    }
    if (isNaN(costPerUnit) || costPerUnit < 0 || costPerUnit > 100_000_000) {
      return { success: false, message: "Harga beli per satuan tidak valid." };
    }

    const totalCost = Math.round(purchasedQty * costPerUnit);

    await prisma.restaurantIngredient.create({
      data: {
        name,
        unit,
        purchasedQty,
        remainingQty: purchasedQty,
        costPerUnit,
        totalCost,
        orderNumber: "INPUT-MANUAL",
        userId: session.user.id,
      },
    });

    revalidateRestaurantPaths(session.user.username);

    return {
      success: true,
      message: `Stok bahan "${name}" (${purchasedQty} ${unit} @ Rp ${costPerUnit.toLocaleString("id-ID")}) berhasil ditambahkan!`,
    };
  } catch (error) {
    console.error("Gagal menambah bahan pokok:", error);
    return { success: false, message: "Terjadi kesalahan saat menyimpan bahan pokok." };
  }
}
