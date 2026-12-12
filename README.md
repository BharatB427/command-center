# Personal Command Center Startpage

A zero-build, dark-mode tactical startpage designed for **GitHub Pages** and browser New Tab / Homepage use.

## Features

- **Live Clock, Date & Search**: Switchable Google / GitHub / YouTube / Perplexity search (`/` shortcut to focus, direct URL detection).
- **GitHub Ops & Workflows**: Live workflow run status (`PASS` / `FAIL` / `RUNNING`) and latest commits across `viral-shorts-generator`, `etf-analyzer`, and `agent-tollbooth` (5-minute `localStorage` cache + `R` to force refresh).
- **Shorts Studio Panel**: Reads `assets/series_tracker.json`, `assets/history_tracker.json`, and `assets/affiliate_offers.json` to display tracked videos, series episode counters, affiliate link readiness, and recent Shorts.
- **ETF Analyzer Panel**: Reads `portfolio.json` to show open positions & unrealized P&L plus latest `daily-analysis.yml` run status.
- **1-Click Workflow Dispatch**: Optionally add a GitHub Personal Access Token (stored **only** in your browser's `localStorage`) in **Settings** to raise API limits, read private repos, and trigger `daily_short.yml` / `daily-analysis.yml` right from the dashboard.
- **Focus Timer, Quick Launcher & Scratchpad/Tasks**: Circular 25/5/15m Pomodoro timer with Web Audio chime, customizable shortcut grid, checklist, and auto-saved Markdown scratchpad.

## Host on GitHub Pages

1. Create a new repository on GitHub (e.g., `BharatB427/command-center`) and push this folder:
   ```bash
   cd command-center
   git init -b main
   git add .
   git commit -m "feat: initial command center startpage"
   git remote add origin https://github.com/BharatB427/command-center.git
   git push -u origin main
   ```
2. On GitHub, go to **Settings > Pages > Build and deployment** and set **Source** to **GitHub Actions**.
3. Once the `Deploy Command Center to GitHub Pages` workflow finishes, your startpage will be live at:
   `https://bharatb427.github.io/command-center/`

## Local Preview

```bash
cd command-center
python -m http.server 8080
```
Then open `http://localhost:8080`.
