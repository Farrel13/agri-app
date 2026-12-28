import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { logServerEvent } from "@/lib/system-logger";
import { sanitizePlainText } from "@/lib/security-validators";
import { notifyMenuOutOfStock } from "@/lib/menu-order-security";
import {
  checkUserBlockedStatus,
  evaluateHppMarkupGuard,
  notifyAdminsPriceAlert,
  recordPriceAuditLog,
} from "@/lib/price-mitigation";
import type { MenuPricingModeType } from "@/lib/restaurant-finance";
import {
  ALLOWED_MENU_CATEGORIES,
  ALLOWED_PRICING_MODES,
  ALLOWED_YIELD_UNITS,
  revalidateRestaurantPaths,
  sanitizeExpenseDetails,
  type RestaurantMenuInput,
} from "./helpers";

export async function executeCreateRestaurantMenu(input: RestaurantMenuInput) {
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
    const category = ALLOWED_MENU_CATEGORIES.includes(rawCat)
      ? rawCat
      : "MAKANAN";
    const pricingMode: MenuPricingModeType = ALLOWED_PRICING_MODES.includes(
      input.pricingMode
    )
      ? input.pricingMode
      : "BELUM_BIASA";

    const expenseAmount = Math.floor(Number(input.expenseAmount));
    const sellingPrice = Math.floor(Number(input.sellingPrice));
    const portionProduced = Math.max(
      1,
      Math.floor(Number(input.portionProduced) || 1)
    );
    const rawYieldUnit = (input.yieldUnit || "porsi").trim().toLowerCase();
    const yieldUnit = ALLOWED_YIELD_UNITS.includes(rawYieldUnit)
      ? rawYieldUnit
      : "porsi";
    const rawStock =
      input.stock !== undefined &&
      input.stock !== null &&
      !isNaN(Number(input.stock))
        ? Math.floor(Number(input.stock))
        : portionProduced;
    const stock = Math.min(Math.max(0, rawStock), 100_000);
    const initialSoldCount = Math.max(
      0,
      Math.floor(Number(input.initialSoldCount) || 0)
    );
    const notes = sanitizePlainText(input.notes, 250) || null;

    const mergedIngredients = new Map<string, number>();
    if (Array.isArray(input.usedIngredients)) {
      if (input.usedIngredients.length > 50) {
        return { success: false, message: "Maksimal 50 bahan pokok per menu." };
      }
      for (const item of input.usedIngredients) {
        const ingId = (item?.ingredientId || "").trim();
        const qty = Math.round((Number(item?.quantityUsed) || 0) * 1000) / 1000;
        if (!ingId || !Number.isFinite(qty) || qty <= 0 || qty > 100_000)
          continue;
        mergedIngredients.set(
          ingId,
          Math.round(((mergedIngredients.get(ingId) || 0) + qty) * 1000) / 1000
        );
      }
    }

    if (!name) {
      return { success: false, message: "Nama menu wajib diisi." };
    }
    if (
      isNaN(expenseAmount) ||
      expenseAmount < 0 ||
      expenseAmount > 1_000_000_000
    ) {
      return {
        success: false,
        message:
          "Pengeluaran per menu harus berupa angka valid (0 - Rp 1 Miliar).",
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
            throw new Error(
              `BAHAN_TIDAK_CUKUP:${ing.name}:${ing.remainingQty}:${ing.unit}`
            );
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
        portionProduced > 0
          ? Math.round(finalExpenseAmount / portionProduced)
          : finalExpenseAmount;
      const cleanJustification =
        sanitizePlainText(input.priceJustification, 500) || null;
      const cleanProofUrl =
        typeof input.priceProofUrl === "string" &&
        input.priceProofUrl.startsWith("data:image/")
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

      const finalReviewStatus = hppCheck.triggersAdminAlert
        ? "PENDING_REVIEW"
        : "NORMAL";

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
        return {
          success: false,
          message: error.message.slice("HPP_PROOF_REQUIRED:".length),
        };
      }
      if (error.message === "INGREDIENT_NOT_FOUND") {
        return {
          success: false,
          message: "Sebagian bahan pokok tidak ditemukan di stok Anda.",
        };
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
