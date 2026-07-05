import * as React from "react";
import {
  Save,
  FolderOpen,
  Plus,
  Download,
  KeyRound,
  Loader2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCanvasStore } from "@/store/canvasStore";
import { useToast } from "@/components/ui/toast";
import { ApiKeyDialog } from "./ApiKeyDialog";
import { ExportDialog } from "./ExportDialog";
import { createProject, updateProject } from "@/lib/api";
import type { Project } from "@/types";

interface TopBarProps {
  onNewProject: () => void;
  onLoadProject: (project: Project) => void;
  projects: Project[];
}

export function TopBar({ onNewProject, onLoadProject, projects }: TopBarProps) {
  const { project, setProject, canvas } = useCanvasStore();
  const { addToast } = useToast();
  const [name, setName] = React.useState(project?.name || "");
  const [isSaving, setIsSaving] = React.useState(false);
  const [savedIndicator, setSavedIndicator] = React.useState(false);

  React.useEffect(() => {
    setName(project?.name || "");
  }, [project?.name]);

  const handleNameChange = async (newName: string) => {
    setName(newName);
    if (!project || newName === project.name) return;
    try {
      const updated = await updateProject(project.id, { name: newName });
      setProject(updated);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "重命名失败", "error");
    }
  };

  const handleSave = async () => {
    if (!project) return;
    setIsSaving(true);
    try {
      await updateProject(project.id, {
        name,
        canvas_x: canvas.x,
        canvas_y: canvas.y,
        canvas_scale: canvas.scale,
      });
      setSavedIndicator(true);
      setTimeout(() => setSavedIndicator(false), 1500);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateProject = async () => {
    try {
      const newProject = await createProject("未命名项目");
      setProject(newProject);
      onNewProject();
      addToast("新项目已创建", "success");
    } catch (err) {
      addToast(err instanceof Error ? err.message : "创建失败", "error");
    }
  };

  return (
    <div className="flex h-14 items-center justify-between border-b border-border bg-card px-4">
      <div className="flex items-center gap-4">
        <h1 className="text-lg font-semibold tracking-tight">Agnes Canvas</h1>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCreateProject}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            新建
          </Button>

          {projects.length > 0 && (
            <div className="relative group">
              <Button variant="ghost" size="sm">
                <FolderOpen className="mr-1.5 h-4 w-4" />
                打开
              </Button>
              <div className="absolute left-0 top-full z-50 hidden w-56 rounded-md border border-border bg-card p-1 shadow-lg group-hover:block">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => onLoadProject(p)}
                    className={`w-full rounded-sm px-3 py-2 text-left text-sm hover:bg-accent ${
                      p.id === project?.id ? "bg-accent" : ""
                    }`}
                  >
                    <div className="truncate">{p.name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {p.hasApiKey ? "已配置 Key" : "未配置 Key"}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center px-8">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => handleNameChange(name)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              handleNameChange(name);
              e.currentTarget.blur();
            }
          }}
          className="h-8 max-w-md border-none bg-transparent text-center text-sm font-medium hover:bg-muted focus-visible:bg-muted focus-visible:ring-0"
          placeholder="项目名称"
        />
      </div>

      <div className="flex items-center gap-2">
        <ApiKeyDialog>
          <Button
            variant="ghost"
            size="sm"
            className={project?.hasApiKey ? "text-green-400" : ""}
          >
            <KeyRound className="mr-1.5 h-4 w-4" />
            {project?.hasApiKey ? "已设置 Key" : "设置 Key"}
          </Button>
        </ApiKeyDialog>

        <ExportDialog>
          <Button variant="ghost" size="sm">
            <Download className="mr-1.5 h-4 w-4" />
            导出
          </Button>
        </ExportDialog>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleSave}
          disabled={isSaving}
        >
          {isSaving ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : savedIndicator ? (
            <Check className="mr-1.5 h-4 w-4" />
          ) : (
            <Save className="mr-1.5 h-4 w-4" />
          )}
          保存
        </Button>
      </div>
    </div>
  );
}
