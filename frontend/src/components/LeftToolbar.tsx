import * as React from "react";
import {
  MousePointer2,
  Square,
  Hand,
  ZoomIn,
  ZoomOut,
  ListTree,
  Trash2,
  Trash,
  Undo2,
  Redo2,
  GitBranch,
} from "lucide-react";
import { useCanvasStore } from "@/store/canvasStore";
import { cn, clamp } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { deleteCard, deleteAllCards, deleteConnection } from "@/lib/api";
import type { Tool } from "@/types";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const tools: { id: Tool; icon: React.ReactNode; label: string; shortcut: string }[] = [
  { id: "select", icon: <MousePointer2 className="h-5 w-5" />, label: "选择 (V)", shortcut: "v" },
  { id: "rect", icon: <Square className="h-5 w-5" />, label: "框选 (R)", shortcut: "r" },
  { id: "hand", icon: <Hand className="h-5 w-5" />, label: "手型 (H)", shortcut: "h" },
  { id: "connect", icon: <GitBranch className="h-5 w-5" />, label: "连接 (C)", shortcut: "c" },
];

export function LeftToolbar() {
  const {
    project,
    tool,
    setTool,
    canvas,
    setCanvas,
    showCardList,
    setShowCardList,
    selectedCardId,
    selectedConnectionId,
    removeCard,
    removeConnection,
    undo,
    redo,
    canUndo,
    canRedo,
    cards,
    connections,
  } = useCanvasStore();
  const { addToast } = useToast();

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === "v") setTool("select");
      if (key === "r") setTool("rect");
      if (key === "h") setTool("hand");
      if (key === "c") setTool("connect");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setTool]);

  const zoomIn = () => {
    setCanvas({ scale: clamp(canvas.scale * 1.2, 0.1, 5) });
  };

  const zoomOut = () => {
    setCanvas({ scale: clamp(canvas.scale / 1.2, 0.1, 5) });
  };

  const resetZoom = () => {
    setCanvas({ scale: 1 });
  };

  const handleDeleteSelected = async () => {
    if (!project) return;
    if (selectedConnectionId) {
      try {
        await deleteConnection(project.id, selectedConnectionId);
        removeConnection(selectedConnectionId);
      } catch (err) {
        addToast(err instanceof Error ? err.message : "删除连接失败", "error");
      }
      return;
    }
    if (!selectedCardId) {
      addToast("请先选中要删除的卡片", "error");
      return;
    }
    const card = cards.find((c) => c.id === selectedCardId);
    if (card?.status === "generating") {
      addToast("生成中的卡片不能删除", "error");
      return;
    }
    try {
      await deleteCard(project.id, selectedCardId);
      removeCard(selectedCardId);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  const handleClearAll = async () => {
    if (!project) return;
    if (cards.length === 0 && connections.length === 0) return;
    if (!window.confirm("确定要清空当前项目的所有卡片和连接吗？此操作不可撤销。")) return;
    try {
      await deleteAllCards(project.id);
      useCanvasStore.setState({ cards: [], connections: [], selectedCardId: null, selectedConnectionId: null });
    } catch (err) {
      addToast(err instanceof Error ? err.message : "清空失败", "error");
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex h-full w-14 flex-col items-center border-r border-border bg-card py-4 gap-2">
        {tools.map((t) => (
          <ToolButton
            key={t.id}
            active={tool === t.id}
            onClick={() => setTool(t.id)}
            icon={t.icon}
            label={t.label}
          />
        ))}

        <div className="my-2 h-px w-8 bg-border" />

        <ToolButton
          active={false}
          onClick={zoomIn}
          icon={<ZoomIn className="h-5 w-5" />}
          label="放大"
        />
        <ToolButton
          active={false}
          onClick={zoomOut}
          icon={<ZoomOut className="h-5 w-5" />}
          label="缩小"
        />
        <button
          onClick={resetZoom}
          className="text-[10px] text-muted-foreground hover:text-foreground"
        >
          {Math.round(canvas.scale * 100)}%
        </button>

        <div className="my-2 h-px w-8 bg-border" />

        <ToolButton
          active={false}
          onClick={undo}
          disabled={!canUndo()}
          icon={<Undo2 className="h-5 w-5" />}
          label="撤销 (Ctrl+Z)"
        />
        <ToolButton
          active={false}
          onClick={redo}
          disabled={!canRedo()}
          icon={<Redo2 className="h-5 w-5" />}
          label="重做 (Ctrl+Shift+Z)"
        />

        <div className="my-2 h-px w-8 bg-border" />

        <ToolButton
          active={false}
          onClick={handleDeleteSelected}
          disabled={!selectedCardId && !selectedConnectionId}
          icon={<Trash2 className="h-5 w-5" />}
          label="删除选中 (Delete)"
        />
        <ToolButton
          active={false}
          onClick={handleClearAll}
          disabled={cards.length === 0 && connections.length === 0}
          icon={<Trash className="h-5 w-5" />}
          label="清空全部"
        />

        <div className="flex-1" />

        <ToolButton
          active={showCardList}
          onClick={() => setShowCardList(!showCardList)}
          icon={<ListTree className="h-5 w-5" />}
          label="卡片列表"
        />
      </div>
    </TooltipProvider>
  );
}

function ToolButton({
  active,
  onClick,
  icon,
  label,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={onClick}
          disabled={disabled}
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg transition-colors disabled:opacity-40",
            active
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          {icon}
        </button>
      </TooltipTrigger>
      <TooltipContent side="right">
        <p>{label}</p>
      </TooltipContent>
    </Tooltip>
  );
}
