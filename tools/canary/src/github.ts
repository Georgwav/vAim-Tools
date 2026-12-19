import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { pipeline } from "node:stream/promises";

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface Release {
  tag_name: string;
  assets: ReleaseAsset[];
}

const headers = (token?: string): Record<string, string> => ({
  accept: "application/vnd.github+json",
  "user-agent": "vaim-coach-canary",
  ...(token ? { authorization: `Bearer ${token}` } : {}),
});

/** Latest published (non-draft, non-prerelease) release of owner/name. */
export async function latestRelease(repo: string, token?: string): Promise<Release> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error(`bad repo slug: ${repo}`);
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: headers(token), signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`GitHub ${repo} latest release: HTTP ${res.status}`);
  const body = (await res.json()) as Partial<Release>;
  if (typeof body.tag_name !== "string" || !Array.isArray(body.assets)) throw new Error(`GitHub ${repo}: unexpected release shape`);
  return { tag_name: body.tag_name, assets: body.assets };
}

/** First asset whose name matches pattern (case-insensitive). Ties go to the largest file. */
export function pickAsset(assets: readonly ReleaseAsset[], pattern: string): ReleaseAsset | null {
  const re = new RegExp(pattern, "i");
  const hits = assets.filter((a) => re.test(a.name)).sort((a, b) => b.size - a.size);
  return hits[0] ?? null;
}

export async function download(url: string, dest: string, token?: string): Promise<void> {
  const res = await fetch(url, { headers: { ...headers(token), accept: "application/octet-stream" }, signal: AbortSignal.timeout(600_000) });
  if (!res.ok || !res.body) throw new Error(`download ${url}: HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body as unknown as NodeReadableStream), createWriteStream(dest));
}
