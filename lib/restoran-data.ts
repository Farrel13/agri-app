import { prisma } from "@/lib/prisma";
import type {
  MenuExpenseDetails,
  MenuPricingModeType,
  RestaurantExpenseItem,
  RestaurantHubOrderItem,
  RestaurantMenuItem,
  RestaurantMenuSaleItem,
} from "./restaurant-finance";

export interface RestoranFinancialPayload {
  menus: RestaurantMenuItem[];
  menuSales: RestaurantMenuSaleItem[];
  hubOrders: RestaurantHubOrderItem[];
  expenses: RestaurantExpenseItem[];
}

export async function getRestoranFinancialData(
  userId: string
): Promise<RestoranFinancialPayload> {
  const [rawMenus, rawMenuSales, rawOrders, rawExpenses] = await Promise.all([
    prisma.restaurantMenu.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.restaurantMenuSale.findMany({
      where: { userId },
      include: {
        menu: {
          select: {
            id: true,
            name: true,
            category: true,
            pricingMode: true,
          },
        },
      },
      orderBy: { soldAt: "desc" },
    }),
    prisma.order.findMany({
      where: {
        buyerId: userId,
        status: { not: "DIBATALKAN" },
      },
      include: {
        hub: { select: { name: true } },
        payment: { select: { status: true } },
        items: {
          include: {
            product: { select: { name: true, unit: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.expense.findMany({
      where: { userId },
      orderBy: { date: "desc" },
    }),
  ]);

  const menus: RestaurantMenuItem[] = rawMenus.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    pricingMode: m.pricingMode as MenuPricingModeType,
    expenseAmount: m.expenseAmount,
    expenseDetails: (m.expenseDetails as MenuExpenseDetails | null) ?? null,
    portionProduced: m.portionProduced,
    sellingPrice: m.sellingPrice,
    soldCount: m.soldCount,
    notes: m.notes,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  }));

  const menuSales: RestaurantMenuSaleItem[] = rawMenuSales.map((s) => ({
    id: s.id,
    menuId: s.menuId,
    menuName: s.menu?.name || "Menu",
    menuCategory: s.menu?.category || "MAKANAN",
    pricingMode: (s.menu?.pricingMode as MenuPricingModeType) || "BELUM_BIASA",
    portionsSold: s.portionsSold,
    sellingPrice: s.sellingPrice,
    totalRevenue: s.totalRevenue,
    notes: s.notes,
    soldAt: s.soldAt.toISOString(),
  }));

  const hubOrders: RestaurantHubOrderItem[] = rawOrders
    .filter(
      (o) =>
        o.payment?.status === "LUNAS" ||
        ["DIPROSES_HUB", "DIKIRIM", "SELESAI"].includes(o.status)
    )
    .map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      hubName: o.hub?.name || "Toko Hub",
      finalAmount: o.finalAmount,
      totalAmount: o.totalAmount,
      deliveryFee: o.deliveryFee,
      status: o.status,
      paymentStatus: o.payment?.status || "PENDING",
      itemsSummary: o.items
        .map((it) => `${it.product?.name || "Bahan"} (${it.quantity} ${it.product?.unit || ""})`)
        .join(", "),
      createdAt: o.createdAt.toISOString(),
    }));

  const expenses: RestaurantExpenseItem[] = rawExpenses.map((e) => ({
    id: e.id,
    title: e.title,
    category: e.category,
    amount: e.amount,
    notes: e.notes,
    date: e.date.toISOString(),
  }));

  return {
    menus,
    menuSales,
    hubOrders,
    expenses,
  };
}
