import { Router } from "express";
import { z } from "zod";
import { ProjectRow, CardRow, queryAll, queryGet, queryRun } from "../db";
import { randomUUID } from "crypto";
import { encryptApiKey, decryptApiKey } from "../config";

const router = Router();

const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  canvas_x: z.number().optional(),
  canvas_y: z.number().optional(),
  canvas_scale: z.number().min(0.1).max(5).optional(),
});

function serializeProject(row: ProjectRow) {
  return {
    id: row.id,
    name: row.name,
    hasApiKey: !!row.api_key_encrypted,
    canvas: {
      x: row.canvas_x,
      y: row.canvas_y,
      scale: row.canvas_scale,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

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

// GET /api/projects
router.get("/", (_req, res) => {
  const rows = queryAll<ProjectRow>(
    `SELECT id, name, api_key_encrypted, canvas_x, canvas_y, canvas_scale, created_at, updated_at
     FROM projects ORDER BY updated_at DESC`
  );
  res.json({ projects: rows.map(serializeProject) });
});

// POST /api/projects
router.post("/", (req, res) => {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const id = randomUUID();
  queryRun(`INSERT INTO projects (id, name) VALUES (?, ?)`, [id, parsed.data.name]);

  const row = queryGet<ProjectRow>(`SELECT * FROM projects WHERE id = ?`, [id])!;
  res.status(201).json({ project: serializeProject(row) });
});

// GET /api/projects/:id
router.get("/:id", (req, res) => {
  const project = queryGet<ProjectRow>(
    `SELECT * FROM projects WHERE id = ?`,
    [req.params.id]
  );

  if (!project) {
    res.status(404).json({ error: "Project not found." });
    return;
  }

  const cards = queryAll<CardRow>(
    `SELECT * FROM cards WHERE project_id = ? ORDER BY sort_order, created_at`,
    [req.params.id]
  );

  res.json({
    project: serializeProject(project),
    cards: cards.map(serializeCard),
  });
});

// PUT /api/projects/:id
router.put("/:id", (req, res) => {
  const parsed = updateProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const project = queryGet<ProjectRow>(
    `SELECT * FROM projects WHERE id = ?`,
    [req.params.id]
  );

  if (!project) {
    res.status(404).json({ error: "Project not found." });
    return;
  }

  const fields: string[] = [];
  const values: unknown[] = [];

  if (parsed.data.name !== undefined) {
    fields.push("name = ?");
    values.push(parsed.data.name);
  }
  if (parsed.data.canvas_x !== undefined) {
    fields.push("canvas_x = ?");
    values.push(parsed.data.canvas_x);
  }
  if (parsed.data.canvas_y !== undefined) {
    fields.push("canvas_y = ?");
    values.push(parsed.data.canvas_y);
  }
  if (parsed.data.canvas_scale !== undefined) {
    fields.push("canvas_scale = ?");
    values.push(parsed.data.canvas_scale);
  }

  if (fields.length > 0) {
    fields.push("updated_at = datetime('now')");
    values.push(req.params.id);
    queryRun(`UPDATE projects SET ${fields.join(", ")} WHERE id = ?`, values);
  }

  const row = queryGet<ProjectRow>(`SELECT * FROM projects WHERE id = ?`, [req.params.id])!;
  res.json({ project: serializeProject(row) });
});

// DELETE /api/projects/:id
router.delete("/:id", (req, res) => {
  const info = queryRun(`DELETE FROM projects WHERE id = ?`, [req.params.id]);
  if (info.changes === 0) {
    res.status(404).json({ error: "Project not found." });
    return;
  }
  res.status(204).send();
});

// PUT /api/projects/:id/api-key
router.put("/:id/api-key", (req, res) => {
  const schema = z.object({ apiKey: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const encrypted = encryptApiKey(parsed.data.apiKey);
  const info = queryRun(
    `UPDATE projects SET api_key_encrypted = ?, updated_at = datetime('now') WHERE id = ?`,
    [encrypted, req.params.id]
  );

  if (info.changes === 0) {
    res.status(404).json({ error: "Project not found." });
    return;
  }

  res.json({ success: true });
});

// DELETE /api/projects/:id/api-key
router.delete("/:id/api-key", (req, res) => {
  const info = queryRun(
    `UPDATE projects SET api_key_encrypted = NULL, updated_at = datetime('now') WHERE id = ?`,
    [req.params.id]
  );

  if (info.changes === 0) {
    res.status(404).json({ error: "Project not found." });
    return;
  }

  res.status(204).send();
});

export function getProjectApiKey(projectId: string): string | null {
  const row = queryGet<{ api_key_encrypted: string | null }>(
    `SELECT api_key_encrypted FROM projects WHERE id = ?`,
    [projectId]
  );

  if (!row?.api_key_encrypted) return null;
  try {
    return decryptApiKey(row.api_key_encrypted);
  } catch {
    return null;
  }
}

export default router;
