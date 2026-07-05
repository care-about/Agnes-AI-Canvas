import { create } from "zustand";
import type {
  CanvasCard,
  CanvasState,
  Connection,
  Project,
  Tool,
  CardType,
} from "@/types";

export interface CanvasStore {
  // Project
  project: Project | null;
  cards: CanvasCard[];
  isLoading: boolean;
  error: string | null;
  setProject: (project: Project | null) => void;
  setCards: (cards: CanvasCard[]) => void;
  addCard: (card: CanvasCard) => void;
  updateCard: (cardId: string, patch: Partial<CanvasCard>) => void;
  _updateCard: (cardId: string, patch: Partial<CanvasCard>) => void;
  removeCard: (cardId: string) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;

  // Canvas view
  canvas: CanvasState;
  setCanvas: (canvas: Partial<CanvasState>) => void;
  resetCanvas: () => void;

  // Tool
  tool: Tool;
  setTool: (tool: Tool) => void;

  // Selection
  selectedCardId: string | null;
  setSelectedCardId: (id: string | null) => void;

  selectedConnectionId: string | null;
  setSelectedConnectionId: (id: string | null) => void;

  // Drag/resize state
  isDragging: boolean;
  isResizing: boolean;
  setIsDragging: (value: boolean) => void;
  setIsResizing: (value: boolean) => void;

  // Drawing new rect
  isDrawingRect: boolean;
  drawStart: { x: number; y: number } | null;
  drawCurrent: { x: number; y: number } | null;
  startDrawRect: (point: { x: number; y: number }) => void;
  updateDrawRect: (point: { x: number; y: number }) => void;
  endDrawRect: () => void;

  // Drawing connection
  connectSource: string | null;
  connectLine: { x: number; y: number } | null;
  startConnect: (cardId: string, point: { x: number; y: number }) => void;
  updateConnectLine: (point: { x: number; y: number }) => void;
  endConnect: (targetCardId?: string) => void;

  // UI
  showCardList: boolean;
  setShowCardList: (show: boolean) => void;

  // Editing prompt inline
  editingCardId: string | null;
  setEditingCardId: (id: string | null) => void;

  // Video modal
  videoCardId: string | null;
  setVideoCardId: (id: string | null) => void;

  // Connections
  connections: Connection[];
  setConnections: (connections: Connection[]) => void;
  addConnection: (connection: Connection) => void;
  removeConnection: (connectionId: string) => void;

  // Undo/redo
  past: CanvasCard[][];
  future: CanvasCard[][];
  recordHistory: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

const defaultCanvas: CanvasState = {
  x: 0,
  y: 0,
  scale: 1,
};

function cloneCards(cards: CanvasCard[]): CanvasCard[] {
  return JSON.parse(JSON.stringify(cards));
}

export const useCanvasStore = create<CanvasStore>((set, get) => ({
  project: null,
  cards: [],
  isLoading: false,
  error: null,
  setProject: (project) => set({ project }),
  setCards: (cards) => set({ cards }),
  addCard: (card) => {
    get().recordHistory();
    set((state) => ({ cards: [...state.cards, card] }));
  },
  updateCard: (cardId, patch) => {
    get().recordHistory();
    set((state) => ({
      cards: state.cards.map((c) =>
        c.id === cardId ? { ...c, ...patch } : c
      ),
    }));
  },
  _updateCard: (cardId, patch) =>
    set((state) => ({
      cards: state.cards.map((c) =>
        c.id === cardId ? { ...c, ...patch } : c
      ),
    })),
  removeCard: (cardId) => {
    get().recordHistory();
    set((state) => ({
      cards: state.cards.filter((c) => c.id !== cardId),
      selectedCardId:
        state.selectedCardId === cardId ? null : state.selectedCardId,
      connections: state.connections.filter(
        (c) => c.sourceCardId !== cardId && c.targetCardId !== cardId
      ),
    }));
  },
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),

  canvas: { ...defaultCanvas },
  setCanvas: (canvas) =>
    set((state) => ({ canvas: { ...state.canvas, ...canvas } })),
  resetCanvas: () => set({ canvas: { ...defaultCanvas } }),

  tool: "select",
  setTool: (tool) => set({ tool }),

  selectedCardId: null,
  setSelectedCardId: (id) => set({ selectedCardId: id }),

  selectedConnectionId: null,
  setSelectedConnectionId: (id) => set({ selectedConnectionId: id }),

  isDragging: false,
  isResizing: false,
  setIsDragging: (isDragging) => set({ isDragging }),
  setIsResizing: (isResizing) => set({ isResizing }),

  isDrawingRect: false,
  drawStart: null,
  drawCurrent: null,
  startDrawRect: (point) =>
    set({ isDrawingRect: true, drawStart: point, drawCurrent: point }),
  updateDrawRect: (point) => set({ drawCurrent: point }),
  endDrawRect: () =>
    set({ isDrawingRect: false, drawStart: null, drawCurrent: null }),

  connectSource: null,
  connectLine: null,
  startConnect: (cardId, point) =>
    set({ connectSource: cardId, connectLine: point }),
  updateConnectLine: (point) => set({ connectLine: point }),
  endConnect: () =>
    set({ connectSource: null, connectLine: null }),

  showCardList: true,
  setShowCardList: (showCardList) => set({ showCardList }),

  editingCardId: null,
  setEditingCardId: (editingCardId) => set({ editingCardId }),

  videoCardId: null,
  setVideoCardId: (videoCardId) => set({ videoCardId }),

  connections: [],
  setConnections: (connections) => set({ connections }),
  addConnection: (connection) =>
    set((state) => ({ connections: [...state.connections, connection] })),
  removeConnection: (connectionId) =>
    set((state) => ({
      connections: state.connections.filter((c) => c.id !== connectionId),
      selectedConnectionId:
        state.selectedConnectionId === connectionId
          ? null
          : state.selectedConnectionId,
    })),

  past: [],
  future: [],
  recordHistory: () =>
    set((state) => ({
      past: [...state.past, cloneCards(state.cards)],
      future: [],
    })),
  undo: () => {
    const { past, cards, future, connections } = get();
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    const cardIds = new Set(previous.map((c) => c.id));
    set({
      cards: previous,
      past: past.slice(0, -1),
      future: [cloneCards(cards), ...future],
      connections: connections.filter(
        (c) => cardIds.has(c.sourceCardId) && cardIds.has(c.targetCardId)
      ),
      selectedCardId: null,
      selectedConnectionId: null,
    });
  },
  redo: () => {
    const { past, cards, future, connections } = get();
    if (future.length === 0) return;
    const next = future[0];
    const cardIds = new Set(next.map((c) => c.id));
    set({
      cards: next,
      past: [...past, cloneCards(cards)],
      future: future.slice(1),
      connections: connections.filter(
        (c) => cardIds.has(c.sourceCardId) && cardIds.has(c.targetCardId)
      ),
      selectedCardId: null,
      selectedConnectionId: null,
    });
  },
  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,
}));

export function getDefaultCardParams(type: CardType) {
  if (type === "image") {
    return {
      size: "1024x1024",
    };
  }
  return {
    frames: 121,
    width: 1152,
    height: 768,
    fps: 24,
  };
}
