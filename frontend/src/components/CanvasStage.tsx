import * as React from "react";
import { Stage, Layer, Circle, Rect, Arrow } from "react-konva";
import type { KonvaEventObject } from "konva/lib/Node";
import { useCanvasStore } from "@/store/canvasStore";
import { CanvasCard } from "@/components/CanvasCard";
import { ConnectionArrow } from "@/components/ConnectionArrow";
import { ResultOverlay } from "@/components/ResultOverlay";
import { VideoResultOverlay } from "@/components/VideoResultOverlay";
import { clamp } from "@/lib/utils";
import type { Tool } from "@/types";

const GRID_SPACING = 40;
const MIN_SCALE = 0.1;
const MAX_SCALE = 5;

interface CanvasStageProps {
  onCreateCard?: (rect: { x: number; y: number; width: number; height: number }) => void;
  onCreateConnectedCard?: (sourceCardId: string, point: { x: number; y: number }) => void;
}

export function CanvasStage({ onCreateCard, onCreateConnectedCard }: CanvasStageProps) {
  const stageRef = React.useRef<any>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState({ width: 0, height: 0 });

  const {
    cards,
    connections,
    canvas,
    setCanvas,
    tool,
    setTool,
    selectedCardId,
    setSelectedCardId,
    setSelectedConnectionId,
    isDrawingRect,
    drawStart,
    drawCurrent,
    startDrawRect,
    updateDrawRect,
    endDrawRect,
    setIsDragging,
    connectSource,
    connectLine,
    updateConnectLine,
    endConnect,
  } = useCanvasStore();

  // Ctrl / Cmd temporary hand-pan mode
  const previousToolRef = React.useRef<Tool | null>(null);
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Control" && e.key !== "Meta") return;
      if (tool === "hand") return;
      previousToolRef.current = tool;
      setTool("hand");
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key !== "Control" && e.key !== "Meta") return;
      const previous = previousToolRef.current;
      previousToolRef.current = null;
      if (previous && previous !== "hand") {
        setTool(previous);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [tool, setTool]);

  // Resize observer
  React.useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    const updateSize = () => {
      setSize({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleWheel = (e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;

    const oldScale = canvas.scale;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const mousePointTo = {
      x: (pointer.x - canvas.x) / oldScale,
      y: (pointer.y - canvas.y) / oldScale,
    };

    const scaleBy = e.evt.deltaY > 0 ? 0.9 : 1.1;
    const newScale = clamp(oldScale * scaleBy, MIN_SCALE, MAX_SCALE);

    setCanvas({
      x: pointer.x - mousePointTo.x * newScale,
      y: pointer.y - mousePointTo.y * newScale,
      scale: newScale,
    });
  };

  const handleDragStart = (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (tool === "hand" || (e.evt as MouseEvent).button === 1) {
      setIsDragging(true);
    }
  };

  const handleDragMove = (e: KonvaEventObject<DragEvent>) => {
    if (tool === "hand") {
      setCanvas({ x: e.target.x(), y: e.target.y() });
    }
  };

  const handleStageMouseDown = (e: KonvaEventObject<MouseEvent>) => {
    // clicked on empty area
    if (e.target === e.target.getStage()) {
      setSelectedCardId(null);
      setSelectedConnectionId(null);

      if (tool === "rect") {
        const pos = e.target.getPointerPosition();
        if (!pos) return;
        startDrawRect({
          x: (pos.x - canvas.x) / canvas.scale,
          y: (pos.y - canvas.y) / canvas.scale,
        });
      }
    }
  };

  const handleStageDblClick = (e: KonvaEventObject<MouseEvent>) => {
    if (e.target !== e.target.getStage()) return;
    const pos = e.target.getPointerPosition();
    if (!pos) return;
    const x = (pos.x - canvas.x) / canvas.scale - 200;
    const y = (pos.y - canvas.y) / canvas.scale - 150;
    onCreateCard?.({
      x,
      y,
      width: 400,
      height: 300,
    });
  };

  const handleStageMouseMove = () => {
    if (!stageRef.current) return;
    const pos = stageRef.current.getPointerPosition();
    if (!pos) return;

    if (isDrawingRect) {
      updateDrawRect({
        x: (pos.x - canvas.x) / canvas.scale,
        y: (pos.y - canvas.y) / canvas.scale,
      });
    }

    if (connectSource) {
      updateConnectLine({
        x: (pos.x - canvas.x) / canvas.scale,
        y: (pos.y - canvas.y) / canvas.scale,
      });
    }
  };

  const handleStageMouseUp = () => {
    if (isDrawingRect && drawStart && drawCurrent) {
      const width = Math.abs(drawCurrent.x - drawStart.x);
      const height = Math.abs(drawCurrent.y - drawStart.y);
      const x = Math.min(drawStart.x, drawCurrent.x);
      const y = Math.min(drawStart.y, drawCurrent.y);

      endDrawRect();

      if (width >= 50 && height >= 50) {
        onCreateCard?.({ x, y, width, height });
      }
    }

    if (connectSource && connectLine) {
      // Released on empty area -> create a new card and connect it.
      onCreateConnectedCard?.(connectSource, connectLine);
      endConnect();
    }
  };

  // Visible grid dots
  const dots = React.useMemo(() => {
    if (size.width === 0 || size.height === 0) return [];
    const left = -canvas.x / canvas.scale;
    const top = -canvas.y / canvas.scale;
    const right = left + size.width / canvas.scale;
    const bottom = top + size.height / canvas.scale;

    const startX = Math.floor(left / GRID_SPACING) * GRID_SPACING;
    const startY = Math.floor(top / GRID_SPACING) * GRID_SPACING;
    const endX = Math.ceil(right / GRID_SPACING) * GRID_SPACING;
    const endY = Math.ceil(bottom / GRID_SPACING) * GRID_SPACING;

    const result: { x: number; y: number }[] = [];
    for (let x = startX; x <= endX; x += GRID_SPACING) {
      for (let y = startY; y <= endY; y += GRID_SPACING) {
        result.push({ x, y });
      }
    }
    return result;
  }, [size, canvas.x, canvas.y, canvas.scale]);

  const drawRectData = React.useMemo(() => {
    if (!isDrawingRect || !drawStart || !drawCurrent) return null;
    const x = Math.min(drawStart.x, drawCurrent.x);
    const y = Math.min(drawStart.y, drawCurrent.y);
    const width = Math.abs(drawCurrent.x - drawStart.x);
    const height = Math.abs(drawCurrent.y - drawStart.y);
    if (width === 0 || height === 0) return null;
    return { x, y, width, height };
  }, [isDrawingRect, drawStart, drawCurrent]);

  const connectLineData = React.useMemo(() => {
    if (!connectSource || !connectLine) return null;
    const source = cards.find((c) => c.id === connectSource);
    if (!source) return null;
    const start = {
      x: source.x + source.width / 2,
      y: source.y + source.height / 2,
    };
    return { start, end: connectLine };
  }, [connectSource, connectLine, cards]);

  // Cursor based on tool
  const cursor =
    tool === "hand"
      ? "grab"
      : tool === "rect"
      ? "crosshair"
      : tool === "connect"
      ? "crosshair"
      : "default";

  if (size.width === 0 || size.height === 0) {
    return <div ref={containerRef} className="relative flex-1 overflow-hidden" />;
  }

  return (
    <div ref={containerRef} className="relative flex-1 overflow-hidden" style={{ cursor }}>
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        draggable={tool === "hand"}
        x={canvas.x}
        y={canvas.y}
        scaleX={canvas.scale}
        scaleY={canvas.scale}
        onWheel={handleWheel}
        onDragStart={handleDragStart}
        onDragMove={handleDragMove}
        onDragEnd={() => setIsDragging(false)}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onMouseLeave={handleStageMouseUp}
        onDblClick={handleStageDblClick}
      >
        <Layer>
          {/* Grid dots */}
          {dots.map((dot, i) => (
            <Circle
              key={i}
              x={dot.x}
              y={dot.y}
              radius={1.5 / canvas.scale}
              fill="#333333"
              listening={false}
            />
          ))}

          {/* Connections */}
          {connections.map((connection) => (
            <ConnectionArrow
              key={connection.id}
              connection={connection}
              cards={cards}
            />
          ))}

          {/* Temporary connection line while dragging */}
          {connectLineData && (
            <Arrow
              points={[
                connectLineData.start.x,
                connectLineData.start.y,
                connectLineData.end.x,
                connectLineData.end.y,
              ]}
              stroke="#3b82f6"
              strokeWidth={2 / canvas.scale}
              fill="#3b82f6"
              pointerLength={10 / canvas.scale}
              pointerWidth={8 / canvas.scale}
              dash={[6 / canvas.scale, 4 / canvas.scale]}
              listening={false}
            />
          )}

          {/* Cards */}
          {cards.map((card) => (
            <CanvasCard
              key={card.id}
              card={card}
              isSelected={card.id === selectedCardId}
            />
          ))}

          {/* Drawing rect preview */}
          {drawRectData && (
            <Rect
              x={drawRectData.x}
              y={drawRectData.y}
              width={drawRectData.width}
              height={drawRectData.height}
              fill="rgba(59, 130, 246, 0.15)"
              stroke="#3b82f6"
              strokeWidth={2 / canvas.scale}
              dash={[6 / canvas.scale, 4 / canvas.scale]}
              listening={false}
            />
          )}
        </Layer>
      </Stage>

      {/* Zoom indicator */}
      <div className="absolute bottom-4 left-4 rounded-md bg-card/90 border border-border px-3 py-1.5 text-xs text-muted-foreground backdrop-blur">
        {Math.round(canvas.scale * 100)}%
      </div>

      {/* Empty state */}
      {cards.length === 0 && <EmptyStateOverlay />}

      {/* HTML image overlays for completed image cards */}
      <ResultOverlay />

      {/* HTML video cover overlays for completed video cards */}
      <VideoResultOverlay />
    </div>
  );
}

function EmptyStateOverlay() {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="rounded-xl border border-dashed border-border bg-card/50 px-8 py-6 text-center backdrop-blur-sm">
        <p className="text-lg font-medium text-foreground">拖拽创建你的第一个生成区域</p>
        <p className="mt-2 text-sm text-muted-foreground">
          选择左侧框选工具（R），在画布上拖拽创建卡片
        </p>
      </div>
    </div>
  );
}
