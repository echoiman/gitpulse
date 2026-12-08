import { execFileSync } from "node:child_process";
import path from "node:path";

export const COMMIT_DELIMITER = "---GITPULSE-COMMIT---";
export const FIELD_SEPARATOR = "\x1f";

const GIT_ENV = {
  ...process.env,
  LC_ALL: "C",
};

/**
 * Execute a git command safely without shell interpolation.
 * @param {string} cwd
 * @param {string[]} args
 * @returns {string}
 */
function runGit(cwd, args) {
  return execFileSync("git", ["-c", "core.quotepath=false", ...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024,
    env: GIT_ENV,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/**
 * Retrieve repository metadata and verify the directory is a Git work tree.
 * @param {string} repoPath
 * @returns {{ name: string, path: string, branch: string, branches: number, tags: number }}
 */
export function getRepoMetadata(repoPath) {
  const resolved = path.resolve(repoPath);

  let insideWorkTree = "";
  try {
    insideWorkTree = runGit(resolved, ["rev-parse", "--is-inside-work-tree"]).trim();
  } catch {
    throw new Error(`Not a Git repository: ${resolved}`);
  }

  if (insideWorkTree !== "true") {
    throw new Error(`Not a Git working tree: ${resolved}`);
  }

  const rootPath = path.resolve(runGit(resolved, ["rev-parse", "--show-toplevel"]).trim());

  let branch = "HEAD";
  try {
    branch = runGit(rootPath, ["rev-parse", "--abbrev-ref", "HEAD"]).trim() || "HEAD";
  } catch {
    // Unborn HEAD (empty repo with no commits yet)
    try {
      const symRef = runGit(rootPath, ["symbolic-ref", "--short", "HEAD"]).trim();
      if (symRef) branch = symRef;
    } catch {
      branch = "HEAD";
    }
  }

  const branchList = runGit(rootPath, ["branch", "--list"])
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const tagList = runGit(rootPath, ["tag", "--list"])
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    name: path.basename(rootPath),
    path: rootPath,
    branch,
    branches: branchList.length,
    tags: tagList.length,
  };
}

/**
 * Fetch raw delimited git log output with numstat.
 * @param {string} repoPath
 * @param {{ days?: number | null }} [options]
 * @returns {string}
 */
export function getRawGitLog(repoPath, options = {}) {
  const { days = null } = options;
  const format = `${COMMIT_DELIMITER}%n%H%x1f%an%x1f%ae%x1f%at%x1f%s`;
  const args = ["log", `--format=${format}`, "--numstat"];

  if (typeof days === "number" && days > 0) {
    args.push(`--since=${days}.days.ago`);
  }

  try {
    return runGit(repoPath, args);
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr) : "";
    if (
      stderr.includes("does not have any commits yet") ||
      stderr.includes("your current branch") && stderr.includes("does not have any commits")
    ) {
      return "";
    }
    throw err;
  }
}
