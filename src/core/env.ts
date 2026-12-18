import { FsError } from "./errors.js";

/** POSIX-style environment variable names only; no `=` or NUL can occur. */
export const ENV_NAME: RegExp = /^[A-Za-z_][A-Za-z0-9_]*$/u;

/** Names the plugin owns, so a configuration cannot break resolution or sandboxing. */
const MANAGED_ENV_NAMES: ReadonlySet<string> = new Set(["PATH", "TMPDIR"]);

/** Default label for a command environment map. */
const DEFAULT_ENV_LABEL: string = "commandEnvVars";

/**
 * Rejects a raw environment value that is not a plain object.
 *
 * @param raw -
 * @param label -
 * @returns
 */
const isRecord = function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};
/**
 * Rejects a raw environment value that is not a plain object.
 *
 * @param raw -
 * @param label -
 * @returns
 */
const assertEnvMap = function assertEnvMap(raw: unknown, label: string): Record<string, unknown> {
  if (!isRecord(raw)) {
    throw new FsError(
      `${label} must be an object mapping environment variable names to string values.`,
      "invalid",
    );
  }
  return raw;
};

/**
 * Validates one environment entry and returns its value.
 *
 * @param name -
 * @param value -
 * @param label -
 * @returns
 */
const assertEnvEntry = function assertEnvEntry(name: string, value: unknown, label: string): string {
  if (!ENV_NAME.test(name)) {
    // Do not echo the supplied key: it can be malformed or carry sensitive text.
    throw new FsError(`${label} contains an invalid environment variable name.`, "invalid");
  }
  if (MANAGED_ENV_NAMES.has(name)) {
    throw new FsError(`${label} cannot set ${name}; the plugin manages it.`, "invalid");
  }
  if (typeof value !== "string") {
    throw new FsError(`${label}.${name} must be a string.`, "invalid");
  }
  if (value.includes("\0")) {
    throw new FsError(`${label}.${name} must not contain NUL bytes.`, "invalid");
  }
  return value;
};

/**
 * Validate an environment entry map and return its entries. The same rules
 * apply to the plugin `commandEnvVars` option, the per-invocation `envVars`
 * argument, and every entry parsed from a `commandEnvFiles` file; `label`
 * names the field or file in diagnostics.
 *
 * It is a closed object of environment-name keys to string values. Values are
 * never echoed in an error, because they may carry credentials. NUL bytes are
 * rejected because they cannot reach a child environment intact. `PATH` and
 * `TMPDIR` are rejected because `commandPaths` owns lookup/PATH and the tool
 * owns each child's private temp directory. Empty values are accepted and set
 * the variable to the empty string; they do not unset or remove it.
 *
 * @param raw -
 * @param label -
 * @returns
 */
export const resolveCommandEnvVars = function resolveCommandEnvVars(
  raw: unknown,
  label: string = DEFAULT_ENV_LABEL,
): Record<string, string> {
  if (typeof raw === "undefined") {return {};}
  const entries: [string, string][] = [];
  const rawEntries: [string, unknown][] = Object.entries(assertEnvMap(raw, label));
  for (const [name, value] of rawEntries) {
    entries.push([
      name,
      assertEnvEntry(
        name,
        value,
        label,
      ),
    ]);
  }
  return Object.fromEntries(entries);
};
