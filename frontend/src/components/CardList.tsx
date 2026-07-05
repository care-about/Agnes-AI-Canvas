import {
  ImageIcon,
  Film,
  Loader2,
  CheckCircle2,
  AlertCircle,
  MousePointer2,
} from "lucide-react";
import { useCanvasStore } from "@/store/canvasStore";
import { cn } from "@/lib/utils";
import type { CanvasCard, CardStatus } from "@/types";

const statusConfig: Record<
  CardStatus,
  { label: string; color: string; icon: React.ReactNode }
> = {
  idle: { label: "待生成", color: "text-muted-foreground", icon: <MousePointer2 className="h-3 w-3" /> },
  generating: {
    label: "生成中",
    color: "text-yellow-400",
    icon: <Loader2 className="h-3 w-3 animate-spin" />,
  },
  completed: {
    label: "已完成",
    color: "text-green-400",
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  failed: { label: "失败", color: "text-red-400", icon: <AlertCircle className="h-3 w-3" /> },
};

export function CardList() {
  const { cards, selectedCardId, setSelectedCardId, setCanvas, showCardList } =
    useCanvasStore();

  if (!showCardList) return null;

  const handleLocate = (card: CanvasCard) => {
    setSelectedCardId(card.id);
    setCanvas({
      x: -card.x + 400,
      y: -card.y + 300,
      scale: 1,
    });
  };

  return (
    <div className="flex h-full w-60 flex-col border-r border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-sm font-medium">卡片列表</h3>
        <p className="text-xs text-muted-foreground">{cards.length} 个生成区域</p>
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-thin p-2">
        {cards.length === 0 ? (
          <p className="p-4 text-xs text-muted-foreground text-center">
            暂无卡片
          </p>
        ) : (
          <div className="space-y-1">
            {cards.map((card) => {
              const status = statusConfig[card.status];
              return (
                <button
                  key={card.id}
                  onClick={() => handleLocate(card)}
                  className={cn(
                    "w-full rounded-md px-3 py-2 text-left transition-colors",
                    selectedCardId === card.id
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-muted"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {card.type === "image" ? (
                      <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : (
                      <Film className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                    <span className="flex-1 truncate text-xs font-medium">
                      {card.prompt || "未命名卡片"}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className={cn("flex items-center gap-1 text-[10px]", status.color)}>
                      {status.icon}
                      {status.label}
                    </span>
                    {card.status === "generating" && (
                      <span className="text-[10px] text-muted-foreground">
                        {card.progress}%
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
