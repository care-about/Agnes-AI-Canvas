import { Arrow } from "react-konva";
import type { KonvaEventObject } from "konva/lib/Node";
import type { Connection, CanvasCard } from "@/types";
import { useCanvasStore } from "@/store/canvasStore";

interface ConnectionArrowProps {
  connection: Connection;
  cards: CanvasCard[];
}

export function ConnectionArrow({ connection, cards }: ConnectionArrowProps) {
  const { selectedConnectionId, setSelectedConnectionId, canvas } = useCanvasStore();

  const source = cards.find((c) => c.id === connection.sourceCardId);
  const target = cards.find((c) => c.id === connection.targetCardId);

  if (!source || !target) return null;

  const start = {
    x: source.x + source.width / 2,
    y: source.y + source.height / 2,
  };
  const end = {
    x: target.x + target.width / 2,
    y: target.y + target.height / 2,
  };

  const isSelected = selectedConnectionId === connection.id;

  return (
    <Arrow
      points={[start.x, start.y, end.x, end.y]}
      stroke={isSelected ? "#3b82f6" : "#737373"}
      strokeWidth={isSelected ? 3 / canvas.scale : 2 / canvas.scale}
      fill={isSelected ? "#3b82f6" : "#737373"}
      pointerLength={10 / canvas.scale}
      pointerWidth={8 / canvas.scale}
      listening={true}
      onClick={(e: KonvaEventObject<MouseEvent>) => {
        e.cancelBubble = true;
        setSelectedConnectionId(connection.id);
      }}
      onTap={(e: KonvaEventObject<MouseEvent>) => {
        e.cancelBubble = true;
        setSelectedConnectionId(connection.id);
      }}
    />
  );
}
