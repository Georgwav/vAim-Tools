# vaim-coach

AI coach add-on for [openVaim](https://github.com/unkwsr/open-aim). Reads trainer stats and VALORANT replays, finds weaknesses with math, shows the top 3 clips to review, and builds drills, playlists and warmups. Claude reaches it through an MCP server.

- Design: [ARCHITECTURE.md](ARCHITECTURE.md)
- Build plan and tracks: [TASKS.md](TASKS.md)
- Rules for contributors and agents: [CLAUDE.md](CLAUDE.md)

```
pnpm install
pnpm check     # typecheck + lint + test
pnpm build
```

Private repo: golden replay fixtures must never be published (see `fixtures/README.md`).
