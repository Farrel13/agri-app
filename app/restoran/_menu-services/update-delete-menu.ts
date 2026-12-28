import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { revalidatePath } from "next/cache";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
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

export async function executeUpdateRestaurantMenu(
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
      return {
        success: false,
        message: blockCheck.message || "Akun Anda diblokir oleh Admin.",
      };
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
      return {
        success: false,
        message: "Menu tidak ditemukan atau bukan milik Anda.",
      };
    }

    const name = sanitizePlainText(input.name, 100);
    const rawCat = (input.category || "").trim().toUpperCase();
    const category = ALLOWED_MENU_CATEGORIES.includes(rawCat)
      ? rawCat
      : existing.category;
    const pricingMode: MenuPricingModeType = ALLOWED_PRICING_MODES.includes(
      input.pricingMode
    )
      ? input.pricingMode
      : (existing.pricingMode as MenuPricingModeType);

    const expenseAmount = Math.floor(Number(input.expenseAmount));
    const sellingPrice = Math.floor(Number(input.sellingPrice));
    const portionProduced = Math.max(
      1,
      Math.floor(Number(input.portionProduced) || 1)
    );
    const rawYieldUnit = (input.yieldUnit || existing.yieldUnit || "porsi")
      .trim()
      .toLowerCase();
    const yieldUnit = ALLOWED_YIELD_UNITS.includes(rawYieldUnit)
      ? rawYieldUnit
      : existing.yieldUnit;
    const stock =
      input.stock !== undefined &&
      input.stock !== null &&
      !isNaN(Number(input.stock))
        ? Math.min(Math.max(0, Math.floor(Number(input.stock))), 100_000)
        : existing.stock;
    const notes = sanitizePlainText(input.notes, 250) || null;
    const isClearance = Boolean(input.isClearance);
    const clearanceNote = sanitizePlainText(input.clearanceNote, 200) || null;
    const priceChangeReason =
      sanitizePlainText(input.priceChangeReason, 300) || null;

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
        message: "Pengeluaran per menu harus valid (0 - Rp 1 Miliar).",
      };
    }
    if (isNaN(sellingPrice) || sellingPrice <= 0 || sellingPrice > 100_000_000) {
      return {
        success: false,
        message: "Harga jual per menu harus lebih dari Rp 0.",
      };
    }

    const lockedNormalPrice = isClearance
      ? existing.isClearance && existing.normalPriceBeforeClearance
        ? existing.normalPriceBeforeClearance
        : existing.sellingPrice
      : null;

    if (
      isClearance &&
      lockedNormalPrice !== null &&
      sellingPrice >= lockedNormalPrice
    ) {
      return {
        success: false,
        message: `Mode Diskon Tutup mensyaratkan harga jual lebih rendah dari harga normal sebelumnya (Rp ${lockedNormalPrice.toLocaleString("id-ID")}).`,
      };
    }

    const expenseDetailsJson = sanitizeExpenseDetails(input.expenseDetails);
    const hppPerPortion =
      portionProduced > 0
        ? Math.round(expenseAmount / portionProduced)
        : expenseAmount;
    const cleanJustification =
      sanitizePlainText(input.priceJustification, 500) ||
      existing.priceJustification ||
      null;
    const incomingProofUrl =
      typeof input.priceProofUrl === "string" &&
      input.priceProofUrl.startsWith("data:image/")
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
        message:
          hppCheck.errorMessage ||
          "Wajib melampirkan bukti kuat untuk margin >25% dari HPP pokok.",
      };
    }

    const finalReviewStatus = hppCheck.triggersAdminAlert
      ? "PENDING_REVIEW"
      : "NORMAL";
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
          clearanceNote: isClearance
            ? clearanceNote || "Diskon menjelang tutup restoran"
            : null,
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
            ? clearanceNote ||
              "Aktivasi Mode Diskon Tutup Restoran (habiskan stok / tutup biaya)"
            : cleanJustification ||
              priceChangeReason ||
              "Perubahan harga jual menu restoran",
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
    return {
      success: false,
      message: "Terjadi kesalahan saat memperbarui menu.",
    };
  }
}

export async function executeDeleteRestaurantMenu(menuId: string) {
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
      return {
        success: false,
        message: "Menu tidak ditemukan atau bukan milik Anda.",
      };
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
    return {
      success: false,
      message: "Terjadi kesalahan saat menghapus menu.",
    };
  }
}
