# GitPulse

[![CI](https://github.com/echoiman/gitpulse/actions/workflows/ci.yml/badge.svg)](https://github.com/echoiman/gitpulse/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-green.svg)](https://nodejs.org/)

Zero-dependency CLI tool for instant Git repository analytics, commit heatmaps, bus factor, and file hotspots right from your terminal.

## Features

- **Zero runtime dependencies** — pure Node.js (ESM) using built-in modules only
- **Commit velocity** — weekday bar chart and 24-hour UTC activity sparkline
- **Top contributors & Bus Factor** — commit counts, share percentages, and line churn
- **File hotspots** — most frequently modified files across history
- **Conventional Commits breakdown** — automatic categorization (`feat`, `fix`, `docs`, `refactor`, etc.)
- **Multiple output formats** — ANSI terminal dashboard, structured `--json`, or GitHub-flavored `--markdown`

## Installation & Usage

Run directly without installing globally:

```bash
git clone https://github.com/echoiman/gitpulse.git
cd gitpulse
node bin/gitpulse.js .
```

Or link globally for everyday use:

```bash
npm link
gitpulse /path/to/any/repo
```

### CLI Options

| Option | Description | Default |
| --- | --- | --- |
| `[path]` | Path to a local Git repository | `.` |
| `--days <n>` | Only analyze commits from the last `N` days | All history |
| `--top <n>` | Number of top contributors and file hotspots to display | `5` |
| `--json` | Output structured JSON report | `false` |
| `--markdown`, `--md` | Output GitHub-flavored Markdown report | `false` |
| `--no-color` | Disable ANSI terminal colors | `false` |
| `-h`, `--help` | Show help message | — |
| `-v`, `--version` | Show version number | — |

### Examples

```bash
# Analyze the current repository
gitpulse

# Analyze the last 30 days and show top 10 hotspots
gitpulse ../my-project --days 30 --top 10

# Export report as Markdown
gitpulse --markdown > REPO_STATS.md

# Export structured JSON
gitpulse --json
```

## Example Terminal Output

```text
GitPulse — gitpulse (main)
────────────────────────────────────────────
Commits: 42   Contributors: 3   Bus Factor: 1
Lines: +1,840 / -312   Active Days: 14   Branches: 2   Tags: 1
Range (UTC): 2026-11-01 → 2026-12-08

Activity by Weekday (UTC)
  Mon  ███████████░░░░░░░░░░░     6
  Tue  ██████████████████████    12
  Wed  █████████░░░░░░░░░░░░░     5
  ...

Hourly Velocity (00–23 UTC)
  ▁▁▁▁▁▁▂▃▄▆█▇▅▃▂▁▁▁▁▁▁▁▁▁
  00    06    12    18  23
```

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

MIT © [echoiman](LICENSE)
