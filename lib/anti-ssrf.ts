import { z } from "zod";

// Blocks IP literals that point to internal infrastructure or cloud metadata.
// Used in Zod schemas for any user-supplied URL (asset uploads, image URLs,
// webhook URLs, custom-fetch features in templates).
const PRIVATE_HOST_PATTERNS: RegExp[] = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,        // link-local / AWS/GCP/Azure metadata
  /^0\./,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
  /^fd00:/i,
];

export function isPrivateHost(host: string): boolean {
  return PRIVATE_HOST_PATTERNS.some((p) => p.test(host));
}

export const safeUrlSchema = z
  .string()
  .url()
  .refine((u) => {
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
      if (isPrivateHost(parsed.hostname)) return false;
      return true;
    } catch {
      return false;
    }
  }, "URL must be public https/http, no private/loopback/metadata IPs");
