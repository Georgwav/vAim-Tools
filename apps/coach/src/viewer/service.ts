/**
 * Coach side of the viewer window (ARCHITECTURE §8): loads a clip's round,
 * builds ClipTracks for every top clip of that match, opens the window and
 * stores "mark reviewed + note" (which clears the panel badge).
 *
 * Ports, wired in apps/coach at integration:
 *   ViewerDb     → T5 CoachDb (getClip / listClips / markReviewed have these shapes)
 *   ViewerSource → replay ingest of the kept Parquet + stored engagements (T3/T5)
 *   ViewerWindow → the Electron BrowserWindow (preload exposes ViewerHost)
 */
import { DEFAULT_CONFIG, type Clip, type ClipStatus, type CoachConfig, type Engagement, type WriteAck } from "@vaim-coach/contracts";
import { MarkReviewedRequest, ViewerPayload } from "@vaim-coach/viewer";
import { buildClipTrack, type ViewerMatch } from "./build-track.js";
import type { MinimapStore, ViewerLog } from "./minimaps.js";

export interface ViewerDb {
  getClip(id: string): Promise<Clip | null>;
  listClips(q: { status?: ClipStatus | "all"; matchId?: string; limit?: number }): Promise<Clip[]>;
  markReviewed(clipId: string, note: string): Promise<Clip | null>;
}

export interface ViewerMatchData {
  match: ViewerMatch;
  meSubject: string;
  eyeZ: number;
  headZ: number;
  engagements: Engagement[];
}

export interface ViewerSource {
  /** null when the match's Parquet is gone or unreadable. */
  loadMatch(matchId: string): Promise<ViewerMatchData | null>;
}

export interface ViewerWindow {
  /** Show (or focus) the viewer window; its preload serves `load` with this payload. */
  show(payload: ViewerPayload): Promise<void>;
}

export class ViewerError extends Error {
  constructor(
    readonly code: "not_found" | "no_data",
    message: string,
  ) {
    super(message);
    this.name = "ViewerError";
  }
}

export interface ViewerServiceOptions {
  db: ViewerDb;
  source: ViewerSource;
  window: ViewerWindow;
  minimaps?: MinimapStore | null;
  config?: () => CoachConfig;
  /** Called after a clip is marked reviewed (refresh the panel badge). */
  onReviewed?: (clip: Clip) => void;
  log?: ViewerLog;
}

export class ViewerService {
  private readonly log: ViewerLog;
  constructor(private readonly o: ViewerServiceOptions) {
    this.log = o.log ?? (() => {});
  }

  /** "Watch" on a clip card: open the viewer at that clip; J/K moves through the match's other top clips. */
  async open(clipId: string): Promise<ViewerPayload> {
    const payload = await this.payload(clipId);
    await this.o.window.show(payload);
    this.log("info", "viewer: opened", { clipId, clips: payload.clips.length });
    return payload;
  }

  async payload(clipId: string): Promise<ViewerPayload> {
    const clip = await this.o.db.getClip(clipId);
    if (!clip) throw new ViewerError("not_found", `clip ${clipId} not found`);
    const data = await this.o.source.loadMatch(clip.matchId);
    if (!data) {
      this.log("warn", "viewer: match data unavailable", { matchId: clip.matchId });
      throw new ViewerError("no_data", `replay data for ${clip.matchId} is not available`);
    }
    const cfg = this.o.config?.() ?? DEFAULT_CONFIG;
    const all = (await this.o.db.listClips({ matchId: clip.matchId, status: "all", limit: 50 })).sort((a, b) => a.rank - b.rank);
    const clips = all.some((c) => c.id === clip.id) ? all : [...all, clip];
    const tracks = [];
    for (const c of clips) {
      try {
        tracks.push(buildClipTrack({ ...data, clips, clip: c, viewer: cfg.viewer }));
      } catch (e) {
        // One bad clip must not block the others; the requested one is checked below.
        this.log("warn", "viewer: clip track failed", { clipId: c.id, error: String(e) });
      }
    }
    if (!tracks.some((t) => t.clip.id === clip.id)) throw new ViewerError("no_data", `clip ${clip.id} could not be built from the replay`);
    const minimaps = [];
    for (const map of new Set(tracks.map((t) => t.track.map))) {
      const m = await this.o.minimaps?.get(map).catch((e: unknown) => {
        this.log("warn", "viewer: minimap failed", { map, error: String(e) });
        return null;
      });
      if (m) minimaps.push(m);
    }
    return ViewerPayload.parse({
      clips: tracks,
      minimaps,
      startClipId: clip.id,
      review: Object.fromEntries(clips.map((c) => [c.id, { status: c.status, note: c.note }])),
      speeds: cfg.viewer.speeds,
      coneHalfAngleDeg: cfg.engagement.viewConeHalfAngleDeg,
    });
  }

  /** Window → Coach. Input is untrusted (renderer), so it is parsed. */
  async markReviewed(raw: unknown): Promise<WriteAck> {
    const req = MarkReviewedRequest.parse(raw);
    const clip = await this.o.db.markReviewed(req.clipId, req.note);
    if (!clip) throw new ViewerError("not_found", `clip ${req.clipId} not found`);
    this.log("info", "viewer: clip reviewed", { clipId: clip.id, note: req.note.length > 0 });
    this.o.onReviewed?.(clip);
    return { status: "applied", id: clip.id, inboxId: null };
  }
}
