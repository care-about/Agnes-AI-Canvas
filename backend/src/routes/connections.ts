import { Router } from "express";
import { z } from "zod";
import { ConnectionRow, queryAll, queryGet, queryRun } from "../db";
import { randomUUID } from "crypto";

const router = Router({ mergeParams: true });

const createConnectionSchema = z.object({
  sourceCardId: z.string().uuid(),
  targetCardId: z.string().uuid(),
});

function serializeConnection(row: ConnectionRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    sourceCardId: row.source_card_id,
    targetCardId: row.target_card_id,
    createdAt: row.created_at,
  };
}

interface ConnectionRouteParams {
  projectId: string;
  connectionId?: string;
}

function getParams(req: any): ConnectionRouteParams {
  return req.params as ConnectionRouteParams;
}

// GET /api/projects/:projectId/connections
router.get("/", (req, res) => {
  const { projectId } = getParams(req);
  const rows = queryAll<ConnectionRow>(
    `SELECT * FROM connections WHERE project_id = ? ORDER BY created_at`,
    [projectId]
  );
  res.json({ connections: rows.map(serializeConnection) });
});

// POST /api/projects/:projectId/connections
router.post("/", (req, res) => {
  const { projectId } = getParams(req);
  const parsed = createConnectionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Prevent self-loops and duplicate connections.
  if (parsed.data.sourceCardId === parsed.data.targetCardId) {
    res.status(400).json({ error: "Cannot connect a card to itself." });
    return;
  }

  const existing = queryGet<ConnectionRow>(
    `SELECT * FROM connections WHERE project_id = ? AND source_card_id = ? AND target_card_id = ?`,
    [projectId, parsed.data.sourceCardId, parsed.data.targetCardId]
  );
  if (existing) {
    res.status(409).json({ error: "Connection already exists." });
    return;
  }

  const id = randomUUID();
  queryRun(
    `INSERT INTO connections (id, project_id, source_card_id, target_card_id) VALUES (?, ?, ?, ?)`,
    [id, projectId, parsed.data.sourceCardId, parsed.data.targetCardId]
  );

  const row = queryGet<ConnectionRow>(`SELECT * FROM connections WHERE id = ?`, [id])!;
  res.status(201).json({ connection: serializeConnection(row) });
});

// DELETE /api/projects/:projectId/connections/:connectionId
router.delete("/:connectionId", (req, res) => {
  const { projectId, connectionId } = getParams(req);
  const info = queryRun(
    `DELETE FROM connections WHERE id = ? AND project_id = ?`,
    [connectionId, projectId]
  );

  if (info.changes === 0) {
    res.status(404).json({ error: "Connection not found." });
    return;
  }

  res.status(204).send();
});

export default router;
