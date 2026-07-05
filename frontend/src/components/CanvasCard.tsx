import { Group, Rect, Text, Line, Circle as KonvaCircle } from "react-konva";
import type { KonvaEventObject } from "konva/lib/Node";
import type { CanvasCard as CanvasCardType } from "@/types";
import { useCanvasStore } from "@/store/canvasStore";
import { updateCard as updateCardApi, createConnection } from "@/lib/api";
import { useToast } from "@/components/ui/toast";

const HANDLE_SIZE = 8;

interface CanvasCardProps {
  card: CanvasCardType;
  isSelected: boolean;
}

export function CanvasCard({ card, isSelected }: CanvasCardProps) {
  const {
    project,
    tool,
    setSelectedCardId,
    setEditingCardId,
    updateCard,
    _updateCard,
    recordHistory,
    setIsDragging,
    setIsResizing,
    canvas,
    setVideoCardId,
    connectSource,
    startConnect,
    endConnect,
    addConnection,
  } = useCanvasStore();
  const { addToast } = useToast();

  const isGenerating = card.status === "generating";
  const isCompleted = card.status === "completed";
  const isFailed = card.status === "failed";

  const statusColor = isGenerating
    ? "#facc15"
    : isCompleted
    ? "#22c55e"
    : isFailed
    ? "#ef4444"
    : "#525252";

  const handleClick = (e: KonvaEventObject<MouseEvent>) => {
    if (tool === "connect") return;
    e.cancelBubble = true;
    setSelectedCardId(card.id);
  };

  const handleDoubleClick = (e: KonvaEventObject<MouseEvent>) => {
    if (tool === "connect") return;
    e.cancelBubble = true;
    setSelectedCardId(card.id);
    setEditingCardId(card.id);
  };

  const handleMouseDown = (e: KonvaEventObject<MouseEvent>) => {
    if (tool !== "connect") return;
    e.cancelBubble = true;
    if (!connectSource) {
      startConnect(card.id, {
        x: card.x + card.width / 2,
        y: card.y + card.height / 2,
      });
    }
  };

  const handleMouseUp = async (e: KonvaEventObject<MouseEvent>) => {
    if (tool !== "connect" || !connectSource) return;
    e.cancelBubble = true;

    if (connectSource === card.id) {
      endConnect();
      return;
    }

    if (!project) {
      endConnect();
      return;
    }

    try {
      const conn = await createConnection(project.id, connectSource, card.id);
      addConnection(conn);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "创建连接失败", "error");
    } finally {
      endConnect();
    }
  };

  const handleDragMove = () => {
    setIsDragging(true);
  };

  const handleDragEnd = (e: KonvaEventObject<DragEvent>) => {
    setIsDragging(false);
    const patch = { x: e.target.x(), y: e.target.y() };
    updateCard(card.id, patch);
    if (project) {
      updateCardApi(project.id, card.id, patch).catch((err) => {
        addToast(err instanceof Error ? err.message : "保存位置失败", "error");
      });
    }
  };

  const handleResize = (
    e: KonvaEventObject<DragEvent>,
    corner: "nw" | "ne" | "sw" | "se"
  ) => {
    e.cancelBubble = true;
    const node = e.target;
    const pos = node.getAbsolutePosition();
    const localPos = {
      x: (pos.x - canvas.x) / canvas.scale,
      y: (pos.y - canvas.y) / canvas.scale,
    };

    let newX = card.x;
    let newY = card.y;
    let newWidth = card.width;
    let newHeight = card.height;

    switch (corner) {
      case "se":
        newWidth = Math.max(100, localPos.x - card.x);
        newHeight = Math.max(100, localPos.y - card.y);
        break;
      case "sw":
        newWidth = Math.max(100, card.x + card.width - localPos.x);
        newHeight = Math.max(100, localPos.y - card.y);
        newX = Math.min(localPos.x, card.x + card.width - 100);
        break;
      case "ne":
        newWidth = Math.max(100, localPos.x - card.x);
        newHeight = Math.max(100, card.y + card.height - localPos.y);
        newY = Math.min(localPos.y, card.y + card.height - 100);
        break;
      case "nw":
        newWidth = Math.max(100, card.x + card.width - localPos.x);
        newHeight = Math.max(100, card.y + card.height - localPos.y);
        newX = Math.min(localPos.x, card.x + card.width - 100);
        newY = Math.min(localPos.y, card.y + card.height - 100);
        break;
    }

    _updateCard(card.id, {
      x: newX,
      y: newY,
      width: newWidth,
      height: newHeight,
    });
  };

  const handleHandleDragEnd = (e: KonvaEventObject<DragEvent>) => {
    setIsResizing(false);
    e.target.position(getHandlePosition(cornerFromTarget(e.target)));
    if (project) {
      updateCardApi(project.id, card.id, {
        x: card.x,
        y: card.y,
        width: card.width,
        height: card.height,
      }).catch((err) => {
        addToast(err instanceof Error ? err.message : "保存大小失败", "error");
      });
    }
  };

  const getHandlePosition = (corner: string) => {
    switch (corner) {
      case "nw":
        return { x: card.x, y: card.y };
      case "ne":
        return { x: card.x + card.width, y: card.y };
      case "sw":
        return { x: card.x, y: card.y + card.height };
      case "se":
      default:
        return { x: card.x + card.width, y: card.y + card.height };
    }
  };

  const cornerFromTarget = (target: any): "nw" | "ne" | "sw" | "se" => {
    return target.attrs?.corner || "se";
  };

  const isDraggable = tool === "select";

  // Guard against zero/invalid dimensions that crash Konva's corner-radius cache.
  if (!card.width || !card.height || card.width <= 0 || card.height <= 0) {
    return null;
  }

  return (
    <Group
      x={card.x}
      y={card.y}
      draggable={isDraggable}
      onClick={handleClick}
      onTap={handleClick}
      onDblClick={handleDoubleClick}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
    >
      {/* Background */}
      <Rect
        width={card.width}
        height={card.height}
        fill={isCompleted && card.resultUrl ? "#0a0a0a" : "#1a1a1a"}
        stroke={statusColor}
        strokeWidth={isSelected ? 3 / canvas.scale : 2 / canvas.scale}
        cornerRadius={4 / canvas.scale}
        shadowColor={isGenerating ? statusColor : "transparent"}
        shadowBlur={isGenerating ? 20 / canvas.scale : 0}
        shadowOpacity={0.6}
      />

      {/* Image result rendered via HTML overlay to avoid Konva canvas issues */}

      {/* Video play button overlay */}
      {isCompleted && card.type === "video" && (
        <Group
          x={card.width / 2}
          y={card.height / 2}
          onClick={(e) => {
            e.cancelBubble = true;
            setSelectedCardId(card.id);
            setVideoCardId(card.id);
          }}
        >
          <KonvaCircle
            radius={24 / canvas.scale}
            fill="rgba(0,0,0,0.7)"
            stroke="white"
            strokeWidth={2 / canvas.scale}
          />
          <Line
            points={[
              -8 / canvas.scale,
              -10 / canvas.scale,
              -8 / canvas.scale,
              10 / canvas.scale,
              10 / canvas.scale,
              0,
            ]}
            fill="white"
            closed
            listening={false}
          />
        </Group>
      )}

      {/* Placeholder text */}
      {!isCompleted && !isGenerating && (
        <Text
          text={card.prompt || "双击输入 Prompt"}
          width={card.width}
          height={card.height}
          align="center"
          verticalAlign="middle"
          fontSize={14 / canvas.scale}
          fill={card.prompt ? "#e5e5e5" : "#737373"}
          padding={16 / canvas.scale}
          listening={false}
        />
      )}

      {/* Generating overlay */}
      {isGenerating && (
        <Group>
          <Rect
            width={card.width}
            height={card.height}
            fill="rgba(0,0,0,0.4)"
            listening={false}
          />
          <Text
            text={`生成中... ${card.progress}%`}
            width={card.width}
            height={card.height}
            align="center"
            verticalAlign="middle"
            fontSize={14 / canvas.scale}
            fill="#facc15"
            listening={false}
          />
          {/* Progress bar */}
          <Rect
            x={16 / canvas.scale}
            y={card.height - 24 / canvas.scale}
            width={Math.max(0.01, card.width - 32 / canvas.scale)}
            height={6 / canvas.scale}
            fill="#333"
            cornerRadius={0}
            listening={false}
          />
          {(() => {
            const maxBarWidth = Math.max(0, card.width - 32 / canvas.scale);
            const fillWidth = (maxBarWidth * card.progress) / 100;
            if (fillWidth <= 0) return null;
            return (
              <Rect
                x={16 / canvas.scale}
                y={card.height - 24 / canvas.scale}
                width={fillWidth}
                height={6 / canvas.scale}
                fill="#facc15"
                cornerRadius={0}
                listening={false}
              />
            );
          })()}
        </Group>
      )}

      {/* Failed overlay */}
      {isFailed && (
        <Group>
          <Rect
            width={card.width}
            height={card.height}
            fill="rgba(239,68,68,0.1)"
            listening={false}
          />
          <Text
            text={card.errorMessage || "生成失败"}
            width={card.width}
            height={card.height}
            align="center"
            verticalAlign="middle"
            fontSize={12 / canvas.scale}
            fill="#ef4444"
            padding={16 / canvas.scale}
            listening={false}
          />
        </Group>
      )}

      {/* Selection handles */}
      {isSelected && (
        <>
          {(["nw", "ne", "sw", "se"] as const).map((corner) => (
            <KonvaCircle
              key={corner}
              x={getHandlePosition(corner).x - card.x}
              y={getHandlePosition(corner).y - card.y}
              radius={HANDLE_SIZE / 2 / canvas.scale}
              fill="#fff"
              stroke="#3b82f6"
              strokeWidth={1 / canvas.scale}
              draggable
              attrs={{ corner }}
              onDragStart={() => {
                setIsResizing(true);
                recordHistory();
              }}
              onDragMove={(e) => handleResize(e, corner)}
              onDragEnd={handleHandleDragEnd}
              onClick={(e) => e.cancelBubble = true}
            />
          ))}
        </>
      )}
    </Group>
  );
}
