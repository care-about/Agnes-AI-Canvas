import * as React from "react";
import { useCanvasStore } from "@/store/canvasStore";
import { getCardStatus } from "@/lib/api";

export function useCardPolling(projectId: string | null) {
  const { cards, _updateCard } = useCanvasStore();

  React.useEffect(() => {
    if (!projectId) return;

    const generatingCards = cards.filter((c) => c.status === "generating");
    if (generatingCards.length === 0) return;

    const interval = setInterval(async () => {
      for (const card of generatingCards) {
        try {
          const updated = await getCardStatus(projectId, card.id);
          _updateCard(card.id, updated);
        } catch (err) {
          console.error("Poll card status failed:", err);
        }
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [projectId, cards, _updateCard]);
}
