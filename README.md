# Token Launch Radar

A pre-token protocol radar: it scores projects that have not launched a token yet,
estimates an implied valuation for each one with a comparables model, and renders
the result as a ranked, filterable dashboard.

Originally built as an entry for the make.fun token-radar bounty
("Build the best token launch radar"). Node 22, standard library only — no
dependencies, no build step, no network calls at runtime.

![Ranked board](screenshots/1-board.png)

## What it does

- **Comparables model** (`lib/model.ts`) — values each pre-token protocol against
  comparable launched projects, with a chain factor and category diagnostics so
  the board explains *why* a project ranks where it does, not just the number.
- **Ranked board** — every project gets an implied value in USD, a rank, and a
  watchlist flag; the board self-checks before shipping (distinct implied values,
  coverage, diagnostics recomputed from the raw snapshot must agree).
- **Static dashboard** (`dashboard/`) — hash-routed, framework-free page with
  detail views, filters, side-by-side compare, and CSV export. It reads a
  generated `data.js`, so it works fully offline.

![Detail view](screenshots/2-detail.png)
![Filtered view](screenshots/3-filtered.png)

## Run it

You need a snapshot file (`snapshot.json`) describing the protocols to score:

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

This writes `board.json` (the ranked board) plus the dashboard and its data
into `out/`. Open `out/dashboard/index.html` in a browser to explore it.

## Layout

- `main.ts` — entry point: reads the snapshot, runs the model, writes outputs
- `lib/model.ts` — the comparables scoring model and board diagnostics
- `dashboard/` — static dashboard (HTML/CSS/JS, no framework)
- `vendor/makefun-board.ts` — vendored make.fun board/dossier helper
- `screenshots/` — dashboard screenshots

## License

MIT
