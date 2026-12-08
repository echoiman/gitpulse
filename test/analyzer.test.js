import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  analyzeCommits,
  analyzeRepo,
  classifyCommit,
  computeBusFactor,
  parseGitLog,
} from "../src/analyzer.js";
import { parseArgs } from "../src/args.js";
import { formatJson, formatMarkdown, formatTerminal } from "../src/formatter.js";
import { COMMIT_DELIMITER, FIELD_SEPARATOR } from "../src/git.js";

test("parseArgs parses defaults and supported flags", () => {
  assert.deepEqual(parseArgs([]), {
    path: ".",
    days: null,
    top: 5,
    json: false,
    markdown: false,
    color: true,
    help: false,
    version: false,
  });

  assert.deepEqual(parseArgs(["./repo", "--days", "14", "--top=3", "--json", "--no-color"]), {
    path: "./repo",
    days: 14,
    top: 3,
    json: true,
    markdown: false,
    color: false,
    help: false,
    version: false,
  });

  assert.equal(parseArgs(["--md"]).markdown, true);
  assert.equal(parseArgs(["-h"]).help, true);
  assert.equal(parseArgs(["-v"]).version, true);
});

test("parseArgs rejects invalid arguments and conflicting formats", () => {
  assert.throws(() => parseArgs(["--unknown"]), /Unknown option/);
  assert.throws(() => parseArgs(["--days", "0"]), /must be greater than 0/);
  assert.throws(() => parseArgs(["--top", "abc"]), /expected a positive integer/);
  assert.throws(() => parseArgs(["--json", "--markdown"]), /cannot be used together/);
});

test("parseGitLog handles normal commits, binary files, and empty input", () => {
  assert.deepEqual(parseGitLog(""), []);

  const raw = [
    COMMIT_DELIMITER,
    `aaa111${FIELD_SEPARATOR}Alice${FIELD_SEPARATOR}alice@example.com${FIELD_SEPARATOR}1700000000${FIELD_SEPARATOR}feat: add parser`,
    "10\t2\tsrc/index.js",
    "-\t-\tassets/logo.png",
    COMMIT_DELIMITER,
    `bbb222${FIELD_SEPARATOR}Bob${FIELD_SEPARATOR}bob@example.com${FIELD_SEPARATOR}1700086400${FIELD_SEPARATOR}fix(cli): handle empty repo`,
    "4\t1\tsrc/index.js",
  ].join("\n");

  const parsed = parseGitLog(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].author, "Alice");
  assert.deepEqual(parsed[0].files, [
    { path: "src/index.js", added: 10, deleted: 2 },
    { path: "assets/logo.png", added: 0, deleted: 0 },
  ]);
  assert.equal(parsed[1].files[0].added, 4);
});

test("classifyCommit recognizes Conventional Commits and fallbacks", () => {
  assert.equal(classifyCommit("feat: add dark mode"), "feat");
  assert.equal(classifyCommit("fix(auth)!: rotate token"), "fix");
  assert.equal(classifyCommit("DOCS: update readme"), "docs");
  assert.equal(classifyCommit("unknown(scope): custom"), "other");
  assert.equal(classifyCommit("Initial commit"), "other");
});

test("computeBusFactor handles empty, single, and balanced contributors", () => {
  assert.equal(computeBusFactor([], 0), 0);
  assert.equal(computeBusFactor([{ commits: 5 }], 5), 1);
  assert.equal(
    computeBusFactor([{ commits: 4 }, { commits: 3 }, { commits: 3 }], 10),
    2
  );
});

test("analyzeCommits aggregates metrics, weekdays, hours, hotspots, and formatters", () => {
  // 2026-01-05T10:00:00Z is Monday (1767607200)
  // 2026-01-06T15:00:00Z is Tuesday (1767711600)
  const commits = [
    {
      hash: "h1",
      author: "Alice",
      email: "a@example.com",
      timestamp: 1767607200,
      subject: "feat: init",
      files: [{ path: "a.js", added: 20, deleted: 0 }],
    },
    {
      hash: "h2",
      author: "Bob",
      email: "b@example.com",
      timestamp: 1767711600,
      subject: "fix: edge case",
      files: [
        { path: "a.js", added: 5, deleted: 3 },
        { path: "b.js", added: 10, deleted: 2 },
      ],
    },
  ];

  const report = analyzeCommits(commits, {
    top: 5,
    metadata: { name: "demo", path: "/tmp/demo", branch: "main", branches: 1, tags: 0 },
  });

  assert.equal(report.summary.totalCommits, 2);
  assert.equal(report.summary.totalContributors, 2);
  assert.equal(report.summary.activeDays, 2);
  assert.equal(report.summary.totalAdded, 35);
  assert.equal(report.summary.totalDeleted, 5);
  assert.equal(report.summary.busFactor, 1);
  assert.equal(report.summary.firstCommitDate, "2026-01-05");
  assert.equal(report.summary.lastCommitDate, "2026-01-06");
  assert.equal(report.weekdays[0].day, "Mon");
  assert.equal(report.weekdays[0].count, 1);
  assert.equal(report.weekdays[1].day, "Tue");
  assert.equal(report.weekdays[1].count, 1);
  assert.equal(report.hours[10].count, 1);
  assert.equal(report.hours[15].count, 1);
  assert.equal(report.hotspots[0].path, "a.js");
  assert.equal(report.hotspots[0].touches, 2);

  const term = formatTerminal(report, { color: false });
  assert.match(term, /GitPulse — demo \(main\)/);
  assert.match(term, /a\.js/);

  const md = formatMarkdown(report);
  assert.match(md, /# GitPulse Report: `demo`/);
  assert.match(md, /\| `a\.js` \| 2 \| \+25 \| -3 \|/);

  const jsonParsed = JSON.parse(formatJson(report));
  assert.equal(jsonParsed.summary.totalCommits, 2);
});

test("analyzeRepo integration test on a real temporary git repository", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gitpulse-test-"));
  try {
    execFileSync("git", ["init", "-b", "main"], { cwd: tmpDir, stdio: "ignore" });

    fs.writeFileSync(path.join(tmpDir, "app.js"), "console.log('hi');\n");
    execFileSync("git", ["add", "app.js"], { cwd: tmpDir, stdio: "ignore" });
    execFileSync(
      "git",
      ["-c", "user.name=Alice", "-c", "user.email=alice@example.com", "commit", "-m", "feat: initial app"],
      { cwd: tmpDir, stdio: "ignore" }
    );

    fs.writeFileSync(path.join(tmpDir, "app.js"), "console.log('hello');\nconsole.log('world');\n");
    execFileSync("git", ["add", "app.js"], { cwd: tmpDir, stdio: "ignore" });
    execFileSync(
      "git",
      ["-c", "user.name=Alice", "-c", "user.email=alice@example.com", "commit", "-m", "fix: update greeting"],
      { cwd: tmpDir, stdio: "ignore" }
    );

    const report = analyzeRepo(tmpDir);
    assert.equal(report.repo.branch, "main");
    assert.equal(report.summary.totalCommits, 2);
    assert.equal(report.summary.totalContributors, 1);
    assert.equal(report.summary.totalAdded, 3);
    assert.equal(report.summary.totalDeleted, 1);
    assert.equal(report.hotspots[0].path, "app.js");
    assert.equal(report.hotspots[0].touches, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
