import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  buildChatbotSystemPrompt,
  getChatbotContextByRole,
} from "@/lib/chatbot-context";
import {
  createGeminiClient,
  DEFAULT_GEMINI_TIMEOUT_MS,
  getGeminiApiKey,
  getGeminiModelCandidates,
  isGeminiApiKeyConfigured,
} from "@/lib/gemini-client";

export const maxDuration = 30;

interface ChatHistoryItem {
  role: "user" | "model";
  parts: { text: string }[];
}

function sanitizeChatHistory(rawHistory: unknown): ChatHistoryItem[] {
  if (!Array.isArray(rawHistory)) return [];

  const sanitized: ChatHistoryItem[] = [];
  for (const item of rawHistory.slice(-10)) {
    if (
      !item ||
      (item.role !== "user" && item.role !== "model") ||
      !Array.isArray(item.parts) ||
      item.parts.length === 0
    ) {
      continue;
    }

    const validParts = item.parts
      .filter(
        (part: unknown): part is { text: string } =>
          Boolean(part && typeof (part as { text?: unknown }).text === "string" && (part as { text: string }).text.trim().length > 0)
      )
      .map((part: { text: string }) => ({ text: part.text.slice(0, 1000) }));

    if (validParts.length > 0) {
      sanitized.push({ role: item.role, parts: validParts });
    }
  }

  return sanitized;
}

export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req);
  const rateCheck = await checkRateLimit(`chatbot_${clientIp}`, 20, 60 * 1000);
  if (!rateCheck.success) {
    return rateLimitResponse("Terlalu banyak pertanyaan. Tunggu sebentar ya!");
  }

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Silakan login terlebih dahulu." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    message?: unknown;
    history?: unknown;
  } | null;

  const message = typeof body?.message === "string" ? body.message : "";
  if (message.trim().length === 0) {
    return NextResponse.json({ error: "Pesan tidak boleh kosong." }, { status: 400 });
  }
  if (message.length > 1000) {
    return NextResponse.json(
      { error: "Pesan terlalu panjang (maks 1000 karakter)." },
      { status: 400 }
    );
  }

  const sanitizedHistory = sanitizeChatHistory(body?.history);
  const { id: userId, role, name } = session.user as {
    id: string;
    role: string;
    name: string;
  };

  let dbContext: object = {};
  try {
    dbContext = await getChatbotContextByRole(role, userId);
  } catch (err) {
    console.error("[Chatbot] DB query error:", err);
    dbContext = { error: "Gagal mengambil data, jawab secara umum." };
  }

  const systemPrompt = buildChatbotSystemPrompt({ name, role, dbContext });

  try {
    const apiKey = getGeminiApiKey();
    if (!isGeminiApiKeyConfigured(apiKey)) {
      console.error("[Chatbot] GOOGLE_AI_API_KEY belum dikonfigurasi dengan benar.");
      return NextResponse.json(
        {
          error:
            "Layanan Agri-AI belum dapat digunakan karena API key belum dikonfigurasi. Silakan periksa pengaturan lingkungan server.",
        },
        { status: 503 }
      );
    }

    const genAI = createGeminiClient(apiKey);
    const modelCandidates = getGeminiModelCandidates();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let streamResult: any;
    let lastError: unknown;

    for (const modelName of modelCandidates) {
      try {
        const model = genAI.getGenerativeModel(
          { model: modelName, systemInstruction: systemPrompt },
          { timeout: DEFAULT_GEMINI_TIMEOUT_MS }
        );
        const chat = model.startChat({
          history: sanitizedHistory,
          generationConfig: { maxOutputTokens: 512, temperature: 0.2 },
        });
        streamResult = await chat.sendMessageStream(message.trim());
        if (streamResult) break;
      } catch (err: unknown) {
        lastError = err;
        console.warn(`[Chatbot] Model ${modelName} gagal:`, err);
      }
    }

    if (!streamResult) {
      throw lastError || new Error("Semua kandidat model Gemini gagal diakses.");
    }

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();
        try {
          for await (const chunk of streamResult.stream) {
            const text = chunk.text();
            if (text) {
              controller.enqueue(encoder.encode(text));
            }
          }
        } catch (streamErr) {
          console.error("[Chatbot] Stream processing error:", streamErr);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[Chatbot] Gemini API error:", err);
    return NextResponse.json(
      { error: "Maaf, Agri-AI sedang tidak dapat diakses. Coba lagi nanti." },
      { status: 503 }
    );
  }
}
