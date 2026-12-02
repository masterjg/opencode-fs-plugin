import { afterEach, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import plugin from "../../src/index.js";
import { makePluginHarness, makeRoot, makeToolContext, pathExists } from "../helpers.js";

const roots: string[] = [];

afterEach(async () : Promise<void> => {
  const sourceRoot: Iterable<string> = roots.splice(0);
  for (const root of sourceRoot) await fs.rm(root, { recursive: true, force: true });
});

/**
 * Sets up the plugin against a fresh sandbox and returns its harness.
 *
 * @param {Record<string, unknown>} [options]
 * @returns {Promise<{ root: string } & ReturnType<typeof makePluginHarness>>}
 */
async function load(
  options: Record<string, unknown> = {},
): Promise<{ root: string } & ReturnType<typeof makePluginHarness>> {
  const root: string = await makeRoot();
  roots.push(root);
  const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, options);
  await plugin.setup(harness.context as never);
  return { root, ...harness };
}

/**
 * Creates a real temporary command directory.
 *
 * @param {string} prefix
 * @returns {Promise<string>}
 */
async function makeCommandPath(prefix: string): Promise<string> {
  const dir: string = await makeRoot(prefix);
  roots.push(dir);
  return fs.realpath(dir);
}

/**
 * Writes an executable Node probe script into a command directory.
 *
 * @param {string} dir
 * @param {string} name
 * @param {string} body
 * @returns {Promise<void>}
 */
async function writeProbe(dir: string, name: string, body: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  const file: string = path.join(dir, name);
  await fs.writeFile(
    file,
    `#!${process.execPath}\n${body}\n`,
    { mode: 0o755 },
  );
  await fs.chmod(file, 0o755);
}

describe("plugin registration", () : void => {
  it("registers the fs namespace and native tools", async () : Promise<void> => {
    const { editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    expect(editor.namespaceValue).toMatchObject({ name: "fs" });
    expect(editor.tools.map((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : string => tool.name)).toEqual(
      expect.arrayContaining([
        "mkdir",
        "rmdir",
        "rm",
        "cp",
        "mv",
        "pipe",
      ]),
    );
    const mkdir: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "mkdir");
    expect(mkdir?.options).toMatchObject({
      namespace: "fs",
      permission: "fs_mkdir",
    });
    const command: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "command");
    expect(
      (command?.input as { properties?: Record<string, unknown> }).properties,
    ).toHaveProperty("envVars");
    expect((command?.input as { additionalProperties?: unknown }).additionalProperties).toBe(
      false,
    );
  });

  it("fails when no root can be determined", async () : Promise<void> => {
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness("");
    harness.context.location = { project: { canonical: "" }, directory: "" };
    await expect(plugin.setup(harness.context as never)).rejects.toThrow(/sandbox root/);
  });

  it("uses the session location as the root, ignoring a root option", async () : Promise<void> => {
    const root: string = await makeRoot();
    const elsewhere: string = await makeRoot();
    roots.push(root, elsewhere);
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, { root: elsewhere });
    await plugin.setup(harness.context as never);
    const mkdir: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "mkdir");
    const result: { content: string; metadata: Record<string, unknown>; } = (await mkdir?.execute({ path: "one", verbose: true }, makeToolContext())) as {
      content: string;
      metadata: Record<string, unknown>;
    };
    expect(result.metadata.bytes).toBeGreaterThan(0);
    expect(await pathExists(path.join(root, "one"))).toBe(true);
    expect(await pathExists(path.join(elsewhere, "one"))).toBe(false);
  });

  it("rejects invalid concurrency", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, { concurrency: 0 });
    await expect(plugin.setup(harness.context as never)).rejects.toThrow(/concurrency/);
  });

  it("rejects invalid commandPaths", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sourceCommandPaths: Iterable<string | string[]> = [
      "nope",
      [""],
      ["relative/bin"],
      [root],
    ];
    for (const commandPaths of sourceCommandPaths) {
      const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, { commandPaths });
      await expect(plugin.setup(harness.context as never)).rejects.toThrow(/commandPaths/);
    }
  });

  it("rejects invalid commandEnvVars", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sourceCommandEnvVars: Iterable<string | never[] | { PATH: string; TMPDIR?: never; "1BAD"?: never; FS_BAD?: never; } | { TMPDIR: string; PATH?: never; "1BAD"?: never; FS_BAD?: never; } | { "1BAD": string; PATH?: never; TMPDIR?: never; FS_BAD?: never; } | { FS_BAD: number; PATH?: never; TMPDIR?: never; "1BAD"?: never; } | { FS_BAD: string; PATH?: never; TMPDIR?: never; "1BAD"?: never; } | null> = [
      "nope",
      null,
      [],
      { PATH: "/tmp/bin" },
      { TMPDIR: "/tmp" },
      { "1BAD": "x" },
      { FS_BAD: 1 },
      { FS_BAD: "x\0y" },
    ];
    for (const commandEnvVars of sourceCommandEnvVars) {
      const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, { commandEnvVars });
      await expect(plugin.setup(harness.context as never)).rejects.toThrow(/commandEnvVars/);
    }
  });

  it("rejects commandPaths inside the filesystem root project", async () : Promise<void> => {
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness("/", { commandPaths: ["/tmp"] });
    await expect(plugin.setup(harness.context as never)).rejects.toThrow(
      /project root or inside/,
    );
  });

  it("rejects invalid commandEnvFiles", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const sourceCommandEnvFiles: Iterable<string | string[] | number[] | null> = [
      "nope",
      null,
      [""],
      [1],
      ["a\0b"],
    ];
    for (const commandEnvFiles of sourceCommandEnvFiles) {
      const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, { commandEnvFiles });
      await expect(plugin.setup(harness.context as never)).rejects.toThrow(/commandEnvFiles/);
    }
  });

  it("resolves a relative commandEnvFiles path against the project root", async () : Promise<void> => {
    const root: string = await makeRoot();
    const dir: string = await makeCommandPath("fs-command-plugin-env-file-");
    await writeProbe(
      dir,
      "fs-command-probe",
      'process.stdout.write(process.env.FS_RELATIVE_ENV ?? "missing")',
    );
    roots.push(root);
    await fs.writeFile(path.join(root, ".env"), "FS_RELATIVE_ENV=relative-ok\n");
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, {
      commandPaths: [dir],
      commandEnvFiles: [".env"],
    });
    const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
    try {
      const command: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "command");
      const result: { content: string; metadata: Record<string, unknown>; } = (await command?.execute(
        { command: "fs-command-probe" },
        makeToolContext(),
      )) as { content: string; metadata: Record<string, unknown> };
      expect(JSON.parse(result.content)).toMatchObject({ stdout: "relative-ok", exitCode: 0 });
    } finally {
      cleanup();
    }
  });

  it("passes env-file entries to a background command", async () : Promise<void> => {
    const root: string = await makeRoot();
    const dir: string = await makeCommandPath("fs-command-plugin-env-file-bg-");
    await writeProbe(
      dir,
      "fs-command-probe",
      'process.stdout.write(process.env.FS_BACKGROUND_FILE ?? "missing")',
    );
    roots.push(root);
    await fs.writeFile(path.join(root, ".env"), "FS_BACKGROUND_FILE=file-env\n");
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, {
      commandPaths: [dir],
      commandEnvFiles: [".env"],
      jobDir: path.join(root, "jobs"),
    });
    const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
    try {
      const command: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "command");
      const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "job");
      const started: { content: string; } = (await command?.execute(
        { command: "fs-command-probe", background: true },
        makeToolContext(),
      )) as { content: string };
      const payload: { jobId: string; } = JSON.parse(started.content) as { jobId: string };
      const waited: { content: string; metadata: Record<string, unknown>; } = (await job?.execute(
        {
          id: payload.jobId,
          wait: true,
          timeoutMs: 5000,
        },
        makeToolContext(),
      )) as { content: string; metadata: Record<string, unknown> };
      expect(JSON.parse(waited.content)).toMatchObject({ stdout: "file-env", exitCode: 0 });
      expect(waited.metadata).toMatchObject({ ok: true, state: "completed" });
    } finally {
      cleanup();
    }
  });

  it("fails a command per call, before spawn, when a configured env file is missing", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const marker: string = path.join(root, "spawned-missing-env");
    await fs.writeFile(path.join(root, ".env"), "FS_PRESENT=1\n");
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, {
      commandEnvFiles: [
        ".env",
        "missing.env",
        "missing.env",
      ],
    });
    const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
    try {
      const command: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "command");
      const result: { content: string; metadata: Record<string, unknown>; } = (await command?.execute(
        {
          command: "node",
          args: [
            "-e",
            `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")`,
          ],
        },
        makeToolContext(),
      )) as { content: string; metadata: Record<string, unknown> };
      expect(result.content).toMatch(/^ERROR: commandEnvFiles\[1\] \(".*missing\.env"\)/);
      expect(result.metadata).toMatchObject({ ok: false, code: "not-found" });
      expect(await pathExists(marker)).toBe(false);
    } finally {
      cleanup();
    }
  });

  it("resolves a background command from a configured command path", async () : Promise<void> => {
    const root: string = await makeRoot();
    const dir: string = await makeCommandPath("fs-command-plugin-");
    await writeProbe(
      dir,
      "fs-command-probe",
      'process.stdout.write("background")',
    );
    roots.push(root);
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, {
      commandPaths: [dir],
      jobDir: path.join(root, "jobs"),
    });
    const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
    try {
      const command: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "command");
      const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "job");
      const started: { content: string; metadata: Record<string, unknown>; } = (await command?.execute(
        { command: "fs-command-probe", background: true },
        makeToolContext(),
      )) as { content: string; metadata: Record<string, unknown> };
      const payload: { jobId: string; } = JSON.parse(started.content) as { jobId: string };
      const waited: { content: string; metadata: Record<string, unknown>; } = (await job?.execute(
        {
          id: payload.jobId,
          wait: true,
          timeoutMs: 5000,
        },
        makeToolContext(),
      )) as { content: string; metadata: Record<string, unknown> };
      expect(JSON.parse(waited.content)).toMatchObject({ stdout: "background", exitCode: 0 });
      expect(waited.metadata).toMatchObject({ ok: true, state: "completed" });
    } finally {
      cleanup();
    }
  });

  it("passes configured environment entries to a background command", async () : Promise<void> => {
    const root: string = await makeRoot();
    const dir: string = await makeCommandPath("fs-command-plugin-env-");
    await writeProbe(
      dir,
      "fs-command-probe",
      'process.stdout.write(process.env.FS_BACKGROUND_MARKER ?? "missing")',
    );
    roots.push(root);
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, {
      commandPaths: [dir],
      commandEnvVars: { FS_BACKGROUND_MARKER: "background-env" },
      jobDir: path.join(root, "jobs"),
    });
    const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
    try {
      const command: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "command");
      const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "job");
      const started: { content: string; } = (await command?.execute(
        { command: "fs-command-probe", background: true },
        makeToolContext(),
      )) as { content: string };
      const payload: { jobId: string; } = JSON.parse(started.content) as { jobId: string };
      const waited: { content: string; metadata: Record<string, unknown>; } = (await job?.execute(
        {
          id: payload.jobId,
          wait: true,
          timeoutMs: 5000,
        },
        makeToolContext(),
      )) as { content: string; metadata: Record<string, unknown> };
      expect(JSON.parse(waited.content)).toMatchObject({
        stdout: "background-env",
        exitCode: 0,
      });
      expect(waited.metadata).toMatchObject({ ok: true, state: "completed" });
    } finally {
      cleanup();
    }
  });

  it("passes per-call environment overlays to a background command", async () : Promise<void> => {
    const root: string = await makeRoot();
    const dir: string = await makeCommandPath("fs-command-plugin-env-call-");
    await writeProbe(
      dir,
      "fs-command-probe",
      'process.stdout.write(JSON.stringify({ marker: process.env.FS_BACKGROUND_MARKER, keep: process.env.FS_BACKGROUND_KEEP, only: process.env.FS_BACKGROUND_ONLY }))',
    );
    roots.push(root);
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root, {
      commandPaths: [dir],
      commandEnvVars: {
        FS_BACKGROUND_MARKER: "background-env",
        FS_BACKGROUND_KEEP: "background-keep",
      },
      jobDir: path.join(root, "jobs"),
    });
    const cleanup: () => void = (await plugin.setup(harness.context as never)) as () => void;
    try {
      const command: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "command");
      const job: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "job");
      const started: { content: string; } = (await command?.execute(
        {
          command: "fs-command-probe",
          background: true,
          envVars: { FS_BACKGROUND_MARKER: "call-env", FS_BACKGROUND_ONLY: "call-only" },
        },
        makeToolContext(),
      )) as { content: string };
      const payload: { jobId: string; } = JSON.parse(started.content) as { jobId: string };
      const waited: { content: string; metadata: Record<string, unknown>; } = (await job?.execute(
        {
          id: payload.jobId,
          wait: true,
          timeoutMs: 5000,
        },
        makeToolContext(),
      )) as { content: string; metadata: Record<string, unknown> };
      expect(JSON.parse(waited.content)).toMatchObject({
        stdout: JSON.stringify({
          marker: "call-env",
          keep: "background-keep",
          only: "call-only",
        }),
        exitCode: 0,
      });
      expect(JSON.stringify(waited.metadata)).not.toContain("call-env");
      expect(waited.metadata).toMatchObject({ ok: true, state: "completed" });
    } finally {
      cleanup();
    }
  });
});

describe("plugin execution", () : void => {
  it("executes mkdir and returns model-visible content", async () : Promise<void> => {
    const { root, editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const mkdir: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "mkdir");
    const result: { content: string; metadata: Record<string, unknown>; } = (await mkdir?.execute({ path: "one", verbose: true }, makeToolContext())) as {
      content: string;
      metadata: Record<string, unknown>;
    };
    expect(result.content).toContain("Directory created");
    expect(result.metadata.ok).toBe(true);
    expect(await pathExists(path.join(root, "one"))).toBe(true);
  });

  it("returns an ERROR result for invalid arguments", async () : Promise<void> => {
    const { editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const mkdir: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "mkdir");
    const result: { content: string; metadata: Record<string, unknown>; } = (await mkdir?.execute({ path: "" }, makeToolContext())) as {
      content: string;
      metadata: Record<string, unknown>;
    };
    expect(result.content).toMatch(/^ERROR:/);
    expect(result.metadata).toMatchObject({ ok: false, code: "invalid" });
  });

  it("rejects malformed envVars without echoing the key or value", async () : Promise<void> => {
    const { editor, permissionRequests }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const command: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "command");
    const result: { content: string; metadata: Record<string, unknown>; } = (await command?.execute(
      {
        command: "node",
        args: ["-e", "process.stdout.write('ran')"],
        envVars: { "TOPSECRET\nKEY": { TOPSECRETVALUE: true } },
      },
      makeToolContext(),
    )) as { content: string; metadata: Record<string, unknown> };
    expect(result.content).toMatch(/^ERROR:/);
    expect(result.content).not.toContain("TOPSECRET");
    expect(result.content).not.toContain("TOPSECRETVALUE");
    expect(result.metadata).toMatchObject({ ok: false, code: "invalid" });
    expect(permissionRequests).toEqual([]);
  });

  it("returns a BLOCKED result for sandbox hard stops", async () : Promise<void> => {
    const { editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const rm: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "rm");
    const result: { content: string; metadata: Record<string, unknown>; } = (await rm?.execute({ paths: ["."], recursive: true }, makeToolContext())) as {
      content: string;
      metadata: Record<string, unknown>;
    };
    expect(result.content).toMatch(/^BLOCKED:/);
    expect(result.metadata).toMatchObject({ blocked: true, code: "outside" });
  });

  it("executes a pipe with per-stage permission gates", async () : Promise<void> => {
    const { editor }: { root: string; } & { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = await load();
    const pipe: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "pipe");
    const result: { content: string; metadata: Record<string, unknown>; } = (await pipe?.execute(
      { input: "b\na\n", stages: [{ tool: "sort" }, { tool: "uniq" }] },
      makeToolContext(),
    )) as { content: string; metadata: Record<string, unknown> };
    expect(result.content).toBe("a\nb\n");
    expect(result.metadata.ok).toBe(true);
  });

  it("gates an internal target by its sandbox-relative resource", async () : Promise<void> => {
    const { root, editor, permissionRequests }: Awaited<ReturnType<typeof load>> = await load();
    const file: string = path.join(root, "resource.txt");
    await fs.writeFile(file, "x");
    const stat: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "stat");
    const result: { content: string; metadata: Record<string, unknown>; } = (await stat?.execute({ path: "resource.txt" }, makeToolContext())) as {
      content: string;
      metadata: Record<string, unknown>;
    };
    expect(result.metadata.ok).toBe(true);
    expect(permissionRequests).toEqual([expect.objectContaining({
      action: "fs_stat",
      resources: ["resource.txt"],
    })]);
  });

  it("propagates permission denials", async () : Promise<void> => {
    const root: string = await makeRoot();
    roots.push(root);
    const harness: { context: FakePluginContext; editor: FakeEditor; permissionRequests: PermissionAssertInput[]; } = makePluginHarness(root);
    harness.context.permission.assert = async (): Promise<never> => {
      throw new Error("denied");
    };
    await plugin.setup(harness.context as never);
    const mkdir: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; } | undefined = harness.editor.tools.find((tool: { name: string; description: string; input: TSchema; options?: { namespace?: string; permission?: string; }; execute: (input: unknown, context: FakeToolContext) => Promise<unknown>; }) : boolean => tool.name === "mkdir");
    await expect(mkdir?.execute({ path: "one" }, makeToolContext())).rejects.toThrow("denied");
  });
});
