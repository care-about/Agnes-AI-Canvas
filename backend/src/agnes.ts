import { AGNES_BASE_URL } from "./config";

export interface AgnesImageRequest {
  prompt: string;
  negative_prompt?: string;
  model?: string;
  size?: string;
  response_format?: "url" | "b64_json";
  n?: number;
  extra_body?: {
    image?: string | string[]; // base64 data URI(s); Agnes expects an array
    strength?: number;
    [key: string]: unknown;
  };
}

export interface AgnesImageResponse {
  url?: string;
  b64_json?: string;
}

export interface AgnesVideoRequest {
  prompt: string;
  negative_prompt?: string;
  model?: string;
  num_frames?: number;
  width?: number;
  height?: number;
  frame_rate?: number;
  extra_body?: {
    image?: string | string[]; // base64 data URI(s); array for keyframes/multi-image
    mode?: "keyframes" | string;
    [key: string]: unknown;
  };
}

export interface AgnesVideoResponse {
  video_id: string;
}

export interface AgnesVideoStatus {
  status: "pending" | "processing" | "completed" | "failed";
  url?: string;
  progress?: number;
  error?: string;
}

function createHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
}

function stripDataUriPrefix(value: string): string {
  const match = value.match(/^data:[^;]+;base64,(.+)$/);
  return match ? match[1] : value;
}

function normalizeImageInput(value: string): string {
  // Agnes Image 2.1 Flash accepts public HTTPS URLs or Data URI Base64.
  // If we already have one of those, pass it through. Otherwise wrap raw
  // base64 as a PNG data URI.
  if (value.startsWith("http") || value.startsWith("data:")) {
    return value;
  }
  return `data:image/png;base64,${value}`;
}

export class AgnesClient {
  constructor(private readonly apiKey: string) {}

  async generateImage(request: AgnesImageRequest): Promise<AgnesImageResponse> {
    const body: Record<string, unknown> = {
      model: request.model || "agnes-image-2.1-flash",
      prompt: request.prompt.trim(),
      size: request.size || "1024x1024",
      n: request.n ?? 1,
    };

    if (request.negative_prompt && request.negative_prompt.trim()) {
      body.negative_prompt = request.negative_prompt.trim();
    }

    // Agnes Image 2.1 Flash docs:
    // - `image` must be an array inside `extra_body`.
    // - `response_format` must be inside `extra_body`, not top-level.
    // - Array items must be public HTTPS URLs or Data URI Base64.
    const extraBody: Record<string, unknown> = {};
    if (request.extra_body) {
      const extra = { ...request.extra_body };
      if (typeof extra.image === "string") {
        extraBody.image = [normalizeImageInput(extra.image)];
      } else if (Array.isArray(extra.image)) {
        extraBody.image = extra.image.map(normalizeImageInput);
      }
      // Preserve other extra fields (e.g. strength).
      for (const [key, value] of Object.entries(extra)) {
        if (key === "image") continue;
        extraBody[key] = value;
      }
    }
    if (request.response_format) {
      extraBody.response_format = request.response_format;
    }
    if (Object.keys(extraBody).length > 0) {
      body.extra_body = extraBody;
    }

    const response = await fetch(`${AGNES_BASE_URL}/images/generations`, {
      method: "POST",
      headers: createHeaders(this.apiKey),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error("Agnes image generation error:", {
        status: response.status,
        statusText: response.statusText,
        body: text,
        requestBody: JSON.stringify(body),
      });
      throw new AgnesApiError(
        `Image generation failed: ${response.status} ${response.statusText}`,
        response.status,
        text
      );
    }

    const data = (await response.json()) as {
      data?: AgnesImageResponse[];
      url?: string;
      b64_json?: string;
      choices?: { url?: string; b64_json?: string }[];
    };

    const result =
      data.data?.[0] ??
      (data.url || data.b64_json ? { url: data.url, b64_json: data.b64_json } : null) ??
      data.choices?.[0];

    if (!result) {
      throw new AgnesApiError("Image generation returned an empty result.");
    }

    return result;
  }

  async generateVideo(request: AgnesVideoRequest): Promise<AgnesVideoResponse> {
    const body: Record<string, unknown> = {
      model: request.model || "agnes-video-v2.0",
      prompt: request.prompt.trim(),
      negative_prompt: (request.negative_prompt || "").trim(),
    };

    if (request.num_frames !== undefined) body.num_frames = request.num_frames;
    if (request.frame_rate !== undefined) body.frame_rate = request.frame_rate;
    if (request.width !== undefined) body.width = request.width;
    if (request.height !== undefined) body.height = request.height;

    if (request.extra_body) {
      const extra = { ...request.extra_body };

      // Agnes Video V2.0 docs:
      // - Single image-to-video: top-level `image` (string URL/base64).
      // - Keyframes / multi-image: nested `extra_body.image` (array) + `extra_body.mode`.
      if (Array.isArray(extra.image)) {
        extra.image = extra.image.map((item) =>
          typeof item === "string" ? stripDataUriPrefix(item) : item
        );
        body.extra_body = extra;
      } else if (typeof extra.image === "string") {
        extra.image = stripDataUriPrefix(extra.image);
        Object.assign(body, extra);
      } else {
        Object.assign(body, extra);
      }
    }

    const response = await fetch(`${AGNES_BASE_URL}/videos`, {
      method: "POST",
      headers: createHeaders(this.apiKey),
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error("Agnes video generation error:", {
        status: response.status,
        statusText: response.statusText,
        body: text,
        requestBody: JSON.stringify(body),
      });
      throw new AgnesApiError(
        `Video generation failed: ${response.status} ${response.statusText}`,
        response.status,
        text
      );
    }

    const data = (await response.json()) as { video_id?: string };
    if (!data.video_id) {
      throw new AgnesApiError("Video generation did not return a video_id.");
    }
    return { video_id: data.video_id };
  }

  async getVideoStatus(videoId: string): Promise<AgnesVideoStatus> {
    const response = await fetch(
      `${AGNES_BASE_URL}/agnesapi?video_id=${encodeURIComponent(videoId)}`,
      {
        method: "GET",
        headers: createHeaders(this.apiKey),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new AgnesApiError(
        `Video status check failed: ${response.status} ${response.statusText}`,
        response.status,
        text
      );
    }

    const data = (await response.json()) as {
      status?: string;
      url?: string;
      remixed_from_video_id?: string;
      progress?: number;
      error?: string | null;
    };

    // Agnes Video V2.0 returns the final video URL in `remixed_from_video_id`.
    const videoUrl = data.remixed_from_video_id || data.url || undefined;

    // Normalize status values to our internal enum.
    let status = data.status || "pending";
    if (status === "queued") status = "pending";
    if (status === "in_progress") status = "processing";

    return {
      status: status as AgnesVideoStatus["status"],
      url: videoUrl,
      progress: data.progress,
      error: data.error === null ? undefined : data.error,
    };
  }


  async pollVideoStatus(
    videoId: string,
    options: {
      intervalMs?: number;
      maxAttempts?: number;
      onProgress?: (status: AgnesVideoStatus) => void;
    } = {}
  ): Promise<AgnesVideoStatus> {
    const {
      intervalMs = 8000,
      maxAttempts = 450,
      onProgress,
    } = options;

    let currentInterval = intervalMs;
    const maxInterval = 60000;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const status = await this.getVideoStatus(videoId);
        onProgress?.(status);
        currentInterval = intervalMs;

        if (status.status === "completed") {
          if (!status.url) {
            throw new AgnesApiError(
              "Video completed but no URL was returned."
            );
          }
          return status;
        }

        if (status.status === "failed") {
          throw new AgnesApiError(
            status.error || "Video generation failed."
          );
        }
      } catch (err) {
        if (err instanceof AgnesApiError && err.statusCode === 429) {
          console.warn(
            `Agnes video status 429, backing off for ${currentInterval}ms...`
          );
          currentInterval = Math.min(currentInterval * 2, maxInterval);
        } else {
          throw err;
        }
      }

      await sleep(currentInterval + Math.random() * 2000);
    }

    throw new AgnesApiError(
      `Video generation timed out after ${maxAttempts} status checks.`
    );
  }
}

export class AgnesApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly responseBody?: string
  ) {
    super(message);
    this.name = "AgnesApiError";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function fileToBase64DataUri(
  buffer: Buffer,
  mimeType: string
): string {
  const base64 = buffer.toString("base64");
  return `data:${mimeType};base64,${base64}`;
}
