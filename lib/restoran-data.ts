import { prisma } from "@/lib/prisma";
import { getRestaurantBalanceSummary } from "@/lib/restaurant-balance";
import type {
  BuyerMenuOrderView,
  MenuExpenseDetails,
  MenuPricingModeType,
  PublicRestaurantMenuItem,
  PublicRestaurantProfile,
  RestaurantBalanceSummary,
  RestaurantExpenseItem,
  RestaurantHubOrderItem,
  RestaurantMenuItem,
  RestaurantMenuSaleItem,
  RestaurantSelfConsumptionItem,
} from "./restaurant-finance";

export interface RestoranFinancialPayload {
  menus: RestaurantMenuItem[];
  menuSales: RestaurantMenuSaleItem[];
  selfConsumptions: RestaurantSelfConsumptionItem[];
  balanceMenuOrders: BuyerMenuOrderView[];
  balanceSummary: RestaurantBalanceSummary;
  hubOrders: RestaurantHubOrderItem[];
  expenses: RestaurantExpenseItem[];
}

export async function getRestoranFinancialData(
  userId: string
): Promise<RestoranFinancialPayload> {
  const [
    rawMenus,
    rawMenuSales,
    rawSelfConsumptions,
    rawBalanceMenuOrders,
    balanceSummary,
    rawOrders,
    rawExpenses,
  ] = await Promise.all([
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
      prisma.restaurantSelfConsumption.findMany({
        where: { userId },
        include: {
          menu: {
            select: {
              id: true,
              name: true,
              category: true,
            },
          },
        },
        orderBy: { consumedAt: "desc" },
      }),
      prisma.menuOrder.findMany({
        where: {
          buyerId: userId,
          restaurantId: { not: userId },
          paymentMethod: "SALDO_PENDAPATAN",
          paymentStatus: "LUNAS",
          status: { not: "DIBATALKAN" },
        },
        include: {
          restaurant: {
            select: { id: true, name: true, username: true },
          },
          items: {
            include: {
              menu: { select: { id: true, name: true, category: true } },
            },
          },
        },
        orderBy: { paidAt: "desc" },
      }),
      getRestaurantBalanceSummary(prisma, userId),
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
    stock: m.stock,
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

  const selfConsumptions: RestaurantSelfConsumptionItem[] = rawSelfConsumptions.map((c) => ({
    id: c.id,
    menuId: c.menuId,
    menuName: c.menu?.name || "Menu",
    menuCategory: c.menu?.category || "MAKANAN",
    portions: c.portions,
    unitPrice: c.unitPrice,
    totalAmount: c.totalAmount,
    notes: c.notes,
    consumedAt: c.consumedAt.toISOString(),
  }));

  const balanceMenuOrders: BuyerMenuOrderView[] = rawBalanceMenuOrders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    totalAmount: order.totalAmount,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    sandboxRef: order.sandboxRef,
    customerName: order.customerName,
    tableOrNote: order.tableOrNote,
    createdAt: order.createdAt.toISOString(),
    restaurant: {
      id: order.restaurant.id,
      name: order.restaurant.name,
      username: order.restaurant.username,
    },
    items: order.items.map((item) => ({
      id: item.id,
      menuId: item.menuId,
      menuName: item.menu.name,
      category: item.menu.category,
      quantity: item.quantity,
      pricePerUnit: item.pricePerUnit,
      subtotal: item.subtotal,
    })),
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
    selfConsumptions,
    balanceMenuOrders,
    balanceSummary,
    hubOrders,
    expenses,
  };
}

/**
 * Daftar restoran yang tersedia untuk direktori / etalase publik.
 * Hanya mengambil field publik yang aman (tanpa email/password/data finansial).
 */
export async function getPublicRestaurants(): Promise<PublicRestaurantProfile[]> {
  const users = await prisma.user.findMany({
    where: { role: "RESTAURANT" },
    select: {
      id: true,
      name: true,
      username: true,
      _count: {
        select: { restaurantMenus: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return users.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    menuCount: u._count.restaurantMenus,
  }));
}

/**
 * Mengambil etalase menu publik untuk SATU restoran spesifik berdasarkan username.
 * Hanya menampilkan field publik menu (tanpa biaya modal/pengeluaran/profit).
 */
export async function getPublicRestaurantMenuByUsername(username: string): Promise<{
  restaurant: PublicRestaurantProfile | null;
  menus: PublicRestaurantMenuItem[];
}> {
  const cleanUsername = username.trim();
  if (!cleanUsername) {
    return { restaurant: null, menus: [] };
  }

  const user = await prisma.user.findFirst({
    where: {
      username: cleanUsername,
      role: "RESTAURANT",
    },
    select: {
      id: true,
      name: true,
      username: true,
      restaurantMenus: {
        select: {
          id: true,
          name: true,
          category: true,
          sellingPrice: true,
          stock: true,
          soldCount: true,
          notes: true,
          createdAt: true,
        },
        orderBy: [{ soldCount: "desc" }, { createdAt: "desc" }],
      },
    },
  });

  if (!user) {
    return { restaurant: null, menus: [] };
  }

  return {
    restaurant: {
      id: user.id,
      name: user.name,
      username: user.username,
      menuCount: user.restaurantMenus.length,
    },
    menus: user.restaurantMenus.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      sellingPrice: m.sellingPrice,
      stock: m.stock,
      soldCount: m.soldCount,
      notes: m.notes,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export async function getBuyerMenuOrders(buyerId: string) {
  const orders = await prisma.menuOrder.findMany({
    where: { buyerId },
    include: {
      restaurant: {
        select: { id: true, name: true, username: true },
      },
      items: {
        include: {
          menu: {
            select: { id: true, name: true, category: true },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    totalAmount: order.totalAmount,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    paidAt: order.paidAt ? order.paidAt.toISOString() : null,
    sandboxRef: order.sandboxRef,
    customerName: order.customerName,
    tableOrNote: order.tableOrNote,
    createdAt: order.createdAt.toISOString(),
    restaurant: {
      id: order.restaurant.id,
      name: order.restaurant.name,
      username: order.restaurant.username,
    },
    items: order.items.map((item) => ({
      id: item.id,
      menuId: item.menuId,
      menuName: item.menu.name,
      category: item.menu.category,
      quantity: item.quantity,
      pricePerUnit: item.pricePerUnit,
      subtotal: item.subtotal,
    })),
  }));
}
