/** Entry for `node dist/server.mjs` (Claude Code: `claude mcp add vaim-coach -- node <repo>/packages/mcp/dist/server.mjs`). stdout is the protocol: log to logs/mcp.log only. */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { fileLogger, resolvePaths } from "@vaim-coach/coach/data";
import { createVaimServer } from "./server.js";

const paths = resolvePaths();
const log = fileLogger(paths.logs, "mcp");
process.on("uncaughtException", (e) => log.error("uncaught", { error: e.message }));
process.on("unhandledRejection", (e) => log.error("unhandled rejection", { error: String(e) }));

await createVaimServer({ paths, log }).connect(new StdioServerTransport());
log.info("mcp server started", { home: paths.home });
