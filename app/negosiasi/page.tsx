export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import type { Role } from "@prisma/client";
import { getCommodityMarketSignal } from "@/lib/supply-demand-pricing";
import { findServerBenchmarkForProduct } from "@/lib/price-mitigation";
import NegosiasiClient from "./NegosiasiClient";

export default async function NegosiasiPage({
  searchParams,
}: {
  searchParams?: Promise<{ productId?: string }>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const initialProductId = resolvedSearchParams?.productId || null;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/negosiasi");
  }

  // Batasan tegas role Admin: dilarang masuk ke ruang negosiasi penjual & pembeli
  if (session.user.role === "ADMIN") {
    redirect("/admin");
  }

  const userId = session.user.id;
  const userRole = session.user.role as Role;

  // Ambil ruang negosiasi privat di mana user ini adalah penjual atau pembeli
  const negotiations = await prisma.negotiation.findMany({
    where: {
      OR: [{ sellerId: userId }, { buyerId: userId }],
    },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          unit: true,
          stock: true,
          priceFarmer: true,
          priceHub: true,
          isVerified: true,
          minNegotiationQty: true,
        },
      },
      seller: { select: { id: true, name: true, username: true, role: true } },
      buyer: { select: { id: true, name: true, username: true, role: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          sender: { select: { id: true, name: true, username: true, role: true } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  // Ambil daftar komoditas yang dapat ditawar langsung oleh pembeli (Anti-Tengkulak:
  // menampilkan hasil panen langsung dari Petani yang dibuka untuk nego, serta etalase Hub, kecuali milik sendiri)
  const [openProducts, farmerProducts] = await Promise.all([
    prisma.product.findMany({
      where: {
        stock: { gt: 0 },
        NOT: {
          OR: [{ userId }, { verifiedById: userId }],
        },
        OR: [
          { isVerified: true, verifiedById: { not: null } },
          { isVerified: false, isNegotiable: true },
        ],
      },
      include: {
        user: { select: { id: true, name: true, username: true, role: true } },
        verifiedBy: { select: { id: true, name: true, username: true, role: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 36,
    }),
    userRole === "PETANI"
      ? prisma.product.findMany({
          where: {
            userId,
            isVerified: false,
            stock: { gt: 0 },
          },
          select: {
            id: true,
            name: true,
            unit: true,
            stock: true,
            priceFarmer: true,
            isNegotiable: true,
            minNegotiationQty: true,
          },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  // Hitung sinyal pasar Supply & Demand per nama komoditas unik (cache lokal per request)
  const uniqueNames = Array.from(new Set(openProducts.map((p) => p.name.trim())));
  const signalMap = new Map<
    string,
    Awaited<ReturnType<typeof getCommodityMarketSignal>>
  >();

  await Promise.all(
    uniqueNames.map(async (commodityName) => {
      const bench = await findServerBenchmarkForProduct(prisma, commodityName);
      const sampleProduct = openProducts.find((p) => p.name.trim() === commodityName);
      const fallbackPrice = sampleProduct
        ? (sampleProduct.isVerified
            ? sampleProduct.priceHub ?? sampleProduct.priceFarmer
            : sampleProduct.priceFarmer)
        : null;
      const signal = await getCommodityMarketSignal(
        prisma,
        commodityName,
        bench?.priceFarmer ?? fallbackPrice,
        bench?.category ?? null
      );
      signalMap.set(commodityName, signal);
    })
  );

  const serializedNegotiations = negotiations.map((neg) => ({
    ...neg,
    createdAt: neg.createdAt.toISOString(),
    updatedAt: neg.updatedAt.toISOString(),
    messages: neg.messages.map((m) => ({
      ...m,
      createdAt: m.createdAt.toISOString(),
    })),
  }));

  const serializedProducts = openProducts.map((p) => {
    const isHubListing = Boolean(p.isVerified && p.verifiedById);
    const signal = signalMap.get(p.name.trim());
    return {
      id: p.id,
      name: p.name,
      unit: p.unit,
      stock: p.stock,
      priceFarmer: p.priceFarmer,
      priceHub: p.priceHub,
      displayPrice: isHubListing ? (p.priceHub ?? p.priceFarmer) : p.priceFarmer,
      isDirectFarmer: !isHubListing,
      sellerName: isHubListing ? (p.verifiedBy?.name || "Toko Hub") : p.user.name,
      sellerUsername: isHubListing
        ? (p.verifiedBy?.username || "hub")
        : p.user.username,
      sellerRole: isHubListing ? "HUB" : "PETANI",
      minNegotiationQty: p.minNegotiationQty,
      marketSignal: signal ?? null,
    };
  });

  return (
    <NegosiasiClient
      currentUserId={userId}
      currentUserRole={userRole}
      negotiations={serializedNegotiations}
      openProducts={serializedProducts}
      farmerProducts={farmerProducts}
      initialProductId={initialProductId}
    />
  );
}
