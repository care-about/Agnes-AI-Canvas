import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useCanvasStore } from "@/store/canvasStore";
import { useToast } from "@/components/ui/toast";
import { updateCard } from "@/lib/api";

export function PromptEditDialog() {
  const { project, editingCardId, setEditingCardId, cards, updateCard: updateStoreCard } =
    useCanvasStore();
  const { addToast } = useToast();

  const card = React.useMemo(
    () => cards.find((c) => c.id === editingCardId) || null,
    [cards, editingCardId]
  );

  const [prompt, setPrompt] = React.useState("");
  const [negativePrompt, setNegativePrompt] = React.useState("");

  React.useEffect(() => {
    if (card) {
      setPrompt(card.prompt);
      setNegativePrompt(card.negativePrompt);
    }
  }, [card]);

  const handleSave = async () => {
    if (!card || !project) return;
    const trimmedPrompt = prompt.trim();
    const trimmedNegative = negativePrompt.trim();
    try {
      updateStoreCard(card.id, { prompt: trimmedPrompt, negativePrompt: trimmedNegative });
      await updateCard(project.id, card.id, { prompt: trimmedPrompt, negativePrompt: trimmedNegative });
      setEditingCardId(null);
    } catch (err) {
      addToast(err instanceof Error ? err.message : "保存失败", "error");
    }
  };

  return (
    <Dialog
      open={!!editingCardId}
      onOpenChange={(open) => {
        if (!open) setEditingCardId(null);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>编辑 Prompt</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Prompt</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label>Negative Prompt</Label>
            <Textarea
              value={negativePrompt}
              onChange={(e) => setNegativePrompt(e.target.value)}
              rows={3}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={handleSave}>保存</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
