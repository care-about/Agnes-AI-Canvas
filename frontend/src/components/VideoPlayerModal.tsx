import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCanvasStore } from "@/store/canvasStore";

export function VideoPlayerModal() {
  const { videoCardId, setVideoCardId, cards } = useCanvasStore();

  const card = React.useMemo(
    () => cards.find((c) => c.id === videoCardId) || null,
    [cards, videoCardId]
  );

  const isOpen = !!videoCardId && !!card;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) setVideoCardId(null);
      }}
    >
      <DialogContent className="sm:max-w-4xl bg-card">
        <DialogHeader>
          <DialogTitle className="truncate">{card?.prompt || "视频预览"}</DialogTitle>
        </DialogHeader>
        <div className="flex items-center justify-center rounded-md bg-black py-4">
          {card?.resultUrl ? (
            <video
              src={card.resultUrl}
              controls
              autoPlay
              className="max-h-[70vh] max-w-full rounded"
            />
          ) : (
            <p className="text-muted-foreground">视频地址不可用</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
