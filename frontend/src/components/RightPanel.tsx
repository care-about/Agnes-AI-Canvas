import * as React from "react";
import { Wand2, RefreshCw, Upload, X, ImageIcon, Film } from "lucide-react";
import { useCanvasStore } from "@/store/canvasStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { useToast } from "@/components/ui/toast";
import { updateCard, generateCard, uploadFile } from "@/lib/api";
import type { CanvasCard, CardType, CardParams } from "@/types";

const imageSizes = [
  { value: "1024x1024", label: "1024 × 1024" },
  { value: "1024x768", label: "1024 × 768" },
  { value: "768x1024", label: "768 × 1024" },
  { value: "1344x768", label: "1344 × 768" },
];

export function RightPanel() {
  const { project, selectedCardId, cards, connections, updateCard: updateStoreCard, _updateCard } = useCanvasStore();
  const { addToast } = useToast();
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [cooldownUntil, setCooldownUntil] = React.useState<number | null>(null);

  const remainingCooldown = React.useMemo(() => {
    if (!cooldownUntil) return 0;
    return Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
  }, [cooldownUntil]);

  React.useEffect(() => {
    if (!cooldownUntil || cooldownUntil <= Date.now()) return;
    const timer = setInterval(() => {
      if (Date.now() >= cooldownUntil) {
        setCooldownUntil(null);
        clearInterval(timer);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  const card = React.useMemo(
    () => cards.find((c) => c.id === selectedCardId) || null,
    [cards, selectedCardId]
  );

  if (!card || !project) {
    return (
      <div className="flex h-full w-72 flex-col border-l border-border bg-card p-4">
        <p className="text-sm text-muted-foreground text-center mt-10">
          选中画布上的卡片以编辑属性
        </p>
      </div>
    );
  }

  const handleUpdate = async (patch: Partial<CanvasCard>) => {
    const sanitized: Partial<CanvasCard> = { ...patch };
    if (typeof sanitized.prompt === "string") {
      sanitized.prompt = sanitized.prompt.trim();
    }
    if (typeof sanitized.negativePrompt === "string") {
      sanitized.negativePrompt = sanitized.negativePrompt.trim();
    }
    updateStoreCard(card.id, sanitized);
    try {
      await updateCard(project.id, card.id, sanitized);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "更新失败", "error");
    }
  };

  const handleTypeChange = (type: CardType) => {
    const newParams: CardParams =
      type === "image"
        ? { size: "1024x1024" }
        : { frames: 121, width: 1152, height: 768, fps: 24 };
    handleUpdate({ type, params: newParams });
  };

  const handleParamChange = (key: keyof CardParams, value: unknown) => {
    handleUpdate({ params: { ...card.params, [key]: value } });
  };

  const handleUpload = async (
    field: "imageDataUri" | "startImageDataUri" | "endImageDataUri",
    file: File
  ) => {
    try {
      const uploaded = await uploadFile(file);
      handleParamChange(field, uploaded.dataUri);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "上传失败", "error");
    }
  };

  const handleGenerate = async () => {
    if (!project.hasApiKey) {
      addToast("请先在顶部栏设置 Agnes API Key", "error");
      return;
    }
    if (!card.prompt.trim()) {
      addToast("请先输入 Prompt 再生成", "error");
      return;
    }
    setIsGenerating(true);
    // Show immediate generating feedback in the UI.
    _updateCard(card.id, { status: "generating", progress: 10 });
    try {
      const params: Record<string, unknown> = {};

      // Resolve reference image: manual upload > connected source card result.
      let imageDataUri = card.params.imageDataUri;
      if (!imageDataUri) {
        const incoming = connections.find((c) => c.targetCardId === card.id);
        if (incoming) {
          const source = cards.find(
            (c) => c.id === incoming.sourceCardId && c.status === "completed" && c.type === "image"
          );
          if (source?.resultUrl) {
            imageDataUri = source.resultUrl;
          }
        }
      }

      if (card.type === "image") {
        params.size = card.params.size || "1024x1024";
        if (imageDataUri) params.imageDataUri = imageDataUri;
        if (card.params.imageStrength !== undefined) {
          params.imageStrength = card.params.imageStrength;
        }
      } else {
        params.frames = card.params.frames || 121;
        params.width = card.params.width || 1152;
        params.height = card.params.height || 768;
        params.fps = card.params.fps || 24;
        if (imageDataUri) params.imageDataUri = imageDataUri;
        if (card.params.mode === "keyframes") {
          params.mode = "keyframes";
          if (card.params.startImageDataUri) params.startImageDataUri = card.params.startImageDataUri;
          if (card.params.endImageDataUri) params.endImageDataUri = card.params.endImageDataUri;
        }
      }
      const updatedCard = await generateCard(project.id, card.id, params);
      _updateCard(card.id, updatedCard);
      addToast("生成任务已提交", "success");
    } catch (err) {
      _updateCard(card.id, { status: "failed", progress: 0 });
      const message = err instanceof Error ? err.message : "生成失败";
      addToast(message, "error");

      // If Agnes rate-limited us, enforce a client-side cooldown to prevent
      // spamming the API and hitting repeated errors.
      if (message.includes("429") || message.includes("rate limit") || message.includes("Too Many Requests")) {
        const cooldownMs = card.type === "video" ? 60_000 : 30_000;
        setCooldownUntil(Date.now() + cooldownMs);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const isVideo = card.type === "video";

  return (
    <div className="flex h-full w-80 flex-col border-l border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h3 className="text-sm font-medium">属性面板</h3>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-5">
        {/* Type switch */}
        <div className="flex rounded-lg bg-muted p-1">
          <button
            onClick={() => handleTypeChange("image")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-sm font-medium transition-colors ${
              !isVideo ? "bg-background text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ImageIcon className="h-4 w-4" />
            图片
          </button>
          <button
            onClick={() => handleTypeChange("video")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-sm font-medium transition-colors ${
              isVideo ? "bg-background text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Film className="h-4 w-4" />
            视频
          </button>
        </div>

        {/* Prompt */}
        <div className="space-y-2">
          <Label>Prompt</Label>
          <Textarea
            value={card.prompt}
            onChange={(e) => handleUpdate({ prompt: e.target.value })}
            placeholder="描述你想要生成的内容..."
            rows={4}
          />
        </div>

        {/* Negative Prompt */}
        <div className="space-y-2">
          <Label>Negative Prompt</Label>
          <Textarea
            value={card.negativePrompt}
            onChange={(e) => handleUpdate({ negativePrompt: e.target.value })}
            placeholder="不希望出现的内容..."
            rows={3}
          />
        </div>

        <Separator />

        {/* Image params */}
        {!isVideo && (
          <>
            <div className="space-y-2">
              <Label>尺寸</Label>
              <Select
                value={card.params.size || "1024x1024"}
                onValueChange={(v) => handleParamChange("size", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {imageSizes.map((size) => (
                    <SelectItem key={size.value} value={size.value}>
                      {size.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>参考图强度</Label>
                <span className="text-xs text-muted-foreground">
                  {card.params.imageStrength ?? 0.5}
                </span>
              </div>
              <Slider
                value={[card.params.imageStrength ?? 0.5]}
                min={0}
                max={1}
                step={0.05}
                onValueChange={(v) => handleParamChange("imageStrength", v[0])}
              />
            </div>
          </>
        )}

        {/* Video params */}
        {isVideo && (
          <>
            <div className="space-y-2">
              <Label>时长</Label>
              <Select
                value={String(card.params.frames || 121)}
                onValueChange={(v) => handleParamChange("frames", Number(v))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="121">5 秒 (121 帧)</SelectItem>
                  <SelectItem value="241">10 秒 (241 帧)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">宽</Label>
                <Input value={card.params.width || 1152} disabled />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">高</Label>
                <Input value={card.params.height || 768} disabled />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">帧率</Label>
              <Input value={card.params.fps || 24} disabled />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="keyframes"
                checked={card.params.mode === "keyframes"}
                onChange={(e) =>
                  handleParamChange("mode", e.target.checked ? "keyframes" : undefined)
                }
                className="h-4 w-4 rounded border-border bg-card"
              />
              <Label htmlFor="keyframes" className="text-sm cursor-pointer">
                关键帧模式（上传起始图+结束图）
              </Label>
            </div>
          </>
        )}

        <Separator />

        {/* Reference image */}
        <div className="space-y-2">
          <Label>参考图（{isVideo ? "图生视频" : "图生图"}）</Label>
          <ImageUploader
            value={card.params.imageDataUri}
            onUpload={(file) => handleUpload("imageDataUri", file)}
            onClear={() => handleParamChange("imageDataUri", undefined)}
          />
        </div>

        {/* Keyframe images */}
        {isVideo && card.params.mode === "keyframes" && (
          <>
            <div className="space-y-2">
              <Label>起始关键帧</Label>
              <ImageUploader
                value={card.params.startImageDataUri}
                onUpload={(file) => handleUpload("startImageDataUri", file)}
                onClear={() => handleParamChange("startImageDataUri", undefined)}
              />
            </div>
            <div className="space-y-2">
              <Label>结束关键帧（可选）</Label>
              <ImageUploader
                value={card.params.endImageDataUri}
                onUpload={(file) => handleUpload("endImageDataUri", file)}
                onClear={() => handleParamChange("endImageDataUri", undefined)}
              />
            </div>
          </>
        )}

        {/* Error message */}
        {card.errorMessage && (
          <div className="rounded-md bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-400">
            {card.errorMessage}
          </div>
        )}
      </div>

      {/* Generate buttons */}
      <div className="border-t border-border p-4 space-y-2">
        <Button
          onClick={handleGenerate}
          disabled={isGenerating || card.status === "generating" || remainingCooldown > 0}
          className="w-full"
        >
          {isGenerating || card.status === "generating" ? (
            <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
          ) : remainingCooldown > 0 ? (
            <RefreshCw className="mr-2 h-4 w-4" />
          ) : (
            <Wand2 className="mr-2 h-4 w-4" />
          )}
          {remainingCooldown > 0
            ? `冷却中 ${remainingCooldown}s`
            : card.status === "completed"
            ? "重新生成"
            : "生成"}
        </Button>
      </div>
    </div>
  );
}

function ImageUploader({
  value,
  onUpload,
  onClear,
}: {
  value?: string;
  onUpload: (file: File) => void;
  onClear: () => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);

  return (
    <div className="rounded-md border border-border bg-background p-2">
      {value ? (
        <div className="relative">
          <img
            src={value}
            alt="Reference"
            className="h-24 w-full rounded object-contain bg-muted"
          />
          <button
            onClick={onClear}
            className="absolute -right-1 -top-1 rounded-full bg-card p-1 text-muted-foreground hover:text-foreground border border-border"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <button
          onClick={() => inputRef.current?.click()}
          className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded text-xs text-muted-foreground transition-colors hover:bg-muted"
        >
          <Upload className="h-5 w-5" />
          点击上传图片
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUpload(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
