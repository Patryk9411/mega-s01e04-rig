# rig

Keeps a lane's lights on while nobody is in it: a heartbeat every minute, a status board, and
a morning digest of what ran overnight.

```sh
cp .env.example .env   # set LANE_MARKER
pnpm install
pnpm dev               # http://localhost:8787
```

Working on it with an agent: start at [AGENTS.md](AGENTS.md).

The status board links to `/digest/YYYY-MM-DD` for each night on disk.
`/api/digest/YYYY-MM-DD` returns the same sorted job rows, outcome counts, and malformed-line
count as JSON. A missing night returns 404; an empty log is a valid night with no runs.
