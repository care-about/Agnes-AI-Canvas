import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { setProjectApiKey, deleteProjectApiKey } from "@/lib/api";
import { useCanvasStore } from "@/store/canvasStore";
import { KeyRound, Trash2 } from "lucide-react";

export function ApiKeyDialog({ children }: { children: React.ReactNode }) {
  const { project, setProject } = useCanvasStore();
  const { addToast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [apiKey, setApiKey] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  if (!project) return null;

  const handleSave = async () => {
    if (!apiKey.trim()) {
      addToast("请输入 API Key", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      await setProjectApiKey(project.id, apiKey.trim());
      setProject({ ...project, hasApiKey: true });
      addToast("API Key 已安全保存", "success");
      setApiKey("");
      setOpen(false);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteProjectApiKey(project.id);
      setProject({ ...project, hasApiKey: false });
      addToast("API Key 已删除", "success");
      setOpen(false);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "删除失败", "error");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />
            Agnes API Key
          </DialogTitle>
          <DialogDescription>
            Key 会在后端加密存储，不会暴露给前端。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="api-key">API Key</Label>
            <Input
              id="api-key"
              type="password"
              placeholder="sk-..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>

          {project.hasApiKey && (
            <div className="rounded-md bg-green-500/10 border border-green-500/20 p-3 text-sm text-green-400">
              当前项目已配置 API Key
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          {project.hasApiKey && (
            <Button variant="destructive" onClick={handleDelete}>
              <Trash2 className="mr-2 h-4 w-4" />
              删除
            </Button>
          )}
          <Button onClick={handleSave} disabled={isSubmitting}>
            {isSubmitting ? "保存中..." : "保存"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
