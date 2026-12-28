"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { usePathname } from "next/navigation";

// Tipe pesan dalam UI
interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

// Tipe history untuk Gemini API (multi-turn)
interface GeminiHistory {
  role: "user" | "model";
  parts: { text: string }[];
}

// Komponen render markdown aman tanpa dangerouslySetInnerHTML (100% kebal injeksi XSS)
function SafeMarkdown({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="whitespace-pre-wrap leading-relaxed">
      {lines.map((line, lineIdx) => {
        const isBullet = line.startsWith("• ") || line.startsWith("- ");
        const cleanLine = isBullet ? "• " + line.replace(/^[-•]\s*/, "") : line;
        const parts = cleanLine.split(/(\*\*.*?\*\*|\*.*?\*)/g);
        return (
          <span key={lineIdx}>
            {parts.map((part, partIdx) => {
              if (part.startsWith("**") && part.endsWith("**")) {
                return <strong key={partIdx}>{part.slice(2, -2)}</strong>;
              }
              if (part.startsWith("*") && part.endsWith("*")) {
                return <em key={partIdx}>{part.slice(1, -1)}</em>;
              }
              return part;
            })}
            {lineIdx < lines.length - 1 && "\n"}
          </span>
        );
      })}
    </div>
  );
}

// Saran pertanyaan per role
const SUGGESTIONS: Record<string, string[]> = {
  PETANI: [
    "Berapa total stok produk saya?",
    "Produk mana yang sudah terverifikasi Hub?",
    "Berapa estimasi pendapatan saya?",
    "Panen mana yang belum diverifikasi?",
  ],
  HUB: [
    "Ada berapa panen yang menunggu verifikasi?",
    "Pesanan apa yang sedang diproses?",
    "Berapa total pendapatan dari pesanan selesai?",
    "Produk apa saja yang ada di etalase saya?",
  ],
  RESTAURANT: [
    "Produk apa yang tersedia sekarang?",
    "Status pesanan saya yang terakhir?",
    "Kapan pesanan saya sampai?",
    "Produk dengan rating terbaik apa?",
  ],
  PEMBELI: [
    "Restoran apa saja yang tersedia?",
    "Bagaimana cara memesan menu makanan?",
    "Menu terlaris di restoran apa?",
    "Bagaimana cara melihat daftar harga menu?",
  ],
  ADMIN: [
    "Berapa total pengguna per role?",
    "Berapa total nilai transaksi?",
    "Statistik pesanan platform?",
    "Rata-rata harga produk petani?",
  ],
};

export default function ChatBot() {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [geminiHistory, setGeminiHistory] = useState<GeminiHistory[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const chatDialogRef = useRef<HTMLDialogElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const dialog = chatDialogRef.current;
    if (!dialog) return;
    const hasPopover = typeof dialog.showPopover === "function";
    if (isOpen) {
      if (hasPopover) {
        if (!dialog.matches(":popover-open")) {
          try {
            dialog.showPopover();
          } catch {}
        }
      } else if (!dialog.open) {
        dialog.show();
      }
    } else {
      if (hasPopover) {
        if (dialog.matches(":popover-open")) {
          try {
            dialog.hidePopover();
          } catch {}
        }
      } else if (dialog.open) {
        dialog.close();
      }
    }
  }, [isOpen]);

  const userRole = (session?.user as { role?: string })?.role || "PETANI";
  const userName = session?.user?.name || "Pengguna";
  const suggestions = SUGGESTIONS[userRole] || SUGGESTIONS["PETANI"];

  // Auto-scroll ke pesan terbaru
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  const createWelcomeMessage = useCallback((): Message => ({
    id: "welcome",
    role: "assistant",
    content: `Halo, **${userName}**.\n\nSaya **Agri-AI**, asisten AgriApp. Saya dapat membantu menjawab pertanyaan seputar data ${
      userRole === "PETANI"
        ? "panen, stok, dan penjualan Anda"
        : userRole === "HUB"
        ? "verifikasi panen, etalase, dan pesanan masuk"
        : userRole === "RESTAURANT"
        ? "produk tersedia, pesanan, dan status pengiriman"
        : "statistik platform AgriApp"
    }.\n\nAda yang bisa saya bantu?`,
    timestamp: new Date(),
  }), [userName, userRole]);

  // Focus input saat dibuka
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isLoading) return;

      const userMessage: Message = {
        id: Date.now().toString(),
        role: "user",
        content: text.trim(),
        timestamp: new Date(),
      };

      const assistantId = (Date.now() + 1).toString();
      const assistantMessage: Message = {
        id: assistantId,
        role: "assistant",
        content: "",
        timestamp: new Date(),
        isStreaming: true,
      };

      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setInputValue("");
      setIsLoading(true);

      // Siapkan history (tanpa pesan welcome)
      const currentHistory: GeminiHistory[] = [
        ...geminiHistory,
        { role: "user", parts: [{ text: text.trim() }] },
      ];

      abortControllerRef.current = new AbortController();

      try {
        const res = await fetch("/api/chatbot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text.trim(),
            history: geminiHistory,
          }),
          signal: abortControllerRef.current.signal,
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Error ${res.status}`);
        }

        // Stream response
        const reader = res.body?.getReader();
        const decoder = new TextDecoder();
        let fullText = "";

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value, { stream: true });
            fullText += chunk;

            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: fullText, isStreaming: true }
                  : m
              )
            );
          }
        }

        // Tandai selesai streaming
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, isStreaming: false } : m
          )
        );

        // Simpan ke Gemini history untuk multi-turn
        setGeminiHistory([
          ...currentHistory,
          { role: "model", parts: [{ text: fullText }] },
        ]);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        const errMsg =
          err instanceof Error ? err.message : "Terjadi kesalahan. Coba lagi.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: `Perhatian: ${errMsg}`, isStreaming: false }
              : m
          )
        );
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, geminiHistory]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(inputValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      // Cegah submit prematur saat sedang komposisi karakter IME (misal keyboard CJK/virtual)
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }
      sendMessage(inputValue);
    }
  };

  const handleOpen = () => {
    if (messages.length === 0) {
      setMessages([createWelcomeMessage()]);
    }
    setIsOpen(true);
  };

  const handleClose = () => {
    abortControllerRef.current?.abort();
    setIsOpen(false);
  };

  const clearChat = () => {
    setMessages([createWelcomeMessage()]);
    setGeminiHistory([]);
  };

  // Hanya tampil jika sudah login dan bukan di halaman auth
  if (status !== "authenticated" || pathname === "/login" || pathname === "/register") return null;

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => (isOpen ? handleClose() : handleOpen())}
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#143628] hover:bg-[#0e271d] text-white shadow-lg flex items-center justify-center transition-all duration-300 hover:scale-105 cursor-pointer"
        aria-label={isOpen ? "Tutup Agri-AI" : "Buka Agri-AI"}
        title="Agri-AI Assistant"
      >
        {isOpen ? (
          // X icon
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          // Chat icon
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 sm:h-7 sm:w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
          </svg>
        )}
      </button>

      {/* Chat Window (Non-Modal Top-Layer <dialog popover="manual">) */}
      <dialog
        ref={chatDialogRef}
        popover="manual"
        aria-label="Agri-AI Assistant"
        className="chatbot-popover fixed inset-auto bottom-19 left-3 right-3 sm:left-auto sm:bottom-24 sm:right-6 m-0 p-0 w-auto sm:w-96 max-w-[calc(100vw-1.5rem)] h-[min(560px,calc(100dvh-6rem))] max-h-[calc(100dvh-6rem)] bg-white rounded-2xl shadow-2xl border border-[#E5E2DA] overflow-hidden"
      >
        <div className="w-full h-full flex flex-col">
          {/* Header */}
          <div className="bg-[#143628] px-4 py-3 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-[#F7F6F2] rounded-full flex items-center justify-center">
                <span className="text-[#143628] text-xs font-bold">AI</span>
              </div>
              <div>
                <p className="text-white font-semibold text-sm">Agri-AI</p>
                <p className="text-[#E2B563] text-[11px]">Asisten Data Rantai Pasok</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearChat}
                className="text-white/80 hover:text-white text-xs px-2 py-1 rounded hover:bg-white/10 transition-colors cursor-pointer"
                title="Reset percakapan"
              >
                Reset
              </button>
              <button
                type="button"
                aria-label="Tutup Agri-AI"
                onClick={handleClose}
                className="text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-[#F7F6F2]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-2xs ${
                    msg.role === "user"
                      ? "bg-[#143628] text-white rounded-br-sm"
                      : "bg-white text-stone-800 rounded-bl-sm border border-[#E5E2DA]"
                  }`}
                >
                  {/* Render basic markdown: bold secara aman tanpa dangerouslySetInnerHTML */}
                  <SafeMarkdown content={msg.content} />
                  {msg.isStreaming && (
                    <span className="inline-block w-1.5 h-4 bg-[#C68B2C] ml-1 animate-pulse rounded" />
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggestions (hanya ketika belum ada percakapan) */}
          {messages.length <= 1 && (
            <div className="px-3 py-2 border-t border-stone-100 bg-white flex-shrink-0">
              <p className="text-xs text-stone-500 mb-2">Pertanyaan umum:</p>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.slice(0, 3).map((s) => (
                  <button
                    key={s}
                    onClick={() => sendMessage(s)}
                    className="text-xs bg-[#EBF1EC] text-[#143628] border border-[#C5D7CA] rounded-lg px-2.5 py-1 hover:bg-[#DDE7DF] transition-colors truncate max-w-full font-medium cursor-pointer"
                    disabled={isLoading}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input Area */}
          <form
            method="POST"
            onSubmit={handleSubmit}
            className="px-3 py-3 border-t border-[#E5E2DA] bg-white flex items-end gap-2 flex-shrink-0"
          >
            <textarea
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Tanya sesuatu tentang data Anda..."
              rows={1}
              maxLength={1000}
              disabled={isLoading}
              className="auto-grow-textarea flex-1 resize-none rounded-xl border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#143628]/20 focus:border-[#143628] disabled:opacity-50 max-h-28 min-h-[38px] overflow-auto"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              className="w-9 h-9 bg-[#143628] hover:bg-[#0e271d] disabled:bg-stone-300 text-white rounded-xl flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer"
            >
              {isLoading ? (
                <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              )}
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
