export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getRestoranFinancialData } from "@/lib/restoran-data";
import RestoranClient from "./RestoranClient";

export default async function DashboardRestoran() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "RESTAURANT") {
    redirect("/");
  }

  // Ambil produk terverifikasi Hub dan panen langsung Petani secara paralel
  const [rawCatalog, rawFarmerProducts] = await Promise.all([
    prisma.product.findMany({
      where: {
        isVerified: true,
        stock: { gt: 0 },
        verifiedBy: { isBlocked: false },
      },
      include: {
        user: {
          select: { id: true, name: true }, // Asal Petani
        },
        verifiedBy: {
          select: {
            id: true,
            name: true, // Toko Pedagang (Hub)
            addresses: {
              select: {
                city: true,
                province: true,
                isPrimary: true,
              },
              orderBy: { isPrimary: "desc" },
              take: 1,
            },
          },
        },
        reviews: {
          select: {
            id: true,
            rating: true,
            comment: true,
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.product.findMany({
      where: {
        isVerified: false,
        stock: { gt: 0 },
        user: { isBlocked: false },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            addresses: {
              select: {
                city: true,
                province: true,
                isPrimary: true,
              },
              orderBy: { isPrimary: "desc" },
              take: 1,
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const farmerProducts = rawFarmerProducts.map((p) => {
    const farmerAddr = p.user?.addresses?.[0] ?? null;
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      stock: p.stock,
      unit: p.unit,
      priceFarmer: p.priceFarmer,
      imageUrl: p.imageUrl,
      user: {
        id: p.user.id,
        name: p.user.name,
        city: farmerAddr?.city ?? null,
        province: farmerAddr?.province ?? null,
      },
    };
  });

  const catalog = rawCatalog.map((p) => {
    const avgRating =
      p.reviews.length > 0
        ? p.reviews.reduce((sum, r) => sum + r.rating, 0) / p.reviews.length
        : null;
    const hubPrimaryAddress = p.verifiedBy?.addresses?.[0] ?? null;
    return {
      ...p,
      verifiedBy: p.verifiedBy
        ? {
            id: p.verifiedBy.id,
            name: p.verifiedBy.name,
            city: hubPrimaryAddress?.city ?? null,
            province: hubPrimaryAddress?.province ?? null,
          }
        : null,
      averageRating: avgRating,
      reviewCount: p.reviews.length,
    };
  });

  // Ambil daftar alamat milik Restoran ini, harga acuan pemerintah, dan data keuangan restoran secara paralel
  const [addresses, rawBenchmarks, financialData] = await Promise.all([
    prisma.address.findMany({
      where: { userId: session.user.id },
      orderBy: { isPrimary: "desc" },
    }),
    prisma.benchmarkPrice.findMany({
      orderBy: { commodityName: "asc" },
    }),
    getRestoranFinancialData(session.user.id),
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

  return (
    <RestoranClient
      products={catalog}
      farmerProducts={farmerProducts}
      userAddresses={addresses}
      benchmarkPrices={benchmarks}
      financialData={financialData}
    />
  );
}
