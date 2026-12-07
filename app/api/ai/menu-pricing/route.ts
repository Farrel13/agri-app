import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { sanitizePlainText } from "@/lib/security-validators";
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

    const ip = getClientIp(req);
    const rate = await checkRateLimit(`ai_menu_pricing:${session.user.id}:${ip}`, 20, 60 * 1000);
    if (!rate.success) {
      return rateLimitResponse();
    }

    const body = (await req.json().catch(() => null)) as Partial<MenuPricingAiRequest> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
    }

    const rawUnit = String(body.yieldUnit || "porsi").toLowerCase().trim();
    const yieldUnit: "porsi" | "pcs" | "potong" =
      rawUnit === "pcs" ? "pcs" : rawUnit === "potong" ? "potong" : "porsi";

    const portionProduced = Math.max(1, Math.min(100_000, Math.floor(Number(body.portionProduced) || 1)));
    const extraCost = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(body.extraCost) || 0)));

    const ingredients = Array.isArray(body.ingredients)
      ? body.ingredients.slice(0, 30).map((i) => ({
          name: sanitizePlainText(String(i?.name || "Bahan"), 80),
          quantityUsed: Math.max(0, Math.round((Number(i?.quantityUsed) || 0) * 1000) / 1000),
          unit: sanitizePlainText(String(i?.unit || "kg"), 20),
          unitCost: Math.max(0, Math.floor(Number(i?.unitCost) || 0)),
          totalCost: Math.max(0, Math.floor(Number(i?.totalCost) || 0)),
        }))
      : [];

    const ingredientsCostSum = ingredients.reduce((s, i) => s + i.totalCost, 0);
    const rawTotalBatch = Math.floor(Number(body.totalBatchHpp) || 0);
    const totalBatchHpp = Math.max(0, rawTotalBatch > 0 ? rawTotalBatch : ingredientsCostSum + extraCost);
    const hppPerUnit =
      Math.floor(Number(body.hppPerUnit) || 0) || Math.round(totalBatchHpp / portionProduced);

    const normalizedReq: MenuPricingAiRequest = {
      menuName: sanitizePlainText(String(body.menuName || "Menu Restoran"), 100) || "Menu Restoran",
      category: sanitizePlainText(String(body.category || "MAKANAN"), 30) || "MAKANAN",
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

    const genAI = new GoogleGenerativeAI(apiKey);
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
        const model = genAI.getGenerativeModel(
          {
            model: modelName,
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.25,
              maxOutputTokens: 700,
            },
          },
          { timeout: 10_000 }
        );
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const parsed = normalizeAiPricingJson(text, normalizedReq, modelName);
        if (parsed) {
          return NextResponse.json(parsed);
        }
      } catch (err) {
        console.warn(`[MenuPricingAI] Model ${modelName} gagal:`, err);
      }
    }

    return NextResponse.json(buildFallbackPricingOptions(normalizedReq));
  } catch (error) {
    console.error("[MenuPricingAI] Error:", error);
    return NextResponse.json(
      { error: "Gagal menghasilkan opsi harga jual AI." },
      { status: 500 }
    );
  }
}
