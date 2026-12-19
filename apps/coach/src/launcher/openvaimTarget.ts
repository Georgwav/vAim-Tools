/**
 * Where openVaim's UI lives (ARCHITECTURE §2: local server on localhost:8000, other hosts blocked).
 * TODO(T2): import this from packages/adapter-openvaim once it exports it, so openVaim knowledge
 * stays in the adapter. Kept here only so the bridge can guard injection by origin.
 */
export const OPENVAIM_ORIGINS: readonly string[] = ["http://localhost:8000", "http://127.0.0.1:8000"];
