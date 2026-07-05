import * as React from "react";
import { useCanvasStore } from "@/store/canvasStore";

export function ResultOverlay() {
  const { cards, canvas } = useCanvasStore();

  const imageCards = React.useMemo(
    () => cards.filter((c) => c.status === "completed" && c.type === "image" && c.resultUrl),
    [cards]
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {imageCards.map((card) => {
        const screenX = card.x * canvas.scale + canvas.x + 4;
        const screenY = card.y * canvas.scale + canvas.y + 4;
        const width = (card.width - 8) * canvas.scale;
        const height = (card.height - 8) * canvas.scale;

        if (width <= 0 || height <= 0) return null;

        const imageUrl = card.resultUrl?.startsWith("data:")
          ? card.resultUrl
          : `/api/image-proxy?url=${encodeURIComponent(card.resultUrl!)}`;

        return (
          <img
            key={card.id}
            src={imageUrl}
            alt={card.prompt || "Generated image"}
            className="absolute rounded-sm object-contain bg-[#0a0a0a]"
            style={{
              left: screenX,
              top: screenY,
              width,
              height,
              transform: "translate(0,0)",
            }}
            draggable={false}
          />
        );
      })}
    </div>
  );
}
