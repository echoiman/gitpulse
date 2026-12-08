const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  magenta: "\x1b[35m",
  red: "\x1b[31m",
};

const SPARK_CHARS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];

function paint(text, code, enabled) {
  return enabled ? `${code}${text}${ANSI.reset}` : text;
}

function formatNumber(n) {
  return Number(n).toLocaleString("en-US");
}

function buildBar(value, max, width = 22) {
  if (max <= 0 || value <= 0) return "░".repeat(width);
  const filled = Math.max(1, Math.round((value / max) * width));
  return "█".repeat(Math.min(width, filled)) + "░".repeat(Math.max(0, width - filled));
}

function buildSparkline(hours) {
  const max = Math.max(...hours.map((h) => h.count), 0);
  if (max === 0) return SPARK_CHARS[0].repeat(hours.length);
  return hours
    .map((h) => {
      if (h.count === 0) return SPARK_CHARS[0];
      const idx = Math.min(
        SPARK_CHARS.length - 1,
        Math.max(1, Math.round((h.count / max) * (SPARK_CHARS.length - 1)))
      );
      return SPARK_CHARS[idx];
    })
    .join("");
}

/**
 * Format repository report for terminal display.
 * @param {ReturnType<import("./analyzer.js").analyzeCommits>} report
 * @param {{ color?: boolean }} [options]
 * @returns {string}
 */
export function formatTerminal(report, options = {}) {
  const useColor = options.color !== false;
  const { repo, summary, weekdays, hours, contributors, hotspots, commitTypes } = report;
  const lines = [];

  const title = `GitPulse — ${repo.name} (${repo.branch})`;
  lines.push(paint(title, `${ANSI.bold}${ANSI.cyan}`, useColor));
  lines.push(paint("─".repeat(Math.max(44, title.length)), ANSI.dim, useColor));

  if (summary.totalCommits === 0) {
    lines.push(paint("No commits found for the selected range.", ANSI.yellow, useColor));
    lines.push(
      `Branches: ${repo.branches}  Tags: ${repo.tags}  Path: ${paint(repo.path, ANSI.dim, useColor)}`
    );
    return lines.join("\n");
  }

  const dateRange =
    summary.firstCommitDate && summary.lastCommitDate
      ? `${summary.firstCommitDate} → ${summary.lastCommitDate}`
      : "N/A";

  lines.push(
    `Commits: ${paint(formatNumber(summary.totalCommits), ANSI.bold, useColor)}   ` +
      `Contributors: ${paint(formatNumber(summary.totalContributors), ANSI.bold, useColor)}   ` +
      `Bus Factor: ${paint(String(summary.busFactor), ANSI.magenta, useColor)}`
  );
  lines.push(
    `Lines: ${paint(`+${formatNumber(summary.totalAdded)}`, ANSI.green, useColor)} / ` +
      `${paint(`-${formatNumber(summary.totalDeleted)}`, ANSI.red, useColor)}   ` +
      `Active Days: ${formatNumber(summary.activeDays)}   ` +
      `Branches: ${repo.branches}   Tags: ${repo.tags}`
  );
  lines.push(`Range (UTC): ${dateRange}`);

  // Weekday bar chart
  lines.push("");
  lines.push(paint("Activity by Weekday (UTC)", ANSI.bold, useColor));
  const maxWeekday = Math.max(...weekdays.map((w) => w.count), 0);
  for (const w of weekdays) {
    const bar = buildBar(w.count, maxWeekday);
    lines.push(`  ${w.day}  ${paint(bar, ANSI.cyan, useColor)}  ${String(w.count).padStart(4)}`);
  }

  // Hourly sparkline
  lines.push("");
  lines.push(paint("Hourly Velocity (00–23 UTC)", ANSI.bold, useColor));
  lines.push(`  ${paint(buildSparkline(hours), ANSI.green, useColor)}`);
  lines.push(paint("  00    06    12    18  23", ANSI.dim, useColor));

  // Contributors
  if (contributors.length > 0) {
    lines.push("");
    lines.push(paint("Top Contributors", ANSI.bold, useColor));
    for (const c of contributors) {
      const name = c.name.length > 24 ? `${c.name.slice(0, 21)}...` : c.name.padEnd(24);
      const commitsStr = `${String(c.commits).padStart(4)} (${String(c.share).padStart(5)}%)`;
      const diffStr = `${paint(`+${formatNumber(c.added)}`, ANSI.green, useColor)}/${paint(
        `-${formatNumber(c.deleted)}`,
        ANSI.red,
        useColor
      )}`;
      lines.push(`  ${name}  ${commitsStr}  ${diffStr}`);
    }
  }

  // File hotspots
  if (hotspots.length > 0) {
    lines.push("");
    lines.push(paint("File Hotspots", ANSI.bold, useColor));
    for (const h of hotspots) {
      const fileLabel = h.path.length > 36 ? `...${h.path.slice(-33)}` : h.path.padEnd(36);
      const touchesStr = `${String(h.touches).padStart(4)} touches`;
      const diffStr = `${paint(`+${formatNumber(h.added)}`, ANSI.green, useColor)}/${paint(
        `-${formatNumber(h.deleted)}`,
        ANSI.red,
        useColor
      )}`;
      lines.push(`  ${fileLabel}  ${touchesStr}  ${diffStr}`);
    }
  }

  // Conventional commits breakdown
  if (commitTypes.length > 0) {
    lines.push("");
    lines.push(paint("Commit Types", ANSI.bold, useColor));
    const summaryParts = commitTypes.map((t) => `${t.type}: ${t.count} (${t.share}%)`);
    lines.push(`  ${summaryParts.join(" · ")}`);
  }

  return lines.join("\n");
}

/**
 * Format repository report as GitHub-flavored Markdown.
 * @param {ReturnType<import("./analyzer.js").analyzeCommits>} report
 * @returns {string}
 */
export function formatMarkdown(report) {
  const { repo, summary, weekdays, contributors, hotspots, commitTypes } = report;
  const lines = [];

  lines.push(`# GitPulse Report: \`${repo.name}\``);
  lines.push("");
  lines.push(`- **Branch:** \`${repo.branch}\``);
  lines.push(`- **Commits:** ${summary.totalCommits}`);
  lines.push(`- **Contributors:** ${summary.totalContributors} (Bus Factor: ${summary.busFactor})`);
  lines.push(`- **Lines Changed:** +${summary.totalAdded} / -${summary.totalDeleted}`);
  lines.push(`- **Active Days:** ${summary.activeDays}`);
  if (summary.firstCommitDate && summary.lastCommitDate) {
    lines.push(`- **Date Range (UTC):** ${summary.firstCommitDate} to ${summary.lastCommitDate}`);
  }
  lines.push(`- **Branches / Tags:** ${repo.branches} / ${repo.tags}`);

  if (summary.totalCommits === 0) {
    lines.push("");
    lines.push("_No commits found for the selected range._");
    return lines.join("\n");
  }

  lines.push("");
  lines.push("## Weekday Activity (UTC)");
  lines.push("");
  lines.push("| Day | Commits |");
  lines.push("| --- | ---: |");
  for (const w of weekdays) {
    lines.push(`| ${w.day} | ${w.count} |`);
  }

  if (contributors.length > 0) {
    lines.push("");
    lines.push("## Top Contributors");
    lines.push("");
    lines.push("| Contributor | Commits | Share | Added | Deleted |");
    lines.push("| --- | ---: | ---: | ---: | ---: |");
    for (const c of contributors) {
      lines.push(`| ${c.name} | ${c.commits} | ${c.share}% | +${c.added} | -${c.deleted} |`);
    }
  }

  if (hotspots.length > 0) {
    lines.push("");
    lines.push("## File Hotspots");
    lines.push("");
    lines.push("| File | Touches | Added | Deleted |");
    lines.push("| --- | ---: | ---: | ---: |");
    for (const h of hotspots) {
      lines.push(`| \`${h.path}\` | ${h.touches} | +${h.added} | -${h.deleted} |`);
    }
  }

  if (commitTypes.length > 0) {
    lines.push("");
    lines.push("## Commit Types");
    lines.push("");
    lines.push("| Type | Count | Share |");
    lines.push("| --- | ---: | ---: |");
    for (const t of commitTypes) {
      lines.push(`| \`${t.type}\` | ${t.count} | ${t.share}% |`);
    }
  }

  return lines.join("\n");
}

/**
 * Format repository report as pretty-printed JSON.
 * @param {ReturnType<import("./analyzer.js").analyzeCommits>} report
 * @returns {string}
 */
export function formatJson(report) {
  return JSON.stringify(report, null, 2);
}
