export type CardType = "image" | "video";
export type CardStatus = "idle" | "generating" | "completed" | "failed";
export type Tool = "select" | "rect" | "hand" | "connect";

export interface Connection {
  id: string;
  projectId: string;
  sourceCardId: string;
  targetCardId: string;
  createdAt: string;
}

export interface CanvasCard {
  id: string;
  projectId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  prompt: string;
  negativePrompt: string;
  type: CardType;
  status: CardStatus;
  progress: number;
  resultUrl: string | null;
  resultB64: string | null;
  coverUrl: string | null;
  errorMessage: string | null;
  params: CardParams;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CardParams {
  size?: string;
  frames?: number;
  fps?: number;
  width?: number;
  height?: number;
  imageDataUri?: string;
  imageStrength?: number;
  mode?: "keyframes";
  startImageDataUri?: string;
  endImageDataUri?: string;
  videoId?: string;
}

export interface Project {
  id: string;
  name: string;
  hasApiKey: boolean;
  canvas: {
    x: number;
    y: number;
    scale: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface CanvasState {
  x: number;
  y: number;
  scale: number;
}

export interface UploadedFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUri: string;
}
