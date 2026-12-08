import { COMMIT_DELIMITER, FIELD_SEPARATOR, getRawGitLog, getRepoMetadata } from "./git.js";

const CONVENTIONAL_RE = /^([a-z]+)(?:\([^)]+\))?!?:\s+/i;
const KNOWN_TYPES = new Set([
  "feat",
  "fix",
  "docs",
  "refactor",
  "test",
  "perf",
  "style",
  "build",
  "ci",
  "chore",
]);

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * Parse raw git log output produced with COMMIT_DELIMITER and --numstat.
 * @param {string} rawLog
 * @returns {Array<{
 *   hash: string,
 *   author: string,
 *   email: string,
 *   timestamp: number,
 *   subject: string,
 *   files: Array<{ path: string, added: number, deleted: number }>
 * }>}
 */
export function parseGitLog(rawLog) {
  if (!rawLog || !rawLog.trim()) {
    return [];
  }

  const blocks = rawLog
    .split(COMMIT_DELIMITER)
    .map((block) => block.trim())
    .filter(Boolean);

  const commits = [];

  for (const block of blocks) {
    const lines = block.split(/\r?\n/);
    const header = lines[0];
    if (!header) continue;

    const parts = header.split(FIELD_SEPARATOR);
    if (parts.length < 5) continue;

    const [hash, author, email, rawTimestamp, ...subjectRest] = parts;
    const timestamp = Number.parseInt(rawTimestamp, 10) || 0;
    const subject = subjectRest.join(FIELD_SEPARATOR);
    const files = [];

    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (!line) continue;

      const statParts = line.split("\t");
      if (statParts.length < 3) continue;

      const [rawAdded, rawDeleted, ...pathParts] = statParts;
      const filePath = pathParts.join("\t");
      const added = rawAdded === "-" ? 0 : Number.parseInt(rawAdded, 10) || 0;
      const deleted = rawDeleted === "-" ? 0 : Number.parseInt(rawDeleted, 10) || 0;

      files.push({ path: filePath, added, deleted });
    }

    commits.push({
      hash,
      author,
      email,
      timestamp,
      subject,
      files,
    });
  }

  return commits;
}

/**
 * Classify a commit subject using Conventional Commits prefixes.
 * @param {string} subject
 * @returns {string}
 */
export function classifyCommit(subject) {
  if (!subject) return "other";
  const match = subject.trim().match(CONVENTIONAL_RE);
  if (!match) return "other";
  const prefix = match[1].toLowerCase();
  return KNOWN_TYPES.has(prefix) ? prefix : "other";
}

/**
 * Compute bus factor: minimum top contributors needed for >= 50% of commits.
 * @param {Array<{ commits: number }>} contributors
 * @param {number} totalCommits
 * @returns {number}
 */
export function computeBusFactor(contributors, totalCommits) {
  if (totalCommits <= 0 || contributors.length === 0) {
    return 0;
  }

  const sorted = [...contributors].sort((a, b) => b.commits - a.commits);
  const threshold = totalCommits * 0.5;
  let cumulative = 0;
  let count = 0;

  for (const contributor of sorted) {
    cumulative += contributor.commits;
    count += 1;
    if (cumulative >= threshold) {
      return count;
    }
  }

  return count;
}

/**
 * Analyze parsed commit objects into a structured repository report.
 * @param {ReturnType<typeof parseGitLog>} commits
 * @param {{ top?: number, metadata?: { name?: string, path?: string, branch?: string, branches?: number, tags?: number } }} [options]
 */
export function analyzeCommits(commits, options = {}) {
  const { top = 5, metadata = {} } = options;

  const weekdayCounts = new Array(7).fill(0);
  const hourCounts = new Array(24).fill(0);
  const contributorMap = new Map();
  const fileMap = new Map();
  const typeMap = new Map();
  const activeDaySet = new Set();

  let totalAdded = 0;
  let totalDeleted = 0;
  let minTs = Infinity;
  let maxTs = -Infinity;

  for (const commit of commits) {
    if (commit.timestamp > 0) {
      if (commit.timestamp < minTs) minTs = commit.timestamp;
      if (commit.timestamp > maxTs) maxTs = commit.timestamp;

      const date = new Date(commit.timestamp * 1000);
      const dayKey = date.toISOString().slice(0, 10);
      activeDaySet.add(dayKey);

      // Map Sunday (0) -> 6, Monday (1) -> 0, ..., Saturday (6) -> 5
      const utcDay = date.getUTCDay();
      const monBasedIndex = (utcDay + 6) % 7;
      weekdayCounts[monBasedIndex] += 1;

      hourCounts[date.getUTCHours()] += 1;
    }

    const authorKey = commit.author || "Unknown";
    if (!contributorMap.has(authorKey)) {
      contributorMap.set(authorKey, { name: authorKey, commits: 0, added: 0, deleted: 0 });
    }
    const contributorEntry = contributorMap.get(authorKey);
    contributorEntry.commits += 1;

    const commitType = classifyCommit(commit.subject);
    typeMap.set(commitType, (typeMap.get(commitType) || 0) + 1);

    for (const file of commit.files) {
      totalAdded += file.added;
      totalDeleted += file.deleted;
      contributorEntry.added += file.added;
      contributorEntry.deleted += file.deleted;

      if (!fileMap.has(file.path)) {
        fileMap.set(file.path, { path: file.path, touches: 0, added: 0, deleted: 0 });
      }
      const fileEntry = fileMap.get(file.path);
      fileEntry.touches += 1;
      fileEntry.added += file.added;
      fileEntry.deleted += file.deleted;
    }
  }

  const totalCommits = commits.length;

  const allContributors = Array.from(contributorMap.values())
    .sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name))
    .map((entry) => ({
      ...entry,
      share: totalCommits > 0 ? Number(((entry.commits / totalCommits) * 100).toFixed(1)) : 0,
    }));

  const hotspots = Array.from(fileMap.values())
    .sort((a, b) => b.touches - a.touches || b.added + b.deleted - (a.added + a.deleted) || a.path.localeCompare(b.path))
    .slice(0, top);

  const commitTypes = Array.from(typeMap.entries())
    .map(([type, count]) => ({
      type,
      count,
      share: totalCommits > 0 ? Number(((count / totalCommits) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));

  const weekdays = WEEKDAY_LABELS.map((day, idx) => ({
    day,
    count: weekdayCounts[idx],
  }));

  const hours = hourCounts.map((count, hour) => ({
    hour,
    count,
  }));

  return {
    repo: {
      name: metadata.name ?? "repository",
      path: metadata.path ?? ".",
      branch: metadata.branch ?? "HEAD",
      branches: metadata.branches ?? 0,
      tags: metadata.tags ?? 0,
    },
    summary: {
      totalCommits,
      totalContributors: allContributors.length,
      activeDays: activeDaySet.size,
      firstCommitDate: Number.isFinite(minTs) ? new Date(minTs * 1000).toISOString().slice(0, 10) : null,
      lastCommitDate: Number.isFinite(maxTs) ? new Date(maxTs * 1000).toISOString().slice(0, 10) : null,
      totalAdded,
      totalDeleted,
      busFactor: computeBusFactor(allContributors, totalCommits),
    },
    weekdays,
    hours,
    contributors: allContributors.slice(0, top),
    hotspots,
    commitTypes,
  };
}

/**
 * Run full repository analysis for a local directory.
 * @param {string} repoPath
 * @param {{ days?: number | null, top?: number }} [options]
 */
export function analyzeRepo(repoPath, options = {}) {
  const { days = null, top = 5 } = options;
  const metadata = getRepoMetadata(repoPath);
  const rawLog = getRawGitLog(metadata.path, { days });
  const commits = parseGitLog(rawLog);
  return analyzeCommits(commits, { top, metadata });
}
