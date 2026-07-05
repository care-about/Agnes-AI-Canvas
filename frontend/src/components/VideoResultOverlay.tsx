import * as React from "react";
import { Play } from "lucide-react";
import { useCanvasStore } from "@/store/canvasStore";

export function VideoResultOverlay() {
  const { cards, canvas, setSelectedCardId, setVideoCardId } = useCanvasStore();

  const videoCards = React.useMemo(
    () =>
      cards.filter(
        (c) => c.status === "completed" && c.type === "video" && c.resultUrl
      ),
    [cards]
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {videoCards.map((card) => {
        const screenX = card.x * canvas.scale + canvas.x + 4;
        const screenY = card.y * canvas.scale + canvas.y + 4;
        const width = (card.width - 8) * canvas.scale;
        const height = (card.height - 8) * canvas.scale;

        if (width <= 0 || height <= 0) return null;

        return (
          <div
            key={card.id}
            className="absolute overflow-hidden rounded-sm bg-[#0a0a0a]"
            style={{
              left: screenX,
              top: screenY,
              width,
              height,
            }}
          >
            <video
              src={card.resultUrl!}
              preload="metadata"
              muted
              playsInline
              className="h-full w-full object-contain"
              onLoadedMetadata={(e) => {
                try {
                  e.currentTarget.currentTime = 0;
                } catch {
                  // ignore
                }
              }}
            />
            <button
              onClick={() => {
                setSelectedCardId(card.id);
                setVideoCardId(card.id);
              }}
              className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/40"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/70 text-white">
                <Play className="h-6 w-6 fill-current" />
              </div>
            </button>
          </div>
        );
      })}
    </div>
  );
}
