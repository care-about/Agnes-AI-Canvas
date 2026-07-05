import dotenv from "dotenv";
import path from "path";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

// Load .env from the backend directory in development.
if (process.env.NODE_ENV !== "production") {
  dotenv.config({ path: path.resolve(__dirname, "../.env") });
}

export const PORT = Number(process.env.PORT || "3001");
export const NODE_ENV = process.env.NODE_ENV || "development";
export const DATABASE_URL = process.env.DATABASE_URL || "./data/agnes.db";
export const AGNES_BASE_URL = "https://apihub.agnes-ai.com/v1";
export const AGNES_KEY_SECRET = process.env.AGNES_KEY_SECRET || "";

const ENCRYPTION_ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const SALT_LENGTH = 32;

function deriveKey(secret: string, salt: Buffer): Buffer {
  return scryptSync(secret, salt, 32);
}

export function encryptApiKey(plainText: string): string {
  if (!AGNES_KEY_SECRET || Buffer.byteLength(AGNES_KEY_SECRET, "utf8") < 32) {
    throw new Error(
      "AGNES_KEY_SECRET is missing or too short (must be >= 32 bytes)."
    );
  }
  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);
  const key = deriveKey(AGNES_KEY_SECRET, salt);
  const cipher = createCipheriv(ENCRYPTION_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  const combined = Buffer.concat([salt, iv, authTag, encrypted]);
  return combined.toString("base64");
}

export function decryptApiKey(encryptedBase64: string): string {
  if (!AGNES_KEY_SECRET || Buffer.byteLength(AGNES_KEY_SECRET, "utf8") < 32) {
    throw new Error(
      "AGNES_KEY_SECRET is missing or too short (must be >= 32 bytes)."
    );
  }
  const combined = Buffer.from(encryptedBase64, "base64");
  let offset = 0;
  const salt = combined.subarray(offset, (offset += SALT_LENGTH));
  const iv = combined.subarray(offset, (offset += IV_LENGTH));
  const authTag = combined.subarray(offset, (offset += AUTH_TAG_LENGTH));
  const encrypted = combined.subarray(offset);
  const key = deriveKey(AGNES_KEY_SECRET, salt);
  const decipher = createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
