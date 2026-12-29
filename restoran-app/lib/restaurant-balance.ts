import type { Prisma, PrismaClient } from "@prisma/client";
import type { RestaurantBalanceSummary } from "./restaurant-finance";

type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Menghitung ringkasan Saldo Pendapatan Penjualan Menu restoran secara konsisten.
 */
export async function getRestaurantBalanceSummary(
  db: DbClient,
  userId: string
): Promise<RestaurantBalanceSummary> {
  const [salesAgg, consumptionAgg, hubOrderAgg, externalMenuOrderAgg, refundedOrderAgg] =
    await Promise.all([
      db.restaurantMenuSale.aggregate({
        where: { userId },
        _sum: { totalRevenue: true },
      }),
      db.restaurantSelfConsumption.aggregate({
        where: { userId },
        _sum: { totalAmount: true },
      }),
      db.order.aggregate({
        where: {
          buyerId: userId,
          status: { not: "DIBATALKAN" },
          payment: {
            method: "SALDO_PENDAPATAN",
            status: "LUNAS",
          },
        },
        _sum: { finalAmount: true },
      }),
      db.menuOrder.aggregate({
        where: {
          buyerId: userId,
          restaurantId: { not: userId },
          paymentMethod: "SALDO_PENDAPATAN",
          paymentStatus: "LUNAS",
          status: { not: "DIBATALKAN" },
        },
        _sum: { totalAmount: true },
      }),
      db.order.aggregate({
        where: {
          buyerId: userId,
          status: "DIBATALKAN",
          payment: {
            status: "REFUND",
            method: { not: "SALDO_PENDAPATAN" },
          },
        },
        _sum: { finalAmount: true },
      }),
    ]);

  const totalMenuSalesRevenue = salesAgg._sum.totalRevenue ?? 0;
  const totalOrderRefunds = refundedOrderAgg._sum.finalAmount ?? 0;
  const totalSelfConsumption = consumptionAgg._sum.totalAmount ?? 0;
  const totalHubOrderPaidByBalance = hubOrderAgg._sum.finalAmount ?? 0;
  const totalExternalMenuOrderPaidByBalance = externalMenuOrderAgg._sum.totalAmount ?? 0;
  const totalBalanceUsed =
    totalSelfConsumption + totalHubOrderPaidByBalance + totalExternalMenuOrderPaidByBalance;
  const availableBalance = Math.max(
    0,
    totalMenuSalesRevenue + totalOrderRefunds - totalBalanceUsed
  );

  return {
    totalMenuSalesRevenue,
    totalSelfConsumption,
    totalHubOrderPaidByBalance,
    totalExternalMenuOrderPaidByBalance,
    totalBalanceUsed,
    availableBalance,
  };
}

export async function lockAndGetRestaurantBalance(
  tx: Prisma.TransactionClient,
  userId: string
): Promise<RestaurantBalanceSummary> {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
  return getRestaurantBalanceSummary(tx, userId);
}
