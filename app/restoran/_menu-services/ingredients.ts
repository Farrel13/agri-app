import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import { sanitizePlainText } from "@/lib/security-validators";
import { checkUserBlockedStatus } from "@/lib/price-mitigation";
import { revalidateRestaurantPaths } from "./helpers";

export async function executeAddIngredientUsageToMenu(input: {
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
      return {
        success: false,
        message: blockCheck.message || "Akun Anda diblokir oleh Admin.",
      };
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

    const quantityUsed =
      Math.round((Number(input.quantityUsed) || 0) * 1000) / 1000;
    if (
      !Number.isFinite(quantityUsed) ||
      quantityUsed <= 0 ||
      quantityUsed > 100_000
    ) {
      return {
        success: false,
        message: "Jumlah pemakaian bahan pokok harus lebih dari 0.",
      };
    }

    const addedStock = Math.max(
      0,
      Math.min(100_000, Math.floor(Number(input.addedStock) || 0))
    );
    const notes = sanitizePlainText(input.notes, 200) || null;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${session.user.id} FOR UPDATE`;

      const [menu, ing] = await Promise.all([
        tx.restaurantMenu.findUnique({ where: { id: input.menuId } }),
        tx.restaurantIngredient.findUnique({
          where: { id: input.ingredientId },
        }),
      ]);

      if (!menu || menu.userId !== session.user.id) {
        throw new Error("MENU_NOT_FOUND");
      }
      if (!ing || ing.userId !== session.user.id) {
        throw new Error("INGREDIENT_NOT_FOUND");
      }
      if (ing.remainingQty + 1e-6 < quantityUsed) {
        throw new Error(
          `BAHAN_TIDAK_CUKUP:${ing.name}:${ing.remainingQty}:${ing.unit}`
        );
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
    return {
      success: false,
      message: "Terjadi kesalahan saat mencatat pemakaian bahan.",
    };
  }
}

export async function executeDeleteMenuIngredientUsage(usageId: string) {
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
      return {
        success: false,
        message: "Catatan pemakaian bahan tidak ditemukan.",
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${session.user.id} FOR UPDATE`;

      await tx.restaurantMenuIngredient.delete({ where: { id: usageId } });

      if (usage.ingredient) {
        const restored =
          Math.round((usage.ingredient.remainingQty + usage.quantityUsed) * 1000) /
          1000;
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
    return {
      success: false,
      message: "Terjadi kesalahan saat menghapus catatan pemakaian bahan.",
    };
  }
}

export async function executeAddManualIngredient(input: {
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
      return {
        success: false,
        message: blockCheck.message || "Akun Anda diblokir oleh Admin.",
      };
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
    const purchasedQty =
      Math.round((Number(input.purchasedQty) || 0) * 1000) / 1000;
    const costPerUnit = Math.floor(Number(input.costPerUnit));

    if (
      !name ||
      !Number.isFinite(purchasedQty) ||
      purchasedQty <= 0 ||
      purchasedQty > 100_000
    ) {
      return {
        success: false,
        message: "Nama bahan dan jumlah stok (> 0) wajib diisi.",
      };
    }
    if (isNaN(costPerUnit) || costPerUnit < 0 || costPerUnit > 100_000_000) {
      return {
        success: false,
        message: "Harga beli per satuan tidak valid.",
      };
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
    return {
      success: false,
      message: "Terjadi kesalahan saat menyimpan bahan pokok.",
    };
  }
}
