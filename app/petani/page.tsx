export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import PetaniClient from "./PetaniClient";

export default async function DashboardPetani() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "PETANI") {
    redirect("/");
  }

  // Ambil data produk petani, catatan pengeluaran, dan harga acuan pemerintah secara paralel
  const [rawProducts, rawExpenses, rawBenchmarks] = await Promise.all([
    prisma.product.findMany({
      where: {
        userId: session.user.id,
      },
      include: {
        verifiedBy: {
          select: { id: true, name: true, username: true },
        },
        expenses: {
          select: {
            id: true,
            title: true,
            amount: true,
            category: true,
            notes: true,
            date: true,
            user: { select: { id: true, name: true, username: true } },
          },
          orderBy: { date: "desc" },
        },
        orderItems: {
          include: {
            order: {
              select: {
                id: true,
                orderNumber: true,
                status: true,
                createdAt: true,
              },
            },
          },
        },
        reviews: {
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
            user: { select: { name: true } },
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    }),
    prisma.expense.findMany({
      where: {
        userId: session.user.id,
      },
      include: {
        product: { select: { id: true, name: true } },
      },
      orderBy: {
        date: "desc",
      },
    }),
    prisma.benchmarkPrice.findMany({
      orderBy: { commodityName: "asc" },
    }),
  ]);

  // 1. Kumpulkan riwayat pemasukan secara murni tanpa mutasi
  // Pemasukan petani berasal dari:
  // (a) Riwayat pembelian langsung oleh Pedagang/Toko Hub (tercatat di Expense kategori "BELI_PANEN" pada produk Hub milik petani),
  // (b) Pesanan restoran langsung pada listing petani (atau produk lama sebelum pencatatan BELI_PANEN),
  // (c) Fallback stok terverifikasi lama yang belum memiliki catatan BELI_PANEN agar data lama tetap akurat.
  const PAID_ORDER_STATUSES = new Set(["DIPROSES_HUB", "DIKIRIM", "SELESAI"]);

  const parseHubPurchaseQty = (
    title: string,
    amount: number,
    fallbackUnitPrice: number
  ): number => {
    const match = title.match(/\((\d+)\s+[^)]+\)\s*$/);
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return fallbackUnitPrice > 0 ? Math.max(1, Math.round(amount / fallbackUnitPrice)) : 0;
  };

  const extractPaymentLabel = (notes: string | null): string | null => {
    if (!notes) return null;
    const match = notes.match(/Metode:\s*([^·\n]+)/i);
    return match ? match[1].trim() : null;
  };

  const incomeEvents = rawProducts.flatMap((p) => {
    const unitSellPrice = p.originPriceFarmer ?? p.priceFarmer;
    const unitCost = p.costFarmer || 0;
    const paidOrderItems = p.orderItems.filter(
      (item) => item.order && PAID_ORDER_STATUSES.has(item.order.status)
    );
    const orderedSoldQty = paidOrderItems.reduce((sum, item) => sum + item.quantity, 0);
    const hubPurchaseExpenses = p.expenses.filter((e) => e.category === "BELI_PANEN");

    if (hubPurchaseExpenses.length > 0) {
      let recordedQty = 0;
      const events = hubPurchaseExpenses.map((exp) => {
        const qty = parseHubPurchaseQty(exp.title, exp.amount, unitSellPrice);
        recordedQty += qty;
        const effectiveUnitPrice = qty > 0 ? Math.round(exp.amount / qty) : unitSellPrice;
        const itemCost = qty * unitCost;
        const buyerName = exp.user?.name || p.verifiedBy?.name || "Toko Hub";
        const paymentLabel = extractPaymentLabel(exp.notes);

        return {
          id: `hub-exp-${exp.id}`,
          orderNumber: paymentLabel
            ? `Pembelian ${buyerName} · ${paymentLabel}`
            : `Pembelian ${buyerName}`,
          productName: p.name,
          quantity: qty,
          unit: p.unit,
          pricePerUnit: effectiveUnitPrice,
          costPerUnit: unitCost,
          revenue: exp.amount,
          costAuto: itemCost,
          net: exp.amount - itemCost,
          date: exp.date,
        };
      });

      // Jika ada sisa kuantitas lama (sebelum fitur pencatatan BELI_PANEN), tambahkan tanpa double-counting
      const legacyTrackedQty =
        orderedSoldQty + (p.isVerified && p.verifiedById && p.stock > 0 ? p.stock : 0);
      const legacyRemainderQty = Math.max(0, legacyTrackedQty - recordedQty);
      if (legacyRemainderQty > 0) {
        const legacyRevenue = legacyRemainderQty * unitSellPrice;
        const legacyCost = legacyRemainderQty * unitCost;
        events.push({
          id: `hub-legacy-${p.id}`,
          orderNumber: `Pembelian ${p.verifiedBy?.name || "Toko Hub"}`,
          productName: p.name,
          quantity: legacyRemainderQty,
          unit: p.unit,
          pricePerUnit: unitSellPrice,
          costPerUnit: unitCost,
          revenue: legacyRevenue,
          costAuto: legacyCost,
          net: legacyRevenue - legacyCost,
          date: p.createdAt,
        });
      }

      return events;
    }

    const orderIncomes = paidOrderItems.map((item) => {
      const itemRevenue = item.quantity * unitSellPrice;
      const itemCost = item.quantity * unitCost;
      return {
        id: item.id,
        orderNumber: item.order.orderNumber,
        productName: p.name,
        quantity: item.quantity,
        unit: p.unit,
        pricePerUnit: unitSellPrice,
        costPerUnit: unitCost,
        revenue: itemRevenue,
        costAuto: itemCost,
        net: itemRevenue - itemCost,
        date: item.order.createdAt,
      };
    });

    if (p.isVerified && p.verifiedById && p.stock > 0) {
      const hubBoughtRevenue = p.stock * unitSellPrice;
      const hubBoughtCost = p.stock * unitCost;
      orderIncomes.push({
        id: `hub-buy-${p.id}`,
        orderNumber: `Pembelian ${p.verifiedBy?.name || "Toko Hub"}`,
        productName: p.name,
        quantity: p.stock,
        unit: p.unit,
        pricePerUnit: unitSellPrice,
        costPerUnit: unitCost,
        revenue: hubBoughtRevenue,
        costAuto: hubBoughtCost,
        net: hubBoughtRevenue - hubBoughtCost,
        date: p.updatedAt || p.createdAt,
      });
    }

    return orderIncomes;
  });

  // Urutkan riwayat pemasukan dari yang paling baru (ES2023 non-mutating toSorted)
  const sortedIncomeEvents = incomeEvents.toSorted((a, b) => b.date.getTime() - a.date.getTime());

  // 2. Olah daftar produk secara murni
  const products = rawProducts.map((p) => {
    const unitSellPrice = p.originPriceFarmer ?? p.priceFarmer;
    const unitCost = p.costFarmer || 0;
    const validItems = p.orderItems.filter(
      (item) => item.order && PAID_ORDER_STATUSES.has(item.order.status)
    );
    const orderedSoldQty = validItems.reduce((sum, item) => sum + item.quantity, 0);
    const hubPurchaseExpenses = p.expenses.filter((e) => e.category === "BELI_PANEN");

    let productSoldQty = 0;
    let productEarned = 0;

    if (hubPurchaseExpenses.length > 0) {
      const recordedQty = hubPurchaseExpenses.reduce(
        (sum, exp) => sum + parseHubPurchaseQty(exp.title, exp.amount, unitSellPrice),
        0
      );
      const recordedRevenue = hubPurchaseExpenses.reduce((sum, exp) => sum + exp.amount, 0);
      const legacyTrackedQty =
        orderedSoldQty + (p.isVerified && p.verifiedById && p.stock > 0 ? p.stock : 0);
      const legacyRemainderQty = Math.max(0, legacyTrackedQty - recordedQty);

      productSoldQty = recordedQty + legacyRemainderQty;
      productEarned = recordedRevenue + legacyRemainderQty * unitSellPrice;
    } else {
      const hubBoughtQty = p.isVerified && p.verifiedById && p.stock > 0 ? p.stock : 0;
      productSoldQty = orderedSoldQty + hubBoughtQty;
      productEarned = productSoldQty * unitSellPrice;
    }

    const productAutoCost = productSoldQty * unitCost;

    const avgRating =
      p.reviews.length > 0
        ? p.reviews.reduce((acc, r) => acc + r.rating, 0) / p.reviews.length
        : null;

    return {
      ...p,
      costFarmer: p.costFarmer || 0,
      soldQuantity: productSoldQty,
      totalEarned: productEarned,
      totalCost: productAutoCost,
      averageRating: avgRating,
    };
  });

  // 3. Hitung ringkasan finansial dan penjualan dengan agregasi murni
  const verifiedCount = products.filter((p) => p.isVerified).length;
  const totalSoldUnits = products.reduce((sum, p) => sum + p.soldQuantity, 0);
  const totalRevenue = products.reduce((sum, p) => sum + p.totalEarned, 0);
  const totalAutoCost = products.reduce((sum, p) => sum + p.totalCost, 0);

  // Hitung total pengeluaran manual (anti double-counting: abaikan expense yg sudah tercakup di costFarmer HPP produk)
  const productIdsWithHpp = new Set(
    products.filter((p) => (p.costFarmer || 0) > 0).map((p) => p.id)
  );
  const totalManualExpense = rawExpenses.reduce(
    (sum, e) => (e.productId && productIdsWithHpp.has(e.productId) ? sum : sum + e.amount),
    0
  );
  const totalExpense = totalAutoCost + totalManualExpense;
  const netProfit = totalRevenue - totalExpense;
  const profitMarginPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  const stats = {
    totalProducts: products.length,
    verifiedCount,
    totalSoldUnits,
    totalRevenue,
    totalAutoCost,
    totalManualExpense,
    totalExpense,
    netProfit,
    profitMarginPercent: Math.round(profitMarginPercent * 10) / 10,
  };

  const expenses = rawExpenses.map((e) => ({
    id: e.id,
    title: e.title,
    category: e.category,
    amount: e.amount,
    notes: e.notes,
    date: e.date.toISOString(),
    productId: e.productId,
    productName: e.product?.name || null,
  }));

  const serializedIncomeEvents = sortedIncomeEvents.map((it) => ({
    ...it,
    date: it.date.toISOString(),
  }));

  const benchmarks = rawBenchmarks.map((b) => ({
    id: b.id,
    commodityName: b.commodityName,
    category: b.category,
    unit: b.unit,
    priceFarmer: b.priceFarmer,
    priceConsumer: b.priceConsumer,
    source: b.source,
    region: b.region,
    notes: b.notes,
  }));

  return (
    <PetaniClient
      products={products}
      stats={stats}
      expenses={expenses}
      incomeEvents={serializedIncomeEvents}
      benchmarkPrices={benchmarks}
    />
  );
}
