export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import AdminClient from "./AdminClient";
import { getServerSystemMetrics } from "@/lib/system-logger";

export default async function AdminDashboardPage() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  // Hanya perbolehkan pengguna dengan role ADMIN
  if (session.user.role !== "ADMIN") {
    redirect("/");
  }

  // Ambil semua pengguna platform
  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      role: true,
      createdAt: true,
      _count: {
        select: {
          products: true,
          ordersAsBuyer: true,
          ordersAsHub: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // Ambil semua transaksi platform
  const orders = await prisma.order.findMany({
    include: {
      buyer: { select: { id: true, name: true } },
      hub: { select: { id: true, name: true } },
      payment: true,
      items: {
        include: {
          product: { select: { name: true, unit: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  // Ambil log WAF, log Server awal, metrik, data harga acuan pemerintah, daftar hitam IP WAF, dan audit harga
  const now = new Date();
  const [wafLogs, serverLogs, metrics, benchmarkPrices, blockedIps, priceAuditLogs, flaggedProducts] = await Promise.all([
    prisma.systemLog.findMany({
      where: { type: "WAF" },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.systemLog.findMany({
      where: { type: { in: ["SERVER", "SECURITY", "AUTH"] } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    getServerSystemMetrics(),
    prisma.benchmarkPrice.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        createdBy: { select: { name: true, username: true } },
      },
    }),
    prisma.blockedIp.findMany({
      where: {
        isActive: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: { updatedAt: "desc" },
      include: {
        blockedBy: { select: { name: true, username: true } },
      },
    }),
    prisma.priceAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
      include: {
        actor: { select: { id: true, name: true, username: true, role: true } },
      },
    }),
    prisma.product.findMany({
      where: { priceReviewStatus: "PENDING_REVIEW" },
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: {
        user: { select: { name: true } },
        verifiedBy: { select: { name: true } },
      },
    }),
  ]);

  // Hitung metrik platform
  const totalUsers = users.length;
  const petaniCount = users.filter((u) => u.role === "PETANI").length;
  const hubCount = users.filter((u) => u.role === "HUB").length;
  const restaurantCount = users.filter((u) => u.role === "RESTAURANT").length;

  const totalGMV = orders.reduce((sum, ord) => sum + ord.finalAmount, 0);

  const stats = {
    totalUsers,
    petaniCount,
    hubCount,
    restaurantCount,
    totalOrders: orders.length,
    totalGMV,
  };

  const serializedWafLogs = wafLogs.map((l) => ({
    ...l,
    createdAt: l.createdAt.toISOString(),
  }));

  const serializedServerLogs = serverLogs.map((l) => ({
    ...l,
    createdAt: l.createdAt.toISOString(),
  }));

  const serializedBenchmarkPrices = benchmarkPrices.map((b) => ({
    ...b,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }));

  const serializedBlockedIps = blockedIps.map((b) => ({
    ...b,
    expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  }));

  const serializedPriceAuditLogs = priceAuditLogs.map((l) => ({
    ...l,
    createdAt: l.createdAt.toISOString(),
  }));

  const serializedFlaggedProducts = flaggedProducts.map((p) => ({
    id: p.id,
    name: p.name,
    unit: p.unit,
    stock: p.stock,
    isVerified: p.isVerified,
    priceFarmer: p.priceFarmer,
    originPriceFarmer: p.originPriceFarmer,
    priceHub: p.priceHub,
    priceReviewStatus: p.priceReviewStatus,
    priceDeviationPercent: p.priceDeviationPercent,
    priceJustification: p.priceJustification,
    priceProofUrl: p.priceProofUrl,
    isClearance: p.isClearance,
    sellerName: p.isVerified ? (p.verifiedBy?.name || "Toko Hub") : (p.user?.name || "Petani"),
    sellerRole: (p.isVerified ? "HUB" : "PETANI") as "PETANI" | "HUB",
    updatedAt: p.updatedAt.toISOString(),
  }));

  return (
    <AdminClient
      users={users}
      orders={orders}
      stats={stats}
      initialWafLogs={serializedWafLogs}
      initialServerLogs={serializedServerLogs}
      initialMetrics={metrics}
      initialBenchmarkPrices={serializedBenchmarkPrices}
      initialBlockedIps={serializedBlockedIps}
      initialPriceAuditLogs={serializedPriceAuditLogs}
      initialFlaggedProducts={serializedFlaggedProducts}
    />
  );
}
