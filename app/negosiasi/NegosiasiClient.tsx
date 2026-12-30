"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  startNegotiationAction,
  sendNegotiationCounterAction,
  respondNegotiationAction,
  createOrderFromNegotiationAction,
  updateProductNegotiationSettingsAction,
} from "./actions";
import type { NegosiasiClientProps, OpenNegotiableProduct } from "./_types";
import NegotiationListPanel from "./_components/NegotiationListPanel";
import NegotiationChatPanel from "./_components/NegotiationChatPanel";
import NegotiationCatalogTab from "./_components/NegotiationCatalogTab";
import StartNegotiationModal from "./_components/StartNegotiationModal";
import FarmerNegotiableProductsTab from "./_components/FarmerNegotiableProductsTab";

export default function NegosiasiClient({
  currentUserId,
  currentUserRole,
  negotiations,
  openProducts,
  farmerProducts = [],
  initialProductId = null,
}: NegosiasiClientProps) {
  const router = useRouter();
  const matchedInitialProduct = initialProductId
    ? openProducts.find((p) => p.id === initialProductId) ?? null
    : null;
  const [activeTab, setActiveTab] = useState<"RUANG" | "KATALOG_NEGO" | "ATUR_PRODUK">(
    matchedInitialProduct
      ? "KATALOG_NEGO"
      : negotiations.length > 0
      ? "RUANG"
      : currentUserRole === "PETANI"
      ? "ATUR_PRODUK"
      : "KATALOG_NEGO"
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    negotiations[0]?.id ?? null
  );
  const [targetProduct, setTargetProduct] =
    useState<OpenNegotiableProduct | null>(matchedInitialProduct);
  const [toast, setToast] = useState<{ success: boolean; text: string } | null>(
    null
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const selectedNeg =
    negotiations.find((n) => n.id === selectedId) ?? negotiations[0] ?? null;

  const handleStartNegotiation = async (payload: {
    productId: string;
    quantity: number;
    offeredPrice: number;
    message: string;
  }) => {
    setLoading(true);
    const res = await startNegotiationAction(payload);
    setLoading(false);
    setToast({ success: res.success, text: res.message });
    if (res.success) {
      setTargetProduct(null);
      if (res.negotiationId) setSelectedId(res.negotiationId);
      setActiveTab("RUANG");
      router.refresh();
    }
  };

  const handleSendCounter = async (payload: {
    message: string;
    proposedPrice: number | null;
    proposedQty: number | null;
  }) => {
    if (!selectedNeg) return false;
    setLoading(true);
    const res = await sendNegotiationCounterAction({
      negotiationId: selectedNeg.id,
      ...payload,
    });
    setLoading(false);
    setToast({ success: res.success, text: res.message });
    if (res.success) {
      router.refresh();
    }
    return res.success;
  };

  const handleDecision = async (
    decision: "ACCEPTED" | "REJECTED" | "CANCELLED"
  ) => {
    if (!selectedNeg) return;
    setLoading(true);
    const res = await respondNegotiationAction(selectedNeg.id, decision);
    setLoading(false);
    setToast({ success: res.success, text: res.message });
    if (res.success) {
      router.refresh();
    }
  };

  const handleCheckoutAgreed = async () => {
    if (!selectedNeg) return;
    setLoading(true);
    const res = await createOrderFromNegotiationAction(selectedNeg.id);
    setLoading(false);
    setToast({ success: res.success, text: res.message });
    if (res.success) {
      router.refresh();
    }
  };

  const handleSaveFarmerNegotiationSettings = async (payload: {
    productId: string;
    isNegotiable: boolean;
    minNegotiationQty: number | null;
  }) => {
    setLoading(true);
    const res = await updateProductNegotiationSettingsAction(payload);
    setLoading(false);
    setToast({ success: res.success, text: res.message });
    if (res.success) {
      router.refresh();
    }
  };

  const negotiableCount = farmerProducts.filter((p) => p.isNegotiable).length;

  return (
    <div className="p-4 max-w-7xl mx-auto space-y-4 font-sans">
      <div className="bg-linear-to-r from-[#143628] to-[#0e271d] text-white rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E2B563]">
            Ruang Jual-Beli Langsung · Anti-Tengkulak · Bebas Intervensi Admin
          </span>
          <h1 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight">
            Ruang Negosiasi Penjual &amp; Pembeli
          </h1>
          <p className="text-xs sm:text-sm text-white/80 max-w-2xl leading-relaxed">
            Platform ini menyediakan ruang jual-beli yang aman dan
            transparan. Penjual dan pembeli bebas bernegosiasi langsung tanpa
            perantara tengkulak dan tanpa campur tangan Admin.
          </p>
        </div>

        <div className="w-full md:w-auto max-w-full overflow-x-auto flex bg-white/10 p-1 rounded-xl border border-white/15 text-xs font-semibold shrink-0 self-start md:self-center">
          <button
            type="button"
            onClick={() => setActiveTab("RUANG")}
            className={`flex-1 md:flex-initial whitespace-nowrap text-center px-3.5 py-2 rounded-lg transition cursor-pointer ${
              activeTab === "RUANG"
                ? "bg-white text-[#143628] font-bold"
                : "text-white/80 hover:text-white"
            }`}
          >
            Ruang Aktif ({negotiations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("KATALOG_NEGO")}
            className={`flex-1 md:flex-initial whitespace-nowrap text-center px-3.5 py-2 rounded-lg transition cursor-pointer ${
              activeTab === "KATALOG_NEGO"
                ? "bg-white text-[#143628] font-bold"
                : "text-white/80 hover:text-white"
            }`}
          >
            Mulai Nego Langsung ({openProducts.length})
          </button>
          {currentUserRole === "PETANI" && (
            <button
              type="button"
              onClick={() => setActiveTab("ATUR_PRODUK")}
              className={`flex-1 md:flex-initial whitespace-nowrap text-center px-3.5 py-2 rounded-lg transition cursor-pointer ${
                activeTab === "ATUR_PRODUK"
                  ? "bg-white text-[#143628] font-bold"
                  : "text-white/80 hover:text-white"
              }`}
            >
              Atur Produk Nego ({negotiableCount}/{farmerProducts.length})
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`fixed top-20 left-4 right-4 sm:left-auto z-50 rounded-xl shadow-lg px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-3 min-w-0 sm:min-w-64 max-w-[calc(100vw-2rem)] ${
            toast.success ? "bg-[#143628] text-white" : "bg-rose-600 text-white"
          }`}
        >
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-80 hover:opacity-100 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {activeTab === "RUANG" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <NegotiationListPanel
            negotiations={negotiations}
            selectedId={selectedNeg?.id ?? null}
            currentUserId={currentUserId}
            onSelect={setSelectedId}
            onOpenCatalog={() => setActiveTab("KATALOG_NEGO")}
          />
          <NegotiationChatPanel
            negotiation={selectedNeg}
            currentUserId={currentUserId}
            loading={loading}
            onSendCounter={handleSendCounter}
            onDecision={handleDecision}
            onCheckoutAgreed={handleCheckoutAgreed}
          />
        </div>
      )}

      {activeTab === "KATALOG_NEGO" && (
        <NegotiationCatalogTab
          openProducts={openProducts}
          currentUserRole={currentUserRole}
          onSelectProduct={setTargetProduct}
        />
      )}

      {activeTab === "ATUR_PRODUK" && currentUserRole === "PETANI" && (
        <FarmerNegotiableProductsTab
          products={farmerProducts}
          loading={loading}
          onSaveSettings={handleSaveFarmerNegotiationSettings}
        />
      )}

      <StartNegotiationModal
        product={targetProduct}
        loading={loading}
        onClose={() => setTargetProduct(null)}
        onSubmit={handleStartNegotiation}
      />
    </div>
  );
}
