import express from "express";
import cors from "cors";
import path from "path";
import { PORT, NODE_ENV } from "./config";
import projectsRouter from "./routes/projects";
import cardsRouter from "./routes/cards";
import connectionsRouter from "./routes/connections";
import uploadsRouter from "./routes/uploads";
import { resumeStuckVideoPolls } from "./videoPoller";

const app = express();

app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true, limit: "20mb" }));

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", env: NODE_ENV });
});

// API routes
app.use("/api/projects", projectsRouter);
app.use("/api/projects/:projectId/cards", cardsRouter);
app.use("/api/projects/:projectId/connections", connectionsRouter);
app.use("/api/upload", uploadsRouter);

// Static uploads folder (if persisted to disk in the future)
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

// Image proxy: fetch external image URLs (e.g. Agnes outputs) server-side
// and serve them with CORS headers so the canvas can draw them.
app.get("/api/image-proxy", async (req, res, next) => {
  const url = req.query.url as string;
  if (!url) {
    res.status(400).json({ error: "Missing url parameter." });
    return;
  }

  try {
    const response = await fetch(url);
    if (!response.ok) {
      res.status(response.status).json({ error: "Failed to fetch image." });
      return;
    }

    const contentType = response.headers.get("content-type") || "image/png";
    const buffer = Buffer.from(await response.arrayBuffer());

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

// Global error handler
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error("Unhandled error:", err);
    res.status(500).json({
      error: NODE_ENV === "production" ? "Internal server error." : err.message,
    });
  }
);

app.listen(PORT, () => {
  console.log(`Agnes AI Canvas backend running on http://localhost:${PORT}`);
  // Resume polling for videos that were generating before a server restart.
  resumeStuckVideoPolls();
});

export default app;
