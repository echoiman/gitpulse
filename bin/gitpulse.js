#!/usr/bin/env node

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyzeRepo } from "../src/analyzer.js";
import { parseArgs } from "../src/args.js";
import { formatJson, formatMarkdown, formatTerminal } from "../src/formatter.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgPath = path.resolve(__dirname, "..", "package.json");

function getVersion() {
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  return pkg.version || "0.0.0";
}

function getHelpText() {
  return [
    "gitpulse - Instant Git repository analytics from your terminal",
    "",
    "Usage:",
    "  gitpulse [path] [options]",
    "",
    "Options:",
    "  --days <n>         Analyze commits from the last N days",
    "  --top <n>          Number of top contributors & hotspots (default: 5)",
    "  --json             Output structured JSON report",
    "  --markdown, --md   Output GitHub-flavored Markdown report",
    "  --no-color         Disable ANSI terminal colors",
    "  -h, --help         Show this help message",
    "  -v, --version      Show version number",
  ].join("\n");
}

function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(getHelpText());
    return;
  }

  if (options.version) {
    console.log(getVersion());
    return;
  }

  const report = analyzeRepo(options.path, {
    days: options.days,
    top: options.top,
  });

  if (options.json) {
    console.log(formatJson(report));
  } else if (options.markdown) {
    console.log(formatMarkdown(report));
  } else {
    const colorEnabled = options.color && Boolean(process.stdout.isTTY);
    console.log(formatTerminal(report, { color: colorEnabled }));
  }
}

try {
  main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  const prefix = process.stderr.isTTY ? "\x1b[31mError:\x1b[0m" : "Error:";
  console.error(`${prefix} ${message}`);
  process.exitCode = 1;
}
