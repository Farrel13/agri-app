export const dynamic = "force-dynamic";

import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import TambahPanenClient from "./TambahPanenClient";

export default async function HalamanTambahPanen() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "PETANI") {
    redirect("/");
  }

  const rawBenchmarks = await prisma.benchmarkPrice.findMany({
    orderBy: { commodityName: "asc" },
  });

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

  return <TambahPanenClient benchmarkPrices={benchmarks} />;
}
