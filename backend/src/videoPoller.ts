import { AgnesClient, AgnesApiError, AgnesVideoStatus } from "./agnes";
import { db, CardRow, queryRun } from "./db";
import { getProjectApiKey } from "./routes/projects";

interface PendingJob {
  projectId: string;
  cardId: string;
  videoId: string;
  apiKey: string;
}

const pendingJobs = new Map<string, PendingJob>();
let pollerInterval: NodeJS.Timeout | null = null;
let isRunning = false;

const POLL_INTERVAL_MS = 15000;
const MAX_ATTEMPTS = 360; // ~1.5 hours
const DELAY_BETWEEN_JOBS_MS = 2000;

export function addVideoPollJob(
  projectId: string,
  cardId: string,
  videoId: string,
  apiKey: string
): void {
  pendingJobs.set(cardId, { projectId, cardId, videoId, apiKey });
  startPoller();
}

export function removeVideoPollJob(cardId: string): void {
  pendingJobs.delete(cardId);
  if (pendingJobs.size === 0) {
    stopPoller();
  }
}

export function resumeStuckVideoPolls(): void {
  const rows = db.all(
    `SELECT id, project_id, params FROM cards WHERE status = 'generating' AND type = 'video'`
  ) as { id: string; project_id: string; params: string }[];

  for (const row of rows) {
    try {
      const params = JSON.parse(row.params) as { videoId?: string };
      if (!params.videoId) continue;
      const apiKey = getProjectApiKey(row.project_id);
      if (!apiKey) continue;
      addVideoPollJob(row.project_id, row.id, params.videoId, apiKey);
      console.log(`Resumed video polling for card ${row.id}`);
    } catch {
      // Ignore malformed params
    }
  }
}

function startPoller(): void {
  if (pollerInterval) return;
  isRunning = true;
  pollerInterval = setInterval(processJobs, POLL_INTERVAL_MS);
}

function stopPoller(): void {
  if (!pollerInterval) return;
  clearInterval(pollerInterval);
  pollerInterval = null;
  isRunning = false;
}

async function processJobs(): Promise<void> {
  if (isRunning && pendingJobs.size === 0) {
    stopPoller();
    return;
  }

  // Process jobs sequentially with a small delay between them to avoid
  // hammering the Agnes API with concurrent status checks.
  const jobs = Array.from(pendingJobs.values());
  for (let i = 0; i < jobs.length; i++) {
    try {
      await processJob(jobs[i]);
    } catch (err) {
      console.error(`Video poll job failed for card ${jobs[i].cardId}:`, err);
    }
    if (i < jobs.length - 1) {
      await sleep(DELAY_BETWEEN_JOBS_MS);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function processJob(job: PendingJob): Promise<void> {
  const attemptsKey = `poll_attempts_${job.cardId}`;
  const attempts = ((global as any)[attemptsKey] as number) || 0;

  if (attempts >= MAX_ATTEMPTS) {
    await updateCard(job.cardId, {
      status: "failed",
      progress: 0,
      error_message: "Video generation timed out.",
    });
    removeVideoPollJob(job.cardId);
    delete (global as any)[attemptsKey];
    return;
  }

  const client = new AgnesClient(job.apiKey);

  try {
    const status = await client.getVideoStatus(job.videoId);

    const progress = status.progress ?? estimateProgressFromStatus(status.status);
    await updateCard(job.cardId, { progress });

    if (status.status === "completed") {
      if (!status.url) {
        throw new Error("Video completed but no URL was returned.");
      }
      await updateCard(job.cardId, {
        status: "completed",
        progress: 100,
        result_url: status.url,
      });
      removeVideoPollJob(job.cardId);
      delete (global as any)[attemptsKey];
      return;
    }

    if (status.status === "failed") {
      await updateCard(job.cardId, {
        status: "failed",
        progress: 0,
        error_message: status.error || "Video generation failed.",
      });
      removeVideoPollJob(job.cardId);
      delete (global as any)[attemptsKey];
      return;
    }

    (global as any)[attemptsKey] = attempts + 1;
  } catch (err) {
    // On 429, just keep the job alive and retry next cycle (with built-in delay).
    if (isRateLimitError(err)) {
      console.warn(`Rate limited for card ${job.cardId}, will retry.`);
      return;
    }

    const message = err instanceof Error ? err.message : "Video generation failed.";
    await updateCard(job.cardId, {
      status: "failed",
      progress: 0,
      error_message: message,
    });
    removeVideoPollJob(job.cardId);
    delete (global as any)[attemptsKey];
  }
}

function isRateLimitError(err: unknown): boolean {
  if (err instanceof AgnesApiError && err.statusCode === 429) return true;
  if (err && typeof err === "object") {
    const message = (err as { message?: string }).message || "";
    if (message.includes("429") || message.toLowerCase().includes("too many requests")) {
      return true;
    }
  }
  return false;
}

function estimateProgressFromStatus(status: string): number {
  switch (status) {
    case "pending":
      return 15;
    case "processing":
      return 50;
    case "completed":
      return 100;
    default:
      return 10;
  }
}

async function updateCard(id: string, patch: Partial<CardRow>): Promise<void> {
  const fields: string[] = [];
  const values: unknown[] = [];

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
  if (patch.error_message !== undefined) {
    fields.push("error_message = ?");
    values.push(patch.error_message);
  }

  if (fields.length === 0) return;

  fields.push("updated_at = datetime('now')");
  values.push(id);
  queryRun(`UPDATE cards SET ${fields.join(", ")} WHERE id = ?`, values);
}
