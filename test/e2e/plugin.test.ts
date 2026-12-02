import { describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import plugin from "../../src/index.js";
import {
  makePluginHarness,
  makeRoot,
  makeToolContext,
  pathExists,
  type FakeEditor,
} from "../helpers.js";
import { runtimeRoots } from "../setup-runtime.js";

type Harness = ReturnType<typeof makePluginHarness>;
type Loaded = Harness & { root: string };
type Tool = FakeEditor["tools"][number];
interface ToolResult { metadata: Record<string, unknown>; content: string }
type Started = Harness & { cleanup: () => void };

interface TestCase {
  name: string;
  run: () => Promise<void>;
}

interface BackgroundCase {
  name: string;
  prefix: string;
  body: string;
  options: (root: string, dir: string) => Record<string, unknown>;
  envFile?: string;
  input?: Record<string, unknown>;
  expected: Record<string, unknown>;
  check?: (result: ToolResult) => void;
}

/**
 * Creates a temporary root and registers it for teardown.
 *
 * @param prefix -
 * @returns
 */
async function trackedRoot(prefix: string = "fs-plugin-test-"): Promise<string> {
  const root: string = await makeRoot(prefix);
  runtimeRoots().push(root);
  return root;
}

/**
 * Creates a harness for an existing root and starts the plugin.
 *
 * @param root -
 * @param options -
 * @returns
 */
async function start(root: string, options: Record<string, unknown> = {}): Promise<Started> {
  const harness: Harness = makePluginHarness(root, options);
  const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
  return { ...harness, cleanup };
}

/**
 * Sets up the plugin against a fresh sandbox and returns its harness.
 *
 * @param options -
 * @returns
 */
async function load(options: Record<string, unknown> = {}): Promise<Loaded> {
  const root: string = await trackedRoot();
  const { cleanup: _cleanup, ...harness }: Started = await start(root, options);
  return { root, ...harness };
}

/**
 * Creates a real temporary command directory.
 *
 * @param prefix -
 * @returns
 */
const makeCommandPath = async (prefix: string): Promise<string> => fs.realpath(await trackedRoot(prefix));

/**
 * Writes an executable Node probe script into a command directory.
 *
 * @param dir -
 * @param body -
 * @returns
 */
async function writeProbe(dir: string, body: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  const file: string = path.join(dir, "fs-command-probe");
  await fs.writeFile(
    file,
    `#!${process.execPath}\n${body}\n`,
    { mode: 0o755 },
  );
  await fs.chmod(file, 0o755);
}

/**
 * Finds a registered tool by name.
 *
 * @param editor -
 * @param name -
 * @returns
 */
function findTool(editor: FakeEditor, name: string): Tool | undefined {
  return editor.tools.find((entry: Tool): boolean => entry.name === name);
}

/**
 * Executes a registered tool with the fake tool context.
 *
 * @param editor -
 * @param name -
 * @param input -
 * @returns
 */
async function runTool(editor: FakeEditor, name: string, input: unknown): Promise<ToolResult> {
  const tool: Tool | undefined = findTool(editor, name);
  return (await tool?.execute(input, makeToolContext())) as ToolResult;
}

/**
 * Executes a Node one-liner through the command tool.
 *
 * @param editor -
 * @param script -
 * @returns
 */
function runNode(editor: FakeEditor, script: string): Promise<ToolResult> {
  return runTool(editor, "command", { command: "node", args: ["-e", script] });
}

/**
 * Waits for a background job to finish.
 *
 * @param editor -
 * @param jobId -
 * @returns
 */
const waitJob = async (editor: FakeEditor, jobId: string): Promise<ToolResult> => {
  return (await findTool(editor, "job")?.execute({ id: jobId, wait: true, timeoutMs: 5000 }, makeToolContext())) as ToolResult;
};

/**
 * Asserts that plugin setup rejects the provided options.
 *
 * @param root -
 * @param options -
 * @param pattern -
 * @returns
 */
async function expectSetupRejection(
  root: string,
  options: Record<string, unknown>,
  pattern: RegExp,
): Promise<void> {
  const harness: Harness = makePluginHarness(root, options);
  await expect(plugin.setup(harness.context as never)).rejects.toThrow(pattern);
}

/**
 * Asserts that plugin setup rejects each value for one option.
 *
 * @param root -
 * @param option -
 * @param values -
 * @param pattern -
 * @returns
 */
async function expectOptionRejections(
  root: string,
  option: string,
  values: Iterable<unknown>,
  pattern: RegExp,
): Promise<void> {
  for (const value of values) {
    await expectSetupRejection(root, { [option]: value }, pattern);
  }
}

/**
 * Builds command plugin options with a job directory.
 *
 * @param root -
 * @param dir -
 * @param extra -
 * @returns
 */
function jobOptions(root: string, dir: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    commandPaths: [dir],
    jobDir: path.join(root, "jobs"),
    ...extra,
  };
}

/**
 * Registers test cases.
 *
 * @param cases -
 * @returns
 */
function register(cases: Iterable<TestCase>): void {
  for (const testCase of cases) {
    it(testCase.name, testCase.run);
  }
}

/**
 * Converts a background command case into a test case.
 *
 * @param testCase -
 * @returns
 */
const backgroundCase = (testCase: BackgroundCase): TestCase => ({
  name: testCase.name,
  run: async (): Promise<void> => {
    await runBackgroundCase(await trackedRoot(), testCase);
  },
});

/**
 * Runs one background command case through the command and job tools.
 *
 * @param root -
 * @param testCase -
 * @returns
 */
async function runBackgroundCase(root: string, testCase: BackgroundCase): Promise<void> {
  const dir: string = await makeCommandPath(testCase.prefix);
  await writeProbe(dir, testCase.body);
  if (testCase.envFile !== undefined) {
    await fs.writeFile(path.join(root, ".env"), testCase.envFile);
  }
  const { editor, cleanup }: Started = await start(root, testCase.options(root, dir));
  try {
    const started: { content: string } = (await findTool(editor, "command")?.execute(
      { command: "fs-command-probe", background: true, ...testCase.input },
      makeToolContext(),
    )) as { content: string };
    const payload: { jobId: string } = JSON.parse(started.content) as { jobId: string };
    const waited: ToolResult = await waitJob(editor, payload.jobId);
    expect(JSON.parse(waited.content)).toMatchObject(testCase.expected);
    testCase.check?.(waited);
    expect(waited.metadata).toMatchObject({ ok: true, state: "completed" });
  } finally {
    cleanup();
  }
}

const BACKGROUND_CASES: readonly BackgroundCase[] = [
  { name: "passes env-file entries to a background command", prefix: "fs-command-plugin-env-file-bg-", body: 'process.stdout.write(process.env.FS_BACKGROUND_FILE ?? "missing")', envFile: "FS_BACKGROUND_FILE=file-env\n", options: (root: string, dir: string): Record<string, unknown> => jobOptions(root, dir, { commandEnvFiles: [".env"] }), expected: { stdout: "file-env", exitCode: 0 } },
  { name: "resolves a background command from a configured command path", prefix: "fs-command-plugin-", body: 'process.stdout.write("background")', options: (root: string, dir: string): Record<string, unknown> => jobOptions(root, dir), expected: { stdout: "background", exitCode: 0 } },
  { name: "passes configured environment entries to a background command", prefix: "fs-command-plugin-env-", body: 'process.stdout.write(process.env.FS_BACKGROUND_MARKER ?? "missing")', options: (root: string, dir: string): Record<string, unknown> => jobOptions(root, dir, { commandEnvVars: { FS_BACKGROUND_MARKER: "background-env" } }), expected: { stdout: "background-env", exitCode: 0 } },
  {
    name: "passes per-call environment overlays to a background command",
    prefix: "fs-command-plugin-env-call-",
    body: 'process.stdout.write(JSON.stringify({ marker: process.env.FS_BACKGROUND_MARKER, keep: process.env.FS_BACKGROUND_KEEP, only: process.env.FS_BACKGROUND_ONLY }))',
    options: (root: string, dir: string): Record<string, unknown> => jobOptions(root, dir, {
      commandEnvVars: {
        FS_BACKGROUND_MARKER: "background-env",
        FS_BACKGROUND_KEEP: "background-keep",
      },
    }),
    input: {
      envVars: { FS_BACKGROUND_MARKER: "call-env", FS_BACKGROUND_ONLY: "call-only" },
    },
    expected: {
      stdout: JSON.stringify({
        marker: "call-env",
        keep: "background-keep",
        only: "call-only",
      }),
      exitCode: 0,
    },
    check: (result: ToolResult): void => {
      expect(JSON.stringify(result.metadata)).not.toContain("call-env");
    },
  },
];

const REGISTRATION_CASES: TestCase[] = [
  { name: "fails when no root can be determined", run: async (): Promise<void> => {
    const harness: Harness = makePluginHarness("");
    harness.context.location = { project: { canonical: "" }, directory: "" };
    await expect(plugin.setup(harness.context as never)).rejects.toThrow(/sandbox root/);
  } },
  { name: "registers the fs namespace and native tools", run: async (): Promise<void> => {
    const { editor }: Loaded = await load();
    expect(editor.namespaceValue).toMatchObject({ name: "fs" });
    expect(editor.tools.map((tool: Tool) : string => tool.name)).toEqual(
      expect.arrayContaining([
        "mkdir",
        "rmdir",
        "rm",
        "cp",
        "mv",
        "pipe",
      ]),
    );
    const mkdir: Tool | undefined = findTool(editor, "mkdir");
    expect(mkdir?.options).toMatchObject({
      namespace: "fs",
      permission: "fs_mkdir",
    });
    const command: Tool | undefined = findTool(editor, "command");
    expect(
      (command?.input as { properties?: Record<string, unknown> }).properties,
    ).toHaveProperty("envVars");
    expect((command?.input as { additionalProperties?: unknown }).additionalProperties).toBe(
      false,
    );
  } },
  { name: "uses the session location as the root, ignoring a root option", run: async (): Promise<void> => {
    const root: string = await trackedRoot();
    const elsewhere: string = await trackedRoot();
    const { editor }: Started = await start(root, { root: elsewhere });
    const result: ToolResult = await runTool(editor, "mkdir", { path: "one", verbose: true });
    expect(result.metadata.bytes).toBeGreaterThan(0);
    expect(await pathExists(path.join(root, "one"))).toBe(true);
    expect(await pathExists(path.join(elsewhere, "one"))).toBe(false);
  } },
  { name: "rejects invalid concurrency", run: async (): Promise<void> => {
    const root: string = await trackedRoot();
    await expectSetupRejection(root, { concurrency: 0 }, /concurrency/);
  } },
  { name: "rejects invalid commandPaths", run: async (): Promise<void> => {
    const root: string = await trackedRoot();
    await expectOptionRejections(root, "commandPaths", ["nope", [""], ["relative/bin"], [root]], /commandPaths/);
  } },
  { name: "rejects invalid commandEnvVars", run: async (): Promise<void> => {
    const root: string = await trackedRoot();
    await expectOptionRejections(root, "commandEnvVars", ["nope", null, [], { PATH: "/tmp/bin" }, { TMPDIR: "/tmp" }, { "1BAD": "x" }, { FS_BAD: 1 }, { FS_BAD: "x\0y" }], /commandEnvVars/);
  } },
  { name: "rejects commandPaths inside the filesystem root project", run: async (): Promise<void> => {
    await expectSetupRejection("/", { commandPaths: ["/tmp"] }, /project root or inside/);
  } },
  { name: "rejects invalid commandEnvFiles", run: async (): Promise<void> => {
    const root: string = await trackedRoot();
    await expectOptionRejections(root, "commandEnvFiles", ["nope", null, [""], [1], ["a\0b"]], /commandEnvFiles/);
  } },
  { name: "resolves a relative commandEnvFiles path against the project root", run: async (): Promise<void> => {
    const root: string = await trackedRoot();
    const dir: string = await makeCommandPath("fs-command-plugin-env-file-");
    await writeProbe(dir, 'process.stdout.write(process.env.FS_RELATIVE_ENV ?? "missing")');
    await fs.writeFile(path.join(root, ".env"), "FS_RELATIVE_ENV=relative-ok\n");
    const { editor, cleanup }: Started = await start(root, {
      commandPaths: [dir],
      commandEnvFiles: [".env"],
    });
    try {
      const result: ToolResult = await runTool(editor, "command", { command: "fs-command-probe" });
      expect(JSON.parse(result.content)).toMatchObject({ stdout: "relative-ok", exitCode: 0 });
    } finally {
      cleanup();
    }
  } },
  { name: "fails a command per call, before spawn, when a configured env file is missing", run: async (): Promise<void> => {
    const root: string = await trackedRoot();
    const marker: string = path.join(root, "spawned-missing-env");
    await fs.writeFile(path.join(root, ".env"), "FS_PRESENT=1\n");
    const { editor, cleanup }: Started = await start(root, {
      commandEnvFiles: [
        ".env",
        "missing.env",
        "missing.env",
      ],
    });
    try {
      const result: ToolResult = await runNode(editor, `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")`);
      expect(result.content).toMatch(/^ERROR: commandEnvFiles\[1\] \(".*missing\.env"\)/);
      expect(result.metadata).toMatchObject({ ok: false, code: "not-found" });
      expect(await pathExists(marker)).toBe(false);
    } finally {
      cleanup();
    }
  } },
];

const EXECUTION_CASES = [
  { name: "executes mkdir and returns model-visible content", run: async (): Promise<void> => {
    const { root, editor }: Loaded = await load();
    const result: ToolResult = await runTool(editor, "mkdir", { path: "one", verbose: true });
    expect(result.content).toContain("Directory created");
    expect(result.metadata.ok).toBe(true);
    expect(await pathExists(path.join(root, "one"))).toBe(true);
  } },
  { name: "returns an ERROR result for invalid arguments", run: async (): Promise<void> => {
    const { editor }: Loaded = await load();
    const result: ToolResult = await runTool(editor, "mkdir", { path: "" });
    expect(result.content).toMatch(/^ERROR:/);
    expect(result.metadata).toMatchObject({ ok: false, code: "invalid" });
  } },
  { name: "rejects malformed envVars without echoing the key or value", run: async (): Promise<void> => {
    const { editor, permissionRequests }: Loaded = await load();
    const result: ToolResult = await runTool(editor, "command", {
      command: "node",
      args: ["-e", "process.stdout.write('ran')"],
      envVars: { "TOPSECRET\nKEY": { TOPSECRETVALUE: true } },
    });
    expect(result.content).toMatch(/^ERROR:/);
    expect(result.content).not.toContain("TOPSECRET");
    expect(result.content).not.toContain("TOPSECRETVALUE");
    expect(result.metadata).toMatchObject({ ok: false, code: "invalid" });
    expect(permissionRequests).toEqual([]);
  } },
  { name: "returns a BLOCKED result for sandbox hard stops", run: async (): Promise<void> => {
    const { editor }: Loaded = await load();
    const result: ToolResult = await runTool(editor, "rm", { paths: ["."], recursive: true });
    expect(result.content).toMatch(/^BLOCKED:/);
    expect(result.metadata).toMatchObject({ blocked: true, code: "outside" });
  } },
  { name: "executes a pipe with per-stage permission gates", run: async (): Promise<void> => {
    const { editor }: Loaded = await load();
    const result: ToolResult = await runTool(editor, "pipe", {
      input: "b\na\n",
      stages: [{ tool: "sort" }, { tool: "uniq" }],
    });
    expect(result.content).toBe("a\nb\n");
    expect(result.metadata.ok).toBe(true);
  } },
  { name: "gates an internal target by its sandbox-relative resource", run: async (): Promise<void> => {
    const { root, editor, permissionRequests }: Loaded = await load();
    const file: string = path.join(root, "resource.txt");
    await fs.writeFile(file, "x");
    const result: ToolResult = await runTool(editor, "stat", { path: "resource.txt" });
    expect(result.metadata.ok).toBe(true);
    expect(permissionRequests).toEqual([expect.objectContaining({
      action: "fs_stat",
      resources: ["resource.txt"],
    })]);
  } },
] satisfies TestCase[];

describe("plugin registration", () : void => {
  register([...REGISTRATION_CASES, ...BACKGROUND_CASES.map(backgroundCase)]);
});

describe("plugin execution", () : void => {
  register(EXECUTION_CASES);

  it("propagates permission denials", async () : Promise<void> => {
    const root: string = await trackedRoot();
    const harness: Harness = makePluginHarness(root);
    harness.context.permission.assert = async (): Promise<never> => {
      throw new Error("denied");
    };
    await plugin.setup(harness.context as never);
    await expect(runTool(harness.editor, "mkdir", { path: "one" })).rejects.toThrow("denied");
  });
});
