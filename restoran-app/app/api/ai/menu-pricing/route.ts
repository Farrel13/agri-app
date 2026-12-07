import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { checkServerActionRateLimit } from "@/lib/rate-limit";
import {
  buildFallbackPricingOptions,
  buildMenuPricingPrompt,
  normalizeAiPricingJson,
  type MenuPricingAiRequest,
} from "@/lib/menu-pricing-ai";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== "RESTAURANT") {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus akun Restoran." },
        { status: 403 }
      );
    }

    const rate = await checkServerActionRateLimit(
      "ai_menu_pricing",
      session.user.id,
      20,
      60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json({ error: rate.message }, { status: 429 });
    }

    const body = (await req.json().catch(() => null)) as Partial<MenuPricingAiRequest> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
    }

    const rawUnit = String(body.yieldUnit || "porsi").toLowerCase().trim();
    const yieldUnit: "porsi" | "pcs" | "potong" =
      rawUnit === "pcs" ? "pcs" : rawUnit === "potong" ? "potong" : "porsi";

    const portionProduced = Math.max(
      1,
      Math.min(100_000, Math.floor(Number(body.portionProduced) || 1))
    );
    const extraCost = Math.max(
      0,
      Math.min(1_000_000_000, Math.floor(Number(body.extraCost) || 0))
    );

    const ingredients = Array.isArray(body.ingredients)
      ? body.ingredients.slice(0, 30).map((i) => ({
          name: String(i?.name || "Bahan").trim().slice(0, 80),
          quantityUsed: Math.max(0, Math.round((Number(i?.quantityUsed) || 0) * 1000) / 1000),
          unit: String(i?.unit || "kg").trim().slice(0, 20),
          unitCost: Math.max(0, Math.floor(Number(i?.unitCost) || 0)),
          totalCost: Math.max(0, Math.floor(Number(i?.totalCost) || 0)),
        }))
      : [];

    const ingredientsCostSum = ingredients.reduce((s, i) => s + i.totalCost, 0);
    const rawTotalBatch = Math.floor(Number(body.totalBatchHpp) || 0);
    const totalBatchHpp = Math.max(
      0,
      rawTotalBatch > 0 ? rawTotalBatch : ingredientsCostSum + extraCost
    );
    const hppPerUnit =
      Math.floor(Number(body.hppPerUnit) || 0) || Math.round(totalBatchHpp / portionProduced);

    const normalizedReq: MenuPricingAiRequest = {
      menuName: String(body.menuName || "Menu Restoran").trim().slice(0, 100) || "Menu Restoran",
      category: String(body.category || "MAKANAN").trim().slice(0, 30) || "MAKANAN",
      yieldUnit,
      portionProduced,
      ingredients,
      extraCost,
      totalBatchHpp,
      hppPerUnit,
    };

    const apiKey = process.env.GOOGLE_AI_API_KEY?.trim();
    if (!apiKey || apiKey.length < 10) {
      return NextResponse.json(buildFallbackPricingOptions(normalizedReq));
    }

    const modelCandidates = Array.from(
      new Set(
        [
          process.env.GEMINI_MODEL?.trim(),
          "gemini-2.5-flash",
          "gemini-1.5-flash",
        ].filter(Boolean) as string[]
      )
    );

    const prompt = buildMenuPricingPrompt(normalizedReq);

    for (const modelName of modelCandidates) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            modelName
          )}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.25,
                maxOutputTokens: 700,
              },
            }),
          }
        );

        if (!res.ok) continue;
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = normalizeAiPricingJson(text, normalizedReq, modelName);
        if (parsed) {
          return NextResponse.json(parsed);
        }
      } catch (err) {
        console.warn(`[MenuPricingAI-RestoranApp] Model ${modelName} gagal:`, err);
      }
    }

    return NextResponse.json(buildFallbackPricingOptions(normalizedReq));
  } catch (error) {
    console.error("[MenuPricingAI-RestoranApp] Error:", error);
    return NextResponse.json(
      { error: "Gagal menghasilkan opsi harga jual AI." },
      { status: 500 }
    );
  }
}
