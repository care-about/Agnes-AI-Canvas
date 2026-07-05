import * as React from "react";
import { useCanvasStore } from "@/store/canvasStore";
import { TopBar } from "@/components/TopBar";
import { LeftToolbar } from "@/components/LeftToolbar";
import { CardList } from "@/components/CardList";
import { CanvasStage } from "@/components/CanvasStage";
import { RightPanel } from "@/components/RightPanel";
import { VideoPlayerModal } from "@/components/VideoPlayerModal";
import { PromptEditDialog } from "@/components/PromptEditDialog";
import { useToast, ToastProvider } from "@/components/ui/toast";
import { useCardPolling } from "@/hooks/useCardPolling";
import {
  getProjects,
  getProject,
  createProject,
  createCard,
  createConnection,
  deleteCard,
  deleteConnection,
  getConnections,
} from "@/lib/api";
import type { Project } from "@/types";

function AppContent() {
  const {
    project,
    setProject,
    setCards,
    addCard,
    setTool,
    setCanvas,
    setSelectedCardId,
    setConnections,
    addConnection,
    removeCard,
    removeConnection,
    undo,
    redo,
  } = useCanvasStore();
  const { addToast } = useToast();

  const [projects, setProjects] = React.useState<Project[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  // Load projects and init project
  React.useEffect(() => {
    const init = async () => {
      try {
        setIsLoading(true);
        const allProjects = await getProjects();
        setProjects(allProjects);

        if (allProjects.length > 0) {
          // Load the first project (prefer one with API key)
          const target =
            allProjects.find((p) => p.hasApiKey) || allProjects[0];
          await loadProject(target);
        } else {
          const newProject = await createProject("未命名项目");
          setProjects([newProject]);
          setProject(newProject);
          setCards([]);
        }
      } catch (err) {
        addToast(err instanceof Error ? err.message : "加载失败", "error");
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, []);

  const loadProject = async (p: Project) => {
    try {
      const [data, connections] = await Promise.all([
        getProject(p.id),
        getConnections(p.id),
      ]);
      setProject(data.project);
      setCards(data.cards);
      setConnections(connections);
      setCanvas({
        x: data.project.canvas.x,
        y: data.project.canvas.y,
        scale: data.project.canvas.scale,
      });
      setSelectedCardId(null);
      useCanvasStore.setState({
        selectedConnectionId: null,
        past: [],
        future: [],
      });
    } catch (err) {
      addToast(err instanceof Error ? err.message : "加载项目失败", "error");
    }
  };

  const handleCreateCard = async (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => {
    if (!project) return;
    try {
      const newCard = await createCard(project.id, {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        prompt: "",
        type: "image",
        params: { size: "1024x1024" },
      });
      addCard(newCard);
      setSelectedCardId(newCard.id);
      setTool("select");
    } catch (err) {
      addToast(err instanceof Error ? err.message : "创建卡片失败", "error");
    }
  };

  const handleCreateConnectedCard = async (
    sourceCardId: string,
    point: { x: number; y: number }
  ) => {
    if (!project) return;
    try {
      const width = 400;
      const height = 300;
      const newCard = await createCard(project.id, {
        x: Math.round(point.x - width / 2),
        y: Math.round(point.y - height / 2),
        width,
        height,
        prompt: "",
        type: "image",
        params: { size: "1024x1024" },
      });
      addCard(newCard);
      const conn = await createConnection(project.id, sourceCardId, newCard.id);
      addConnection(conn);
      setSelectedCardId(newCard.id);
      setTool("select");
    } catch (err) {
      addToast(err instanceof Error ? err.message : "创建连接卡片失败", "error");
    }
  };

  // Poll generating cards
  useCardPolling(project?.id || null);

  // Keyboard shortcuts: delete, undo, redo
  React.useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const { selectedCardId, selectedConnectionId, editingCardId } =
        useCanvasStore.getState();

      // Undo / Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }

      // Delete
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      if (editingCardId) return;

      if (selectedConnectionId && project) {
        try {
          await deleteConnection(project.id, selectedConnectionId);
          removeConnection(selectedConnectionId);
        } catch (err) {
          addToast(err instanceof Error ? err.message : "删除连接失败", "error");
        }
        return;
      }

      if (selectedCardId && project) {
        const card = useCanvasStore
          .getState()
          .cards.find((c) => c.id === selectedCardId);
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
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [project, addToast, undo, redo, removeCard, removeConnection]);

  const handleNewProject = () => {
    setCards([]);
    setCanvas({ x: 0, y: 0, scale: 1 });
    setSelectedCardId(null);
  };

  const handleLoadProject = async (p: Project) => {
    await loadProject(p);
  };

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-muted-foreground">加载中...</div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background">
      <TopBar
        projects={projects}
        onNewProject={handleNewProject}
        onLoadProject={handleLoadProject}
      />
      <div className="flex flex-1 overflow-hidden">
        <LeftToolbar />
        <CardList />
        <CanvasStage
          onCreateCard={handleCreateCard}
          onCreateConnectedCard={handleCreateConnectedCard}
        />
        <RightPanel />
      </div>
      <VideoPlayerModal />
      <PromptEditDialog />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
