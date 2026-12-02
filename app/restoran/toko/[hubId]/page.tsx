export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { cleanupExpiredImages } from "@/lib/cleanup";
import { isValidEntityId } from "@/lib/security-validators";
import TokoClient from "./TokoClient";

interface PageProps {
  params: Promise<{ hubId: string }>;
}

export default async function HalamanTokoHub({ params }: PageProps) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "RESTAURANT") {
    redirect("/");
  }

  const { hubId } = await params;

  if (!isValidEntityId(hubId)) {
    notFound();
  }

  // Bersihkan foto expired 24 jam
  await cleanupExpiredImages();

  // Cari data toko pedagang (Hub)
  const hubUser = await prisma.user.findUnique({
    where: { id: hubId, role: "HUB" },
    select: { id: true, name: true, username: true },
  });

  if (!hubUser) {
    notFound();
  }

  // Ambil semua produk yang diverifikasi dan dijual oleh toko Hub ini serta data harga acuan
  const [products, rawBenchmarks] = await Promise.all([
    prisma.product.findMany({
      where: {
        verifiedById: hubId,
        isVerified: true,
        stock: { gt: 0 },
      },
      include: {
        user: {
          select: { id: true, name: true },
        },
        verifiedBy: {
          select: { id: true, name: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.benchmarkPrice.findMany({
      orderBy: { commodityName: "asc" },
    }),
  ]);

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

  return <TokoClient hubUser={hubUser} products={products} benchmarkPrices={benchmarks} />;
}
