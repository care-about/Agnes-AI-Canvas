import { Router, Request, Response } from "express";
import { z } from "zod";
import { CardRow, ConnectionRow, queryAll, queryGet, queryRun } from "../db";
import { randomUUID } from "crypto";
import { AgnesClient, AgnesApiError } from "../agnes";
import { getProjectApiKey } from "./projects";
import { addVideoPollJob, removeVideoPollJob } from "../videoPoller";
import { NODE_ENV } from "../config";

const router = Router({ mergeParams: true });

interface CardRouteParams {
  projectId: string;
  cardId: string;
}

const cardParamsSchema = z.object({
  id: z.string().uuid().optional(),
  prompt: z.string().default(""),
  negativePrompt: z.string().default(""),
  type: z.enum(["image", "video"]).default("image"),
  x: z.number().default(0),
  y: z.number().default(0),
  width: z.number().default(512),
  height: z.number().default(512),
  params: z.record(z.unknown()).default({}),
  sortOrder: z.number().default(0),
});

const updateCardSchema = z.object({
  prompt: z.string().optional(),
  negativePrompt: z.string().optional(),
  type: z.enum(["image", "video"]).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  params: z.record(z.unknown()).optional(),
  sortOrder: z.number().optional(),
});

const generateSchema = z.object({
  size: z.string().optional(),
  frames: z.number().optional(),
  fps: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  imageDataUri: z.string().optional(),
  imageStrength: z.number().min(0).max(1).optional(),
  mode: z.enum(["keyframes"]).optional(),
  startImageDataUri: z.string().optional(),
  endImageDataUri: z.string().optional(),
});

function serializeCard(row: CardRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    prompt: row.prompt,
    negativePrompt: row.negative_prompt,
    type: row.type,
    status: row.status,
    progress: row.progress,
    resultUrl: row.result_url,
    resultB64: row.result_b64,
    coverUrl: row.cover_url,
    errorMessage: row.error_message,
    params: parseParams(row.params),
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseParams(params: string): Record<string, unknown> {
  try {
    return JSON.parse(params);
  } catch {
    return {};
  }
}

function updateCard(
  id: string,
  patch: Partial<Omit<CardRow, "params">> & { params?: Record<string, unknown> }
) {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (patch.prompt !== undefined) {
    fields.push("prompt = ?");
    values.push(patch.prompt);
  }
  if (patch.negative_prompt !== undefined) {
    fields.push("negative_prompt = ?");
    values.push(patch.negative_prompt);
  }
  if (patch.type !== undefined) {
    fields.push("type = ?");
    values.push(patch.type);
  }
  if (patch.x !== undefined) {
    fields.push("x = ?");
    values.push(patch.x);
  }
  if (patch.y !== undefined) {
    fields.push("y = ?");
    values.push(patch.y);
  }
  if (patch.width !== undefined) {
    fields.push("width = ?");
    values.push(patch.width);
  }
  if (patch.height !== undefined) {
    fields.push("height = ?");
    values.push(patch.height);
  }
  if (patch.status !== undefined) {
    fields.push("status = ?");
    values.push(patch.status);
  }
  if (patch.progress !== undefined) {
    fields.push("progress = ?");
    values.push(patch.progress);
  }
  if (patch.result_url !== undefined) {
    fields.push("result_url = ?");
    values.push(patch.result_url);
  }
  if (patch.result_b64 !== undefined) {
    fields.push("result_b64 = ?");
    values.push(patch.result_b64);
  }
  if (patch.cover_url !== undefined) {
    fields.push("cover_url = ?");
    values.push(patch.cover_url);
  }
  if (patch.error_message !== undefined) {
    fields.push("error_message = ?");
    values.push(patch.error_message);
  }
  if (patch.params !== undefined) {
    fields.push("params = ?");
    values.push(JSON.stringify(patch.params));
  }
  if (patch.sort_order !== undefined) {
    fields.push("sort_order = ?");
    values.push(patch.sort_order);
  }

  if (fields.length === 0) return;

  fields.push("updated_at = datetime('now')");
  values.push(id);
  queryRun(`UPDATE cards SET ${fields.join(", ")} WHERE id = ?`, values);
}

function getParams(req: Request): CardRouteParams {
  return req.params as unknown as CardRouteParams;
}

async function fetchImageAsBase64(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch reference image: ${response.status} ${response.statusText}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  return buffer.toString("base64");
}

function resolveIncomingImageDataUri(
  cardId: string,
  explicitImageDataUri?: string
): string | undefined {
  if (explicitImageDataUri) return explicitImageDataUri;

  const connection = queryGet<ConnectionRow>(
    `SELECT c.* FROM connections c
     JOIN cards src ON src.id = c.source_card_id
     WHERE c.target_card_id = ? AND src.status = 'completed' AND src.type = 'image'
     ORDER BY c.created_at LIMIT 1`,
    [cardId]
  );

  if (!connection) return undefined;

  const source = queryGet<CardRow>(`SELECT * FROM cards WHERE id = ?`, [
    connection.source_card_id,
  ]);
  if (!source?.result_url) return undefined;

  return source.result_url;
}

// GET /api/projects/:projectId/cards
router.get("/", (req, res) => {
  const { projectId } = getParams(req);
  const rows = queryAll<CardRow>(
    `SELECT * FROM cards WHERE project_id = ? ORDER BY sort_order, created_at`,
    [projectId]
  );
  res.json({ cards: rows.map(serializeCard) });
});

// DELETE /api/projects/:projectId/cards - clear all cards
router.delete("/", (req, res) => {
  const { projectId } = getParams(req);
  queryRun(`DELETE FROM cards WHERE project_id = ?`, [projectId]);
  res.status(204).send();
});

// POST /api/projects/:projectId/cards
router.post("/", (req, res) => {
  const { projectId } = getParams(req);
  const parsed = cardParamsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const id = parsed.data.id || randomUUID();
  queryRun(
    `INSERT INTO cards
     (id, project_id, prompt, negative_prompt, type, x, y, width, height, params, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      projectId,
      parsed.data.prompt,
      parsed.data.negativePrompt,
      parsed.data.type,
      parsed.data.x,
      parsed.data.y,
      parsed.data.width,
      parsed.data.height,
      JSON.stringify(parsed.data.params),
      parsed.data.sortOrder,
    ]
  );

  const row = queryGet<CardRow>(`SELECT * FROM cards WHERE id = ?`, [id])!;
  res.status(201).json({ card: serializeCard(row) });
});

// PUT /api/projects/:projectId/cards/:cardId
router.put("/:cardId", (req, res) => {
  const { projectId, cardId } = getParams(req);
  const parsed = updateCardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const existing = queryGet<CardRow>(
    `SELECT * FROM cards WHERE id = ? AND project_id = ?`,
    [cardId, projectId]
  );

  if (!existing) {
    res.status(404).json({ error: "Card not found." });
    return;
  }

  updateCard(cardId, {
    prompt: parsed.data.prompt,
    negative_prompt: parsed.data.negativePrompt,
    type: parsed.data.type,
    x: parsed.data.x,
    y: parsed.data.y,
    width: parsed.data.width,
    height: parsed.data.height,
    params: parsed.data.params,
    sort_order: parsed.data.sortOrder,
  });

  const row = queryGet<CardRow>(`SELECT * FROM cards WHERE id = ?`, [cardId])!;
  res.json({ card: serializeCard(row) });
});

// DELETE /api/projects/:projectId/cards/:cardId
router.delete("/:cardId", (req, res) => {
  const { projectId, cardId } = getParams(req);
  const info = queryRun(
    `DELETE FROM cards WHERE id = ? AND project_id = ?`,
    [cardId, projectId]
  );

  if (info.changes === 0) {
    res.status(404).json({ error: "Card not found." });
    return;
  }

  res.status(204).send();
});

// GET /api/projects/:projectId/cards/:cardId/status
router.get("/:cardId/status", (req, res) => {
  const { projectId, cardId } = getParams(req);
  const row = queryGet<CardRow>(
    `SELECT * FROM cards WHERE id = ? AND project_id = ?`,
    [cardId, projectId]
  );

  if (!row) {
    res.status(404).json({ error: "Card not found." });
    return;
  }

  res.json({ card: serializeCard(row) });
});

// GET /api/projects/:projectId/cards/:cardId/download-image
router.get("/:cardId/download-image", async (req: Request, res: Response) => {
  const { projectId, cardId } = getParams(req);
  const row = queryGet<CardRow>(
    `SELECT * FROM cards WHERE id = ? AND project_id = ?`,
    [cardId, projectId]
  );

  if (!row) {
    res.status(404).json({ error: "Card not found." });
    return;
  }

  if (row.status !== "completed" || row.type !== "image" || !row.result_url) {
    res.status(400).json({ error: "Card has no downloadable image." });
    return;
  }

  try {
    const response = await fetch(row.result_url);
    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get("content-type") || "image/png";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${cardId}.png"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Download failed." });
  }
});

// GET /api/projects/:projectId/cards/:cardId/download-video
router.get("/:cardId/download-video", async (req: Request, res: Response) => {
  const { projectId, cardId } = getParams(req);
  const row = queryGet<CardRow>(
    `SELECT * FROM cards WHERE id = ? AND project_id = ?`,
    [cardId, projectId]
  );

  if (!row) {
    res.status(404).json({ error: "Card not found." });
    return;
  }

  if (row.status !== "completed" || row.type !== "video" || !row.result_url) {
    res.status(400).json({ error: "Card has no downloadable video." });
    return;
  }

  try {
    const response = await fetch(row.result_url);
    if (!response.ok) {
      throw new Error(`Failed to fetch video: ${response.status} ${response.statusText}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get("content-type") || "video/mp4";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${cardId}.mp4"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Download failed." });
  }
});

// POST /api/projects/:projectId/cards/:cardId/generate
router.post("/:cardId/generate", async (req: Request, res: Response) => {
  const { projectId, cardId } = getParams(req);
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const apiKey = getProjectApiKey(projectId);
  if (!apiKey) {
    res.status(400).json({ error: "Agnes API key is not configured for this project." });
    return;
  }

  const card = queryGet<CardRow>(
    `SELECT * FROM cards WHERE id = ? AND project_id = ?`,
    [cardId, projectId]
  );

  if (!card) {
    res.status(404).json({ error: "Card not found." });
    return;
  }

  // Rate-limit cooldown: if the last attempt failed due to Agnes rate limiting,
  // reject rapid retries to avoid burning quota and confusing errors.
  if (card.status === "failed" && card.error_message) {
    const isRateLimit =
      card.error_message.toLowerCase().includes("rate limit") ||
      card.error_message.toLowerCase().includes("too many requests") ||
      card.error_message.toLowerCase().includes("429");
    if (isRateLimit) {
      const updatedAt = new Date(card.updated_at).getTime();
      const cooldownMs = card.type === "video" ? 60 * 1000 : 30 * 1000;
      const remaining = cooldownMs - (Date.now() - updatedAt);
      if (remaining > 0) {
        res.status(429).json({
          error: `Agnes API 速率限制，请 ${Math.ceil(remaining / 1000)} 秒后再试。`,
          retryAfterMs: remaining,
        });
        return;
      }
    }
  }

  if (card.status === "generating") {
    // Allow retry if the card has been stuck in generating for more than 5 minutes.
    const updatedAt = new Date(card.updated_at).getTime();
    const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
    if (updatedAt > fiveMinutesAgo) {
      res.status(409).json({ error: "Card is already generating." });
      return;
    }
    // Remove any stale poll job and reset the card.
    removeVideoPollJob(cardId);
  }

  const client = new AgnesClient(apiKey);

  if (!card.prompt.trim()) {
    res.status(400).json({ error: "Prompt is required." });
    return;
  }

  try {
    if (card.type === "image") {
      updateCard(cardId, {
        status: "generating",
        progress: 10,
        result_url: null,
        result_b64: null,
        error_message: null,
      });

      // Agnes Image 2.1 Flash accepts public HTTPS URLs and Data URI Base64
      // directly inside extra_body.image[]. Keep URLs as-is to avoid mime/type
      // issues from base64 conversion.
      const imageValue = resolveIncomingImageDataUri(cardId, parsed.data.imageDataUri);

      if (NODE_ENV === "development" && imageValue) {
        console.log("Image generation reference image:", {
          length: imageValue.length,
          preview: imageValue.slice(0, 50),
        });
      }

      const imageExtra: Record<string, unknown> = {};
      if (imageValue) {
        imageExtra.image = imageValue;
        if (parsed.data.imageStrength !== undefined) {
          imageExtra.strength = parsed.data.imageStrength;
        }
      }

      const result = await client.generateImage({
        prompt: card.prompt,
        negative_prompt: card.negative_prompt,
        size: parsed.data.size || "1024x1024",
        response_format: "url",
        extra_body: imageExtra,
      });

      updateCard(cardId, {
        status: "completed",
        progress: 100,
        result_url: result.url || null,
        result_b64: result.b64_json || null,
      });

      const updated = queryGet<CardRow>(`SELECT * FROM cards WHERE id = ?`, [cardId])!;
      res.json({ card: serializeCard(updated) });
      return;
    }

    // Video generation
    updateCard(cardId, {
      status: "generating",
      progress: 5,
      result_url: null,
      result_b64: null,
      error_message: null,
    });

    let imageValue = resolveIncomingImageDataUri(cardId, parsed.data.imageDataUri);
    if (imageValue && imageValue.startsWith("http")) {
      imageValue = await fetchImageAsBase64(imageValue);
    }

    if (NODE_ENV === "development" && imageValue) {
      console.log("Video generation reference image:", {
        length: imageValue.length,
        preview: imageValue.slice(0, 20),
      });
    }

    const extraBody: Record<string, unknown> = {};

    if (parsed.data.mode === "keyframes") {
      const keyframeImages: string[] = [];

      const pushKeyframe = async (value?: string) => {
        if (!value) return;
        if (value.startsWith("http")) {
          keyframeImages.push(await fetchImageAsBase64(value));
        } else {
          keyframeImages.push(value);
        }
      };

      await pushKeyframe(parsed.data.startImageDataUri);
      await pushKeyframe(parsed.data.endImageDataUri);

      if (keyframeImages.length === 0) {
        res.status(400).json({
          error: "关键帧模式至少需要上传起始关键帧。",
        });
        return;
      }

      if (keyframeImages.length >= 2) {
        // True keyframe transition: start frame → end frame.
        extraBody.image = keyframeImages;
        extraBody.mode = "keyframes";
      } else {
        // Only the start frame was provided. Fall back to image-to-video
        // so the result is dynamic rather than a static keyframe loop.
        extraBody.image = keyframeImages[0];
      }
    } else if (imageValue) {
      extraBody.image = imageValue;
    }

    const videoResp = await client.generateVideo({
      prompt: card.prompt,
      negative_prompt: card.negative_prompt,
      // Agnes Video V2.0 expects `num_frames` and `frame_rate` (not `frames`/`fps`).
      num_frames: parsed.data.frames ?? 121,
      width: parsed.data.width ?? 1152,
      height: parsed.data.height ?? 768,
      frame_rate: parsed.data.fps ?? 24,
      extra_body: extraBody,
    });

    // Store video_id in params for tracking.
    const currentParams = parseParams(card.params);
    updateCard(cardId, {
      progress: 15,
      params: { ...currentParams, videoId: videoResp.video_id },
    });

    // Start background polling via global queue.
    addVideoPollJob(projectId, cardId, videoResp.video_id, apiKey);

    const updated = queryGet<CardRow>(`SELECT * FROM cards WHERE id = ?`, [cardId])!;
    res.json({ card: serializeCard(updated), videoId: videoResp.video_id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Generation failed.";
    console.error(`Generate failed for card ${cardId}:`, {
      type: card.type,
      message,
      stack: err instanceof Error ? err.stack : undefined,
    });
    updateCard(cardId, {
      status: "failed",
      progress: 0,
      error_message: message,
    });

    if (err instanceof AgnesApiError && err.statusCode === 429) {
      res.status(429).json({ error: "Agnes API quota exceeded.", detail: message });
      return;
    }

    res.status(500).json({ error: message });
  }
});

export default router;
