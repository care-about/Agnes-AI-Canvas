import axios from "axios";
import type { CanvasCard, Connection, Project, UploadedFile } from "@/types";

const api = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.error ||
      error.response?.data?.detail ||
      error.message ||
      "Request failed";
    return Promise.reject(new Error(message));
  }
);

export async function getProjects(): Promise<Project[]> {
  const res = await api.get("/projects");
  return res.data.projects;
}

export async function createProject(name: string): Promise<Project> {
  const res = await api.post("/projects", { name });
  return res.data.project;
}

export async function getProject(id: string): Promise<{
  project: Project;
  cards: CanvasCard[];
}> {
  const res = await api.get(`/projects/${id}`);
  return res.data;
}

export async function updateProject(
  id: string,
  data: Partial<{
    name: string;
    canvas_x: number;
    canvas_y: number;
    canvas_scale: number;
  }>
): Promise<Project> {
  const res = await api.put(`/projects/${id}`, data);
  return res.data.project;
}

export async function deleteProject(id: string): Promise<void> {
  await api.delete(`/projects/${id}`);
}

export async function setProjectApiKey(
  projectId: string,
  apiKey: string
): Promise<void> {
  await api.put(`/projects/${projectId}/api-key`, { apiKey });
}

export async function deleteProjectApiKey(projectId: string): Promise<void> {
  await api.delete(`/projects/${projectId}/api-key`);
}

export async function getCards(projectId: string): Promise<CanvasCard[]> {
  const res = await api.get(`/projects/${projectId}/cards`);
  return res.data.cards;
}

export async function createCard(
  projectId: string,
  card: Partial<CanvasCard>
): Promise<CanvasCard> {
  const res = await api.post(`/projects/${projectId}/cards`, card);
  return res.data.card;
}

export async function updateCard(
  projectId: string,
  cardId: string,
  card: Partial<CanvasCard>
): Promise<CanvasCard> {
  const res = await api.put(`/projects/${projectId}/cards/${cardId}`, card);
  return res.data.card;
}

export async function deleteCard(
  projectId: string,
  cardId: string
): Promise<void> {
  await api.delete(`/projects/${projectId}/cards/${cardId}`);
}

export async function deleteAllCards(projectId: string): Promise<void> {
  await api.delete(`/projects/${projectId}/cards`);
}

export async function getConnections(projectId: string): Promise<Connection[]> {
  const res = await api.get(`/projects/${projectId}/connections`);
  return res.data.connections;
}

export async function createConnection(
  projectId: string,
  sourceCardId: string,
  targetCardId: string
): Promise<Connection> {
  const res = await api.post(`/projects/${projectId}/connections`, {
    sourceCardId,
    targetCardId,
  });
  return res.data.connection;
}

export async function deleteConnection(
  projectId: string,
  connectionId: string
): Promise<void> {
  await api.delete(`/projects/${projectId}/connections/${connectionId}`);
}

export async function generateCard(
  projectId: string,
  cardId: string,
  params: Record<string, unknown>
): Promise<CanvasCard> {
  const res = await api.post(
    `/projects/${projectId}/cards/${cardId}/generate`,
    params
  );
  return res.data.card;
}

export async function getCardStatus(
  projectId: string,
  cardId: string
): Promise<CanvasCard> {
  const res = await api.get(
    `/projects/${projectId}/cards/${cardId}/status`
  );
  return res.data.card;
}

export async function uploadFile(file: File): Promise<UploadedFile> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await api.post("/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return res.data;
}

export { api };
