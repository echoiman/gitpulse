/**
 * Parse positive integer CLI option values.
 * @param {string} flag
 * @param {string | undefined} rawValue
 * @returns {number}
 */
function parsePositiveInt(flag, rawValue) {
  if (rawValue === undefined || rawValue.startsWith("-")) {
    throw new Error(`Missing value for ${flag}`);
  }
  if (!/^\d+$/.test(rawValue)) {
    throw new Error(`Invalid value for ${flag}: "${rawValue}" (expected a positive integer)`);
  }
  const num = Number.parseInt(rawValue, 10);
  if (num <= 0) {
    throw new Error(`Invalid value for ${flag}: ${num} (must be greater than 0)`);
  }
  return num;
}

/**
 * Parse CLI arguments for gitpulse.
 * @param {string[]} argv
 * @returns {{
 *   path: string,
 *   days: number | null,
 *   top: number,
 *   json: boolean,
 *   markdown: boolean,
 *   color: boolean,
 *   help: boolean,
 *   version: boolean
 * }}
 */
export function parseArgs(argv) {
  const options = {
    path: ".",
    days: null,
    top: 5,
    json: false,
    markdown: false,
    color: true,
    help: false,
    version: false,
  };

  let positionalSet = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "-h" || arg === "--help") {
      options.help = true;
    } else if (arg === "-v" || arg === "--version") {
      options.version = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--markdown" || arg === "--md") {
      options.markdown = true;
    } else if (arg === "--no-color") {
      options.color = false;
    } else if (arg === "--days") {
      options.days = parsePositiveInt("--days", argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--days=")) {
      options.days = parsePositiveInt("--days", arg.slice("--days=".length));
    } else if (arg === "--top") {
      options.top = parsePositiveInt("--top", argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--top=")) {
      options.top = parsePositiveInt("--top", arg.slice("--top=".length));
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!positionalSet) {
      options.path = arg;
      positionalSet = true;
    } else {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }
  }

  if (options.json && options.markdown) {
    throw new Error("Options --json and --markdown cannot be used together");
  }

  return options;
}
