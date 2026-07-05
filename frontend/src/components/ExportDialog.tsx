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
import { useToast } from "@/components/ui/toast";
import { useCanvasStore } from "@/store/canvasStore";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { Download } from "lucide-react";

export function ExportDialog({ children }: { children: React.ReactNode }) {
  const { project, cards } = useCanvasStore();
  const { addToast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);

  const completedAssets = React.useMemo(
    () =>
      cards.filter(
        (c) =>
          c.status === "completed" &&
          ((c.type === "image" && (c.resultUrl || c.resultB64)) ||
            (c.type === "video" && c.resultUrl))
      ),
    [cards]
  );

  const handleExport = async () => {
    if (completedAssets.length === 0) {
      addToast("没有可导出的已完成资源", "error");
      return;
    }
    if (!project) {
      addToast("项目信息缺失，无法导出", "error");
      return;
    }

    setIsExporting(true);
    try {
      const zip = new JSZip();
      for (let i = 0; i < completedAssets.length; i++) {
        const card = completedAssets[i];
        let blob: Blob;
        let ext: string;

        if (card.type === "image" && card.resultB64) {
          // Inline base64 result: decode directly in the browser.
          const base64 = card.resultB64.replace(/^data:[^;]+;base64,/, "");
          const byteChars = atob(base64);
          const byteNumbers = new Array(byteChars.length).fill(0).map((_, idx) => byteChars.charCodeAt(idx));
          const byteArray = new Uint8Array(byteNumbers);
          blob = new Blob([byteArray]);
          ext = blob.type.includes("png")
            ? "png"
            : blob.type.includes("webp")
            ? "webp"
            : "jpg";
        } else if (card.resultUrl) {
          // Agnes CDN assets are blocked by CORS for direct fetch.
          // Proxy through the backend to avoid cross-origin errors.
          const endpoint =
            card.type === "video" ? "download-video" : "download-image";
          const response = await fetch(`/api/projects/${project.id}/cards/${card.id}/${endpoint}`);
          if (!response.ok) {
            const text = await response.text();
            throw new Error(`下载失败: ${text}`);
          }
          blob = await response.blob();
          ext =
            card.type === "video"
              ? "mp4"
              : blob.type.includes("png")
              ? "png"
              : blob.type.includes("webp")
              ? "webp"
              : "jpg";
        } else {
          throw new Error("卡片没有可用的资源");
        }

        const safePrompt = (card.prompt || card.type).slice(0, 30).replace(/[^\w\u4e00-\u9fa5]/g, "_");
        zip.file(`${i + 1}_${safePrompt}.${ext}`, blob);
      }
      const content = await zip.generateAsync({ type: "blob" });
      saveAs(content, `agnes-export-${Date.now()}.zip`);
      addToast(`已导出 ${completedAssets.length} 个资源`, "success");
      setOpen(false);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "导出失败", "error");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="h-5 w-5" />
            导出资源
          </DialogTitle>
          <DialogDescription>
            将所有已完成的图片和视频打包为 ZIP 下载。
          </DialogDescription>
        </DialogHeader>

        <div className="py-4">
          <p className="text-sm text-muted-foreground">
            当前有 <span className="font-medium text-foreground">{completedAssets.length}</span> 个可导出的资源。
          </p>
        </div>

        <DialogFooter>
          <Button onClick={handleExport} disabled={isExporting || completedAssets.length === 0}>
            {isExporting ? "打包中..." : "导出 ZIP"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
