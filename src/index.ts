import { Type, type TSchema } from "@sinclair/typebox";
import { Plugin } from "@opencode/plugin";
import type { ToolContext, ToolEditor } from "@opencode/plugin/promise/tool";
import { FsError } from "./core/errors.js";
import { timeoutMsField } from "./core/schema-fields.js";
import { renderError, renderResult, type RenderedResult } from "./core/format.js";
import { JobManager } from "./core/jobs.js";
import {
  PermissionGate,
  type PermissionAssert,
  type PermissionAssertInput,
} from "./core/permissions.js";
import { clampConcurrency } from "./core/parallel.js";
import { getRuntime, withRuntime } from "./core/runtime.js";
import { Sandbox } from "./core/sandbox.js";
import { parseSchema } from "./core/schema.js";
import type { ToolSpec } from "./core/types.js";
import { arTool } from "./tools/ar.js";
import { base64Tool } from "./tools/base64.js";
import { catTool } from "./tools/cat.js";
import { chmodTool } from "./tools/chmod.js";
import { chownTool } from "./tools/chown.js";
import { commTool } from "./tools/comm.js";
import { commandTool, resolveCommandEnvFiles, resolveCommandEnvVars, resolveCommandPaths } from "./tools/command.js";
import { cpTool } from "./tools/cp.js";
import { cpioTool } from "./tools/cpio.js";
import { curlTool } from "./tools/curl.js";
import { cutTool } from "./tools/cut.js";
import { dateTool } from "./tools/date.js";
import { ddTool } from "./tools/dd.js";
import { dfTool } from "./tools/df.js";
import { diffTool } from "./tools/diff.js";
import { duTool } from "./tools/du.js";
import { fileTool } from "./tools/file.js";
import { findTool } from "./tools/find.js";
import { findmntTool } from "./tools/findmnt.js";
import { foldTool } from "./tools/fold.js";
import { grepTool } from "./tools/grep.js";
import { gunzipTool, gzipTool } from "./tools/gzip.js";
import { hashTool } from "./tools/hash.js";
import { headTool } from "./tools/head.js";
import { idTool } from "./tools/id.js";
import { killTool } from "./tools/kill.js";
import { lnTool } from "./tools/ln.js";
import { lsTool } from "./tools/ls.js";
import { mkdirTool } from "./tools/mkdir.js";
import { mktempTool } from "./tools/mktemp.js";
import { mountpointTool } from "./tools/mountpoint.js";
import { mvTool } from "./tools/mv.js";
import { nlTool } from "./tools/nl.js";
import { odTool } from "./tools/od.js";
import { pasteTool } from "./tools/paste.js";
import { pgrepTool } from "./tools/pgrep.js";
import { pipeTool } from "./tools/pipe.js";
import { psTool } from "./tools/ps.js";
import { readlinkTool } from "./tools/readlink.js";
import { revTool } from "./tools/rev.js";
import { rmTool } from "./tools/rm.js";
import { rmdirTool } from "./tools/rmdir.js";
import { sedTool } from "./tools/sed.js";
import { shufTool } from "./tools/shuf.js";
import { sortTool } from "./tools/sort.js";
import { splitTool } from "./tools/split.js";
import { statTool } from "./tools/stat.js";
import { stringsTool } from "./tools/strings.js";
import { syncTool } from "./tools/sync.js";
import { tacTool } from "./tools/tac.js";
import { tailTool } from "./tools/tail.js";
import { tarTool } from "./tools/tar.js";
import { teeTool } from "./tools/tee.js";
import { touchTool } from "./tools/touch.js";
import { trTool } from "./tools/tr.js";
import { trashTool } from "./tools/trash.js";
import { truncateTool } from "./tools/truncate.js";
import { unameTool } from "./tools/uname.js";
import { uniqTool } from "./tools/uniq.js";
import { uptimeTool } from "./tools/uptime.js";
import { wcTool } from "./tools/wc.js";
import { unzipTool, zipTool } from "./tools/zip.js";
import type { EnvFileSource } from "./core/env-file.js";
import type { ToolResult } from "./core/types.js";
import type { JobStatus, JobWait } from "./core/jobs.js";

type AnyTool = ToolSpec<never>;

const TOOLS: readonly AnyTool[] = [
  arTool, cpioTool, gunzipTool, gzipTool, tarTool, unzipTool, zipTool,
  base64Tool, catTool, commTool, cutTool, ddTool, diffTool, foldTool, grepTool,
  headTool, nlTool, odTool, pasteTool, revTool, sedTool,
  shufTool, sortTool, splitTool, stringsTool, tacTool, tailTool,
  trTool, uniqTool, wcTool, teeTool, truncateTool, touchTool,
  chmodTool, chownTool, cpTool, fileTool, hashTool, lnTool,
  lsTool, mkdirTool, mktempTool, mountpointTool, mvTool, readlinkTool,
  rmTool, rmdirTool, statTool, syncTool, trashTool,
  dateTool, dfTool, duTool, findTool, findmntTool, idTool,
  killTool, pgrepTool, psTool, unameTool, uptimeTool,
  commandTool, curlTool, pipeTool,
];

/**
 * @param schema -
 * @returns
 */
function withBackground(schema: TSchema): TSchema {
  return Type.Composite(
    [
      schema,
      Type.Object({
        background: Type.Optional(
          Type.Boolean({
            description:
              "Run this operation as a background job and return a job id immediately. Use fs.job to wait, inspect, cancel, or list jobs.",
          }),
        ),
      }),
    ],
    { additionalProperties: false },
  );
}

/**
 * Marks one schema field optional.
 *
 * @param schema -
 * @returns
 */
function optionalField(schema: TSchema): TSchema {
  return Type.Optional(schema);
}

const JOB_SCHEMA: TSchema = Type.Object(
  {
    id: optionalField(Type.String({ description: "Background job id." })),
    wait: optionalField(Type.Boolean({ description: "Wait for the job to finish." })),
    timeoutMs: timeoutMsField("Maximum wait in milliseconds. Default 600000.", 1),
    cancel: optionalField(Type.Boolean({ description: "Abort a running job." })),
    list: optionalField(Type.Boolean({ description: "List all jobs, newest first." })),
  },
  { additionalProperties: false },
);

/**
 * Background jobs are session-scoped. The host must supply a non-empty session
 * id; never fall back to the direct-call test owner in production.
 *
 * @param context -
 * @returns
 */
function sessionOwner(context: { sessionID: string }): string {
  if (typeof context.sessionID !== "string" || context.sessionID.length === 0) {
    throw new FsError("background jobs require a non-empty session id.", "invalid");
  }
  return context.sessionID;
}

/** Everything a tool registration needs from the plugin setup. */
interface RegistrationContext {
  readonly ctx: Plugin.Context;
  readonly sandbox: Sandbox;
  readonly concurrency: number;
  readonly commandPaths: readonly string[];
  readonly commandEnvVars: Record<string, string>;
  readonly commandEnvFiles: readonly EnvFileSource[];
  readonly jobs: JobManager;
}

/** Parsed `fs.job` input. */
interface JobInput {
  readonly id?: string;
  readonly wait?: boolean;
  readonly cancel?: boolean;
  readonly list?: boolean;
  readonly timeoutMs?: number;
}

/**
 * Resolves the sandbox root from the plugin context.
 *
 * @param ctx -
 * @returns
 */
function sandboxRoot(ctx: Plugin.Context): string {
  const rawRoot: string =
    ctx.location.project.canonical ||
    ctx.location.directory ||
    "";
  if (!rawRoot) {
    throw new Error("opencode-fs-plugin: could not determine a sandbox root.");
  }
  return rawRoot;
}

/**
 * Creates the job manager configured by the plugin options.
 *
 * @param ctx -
 * @returns
 */
function jobManager(ctx: Plugin.Context): JobManager {
  return new JobManager(
    typeof ctx.options.jobDir === "string" ? { dir: ctx.options.jobDir } : {},
  );
}

/**
 * Renders one JSON content body with its metadata.
 *
 * @param value -
 * @param metadata -
 * @returns
 */
function jsonResult(value: object, metadata: Record<string, unknown>): RenderedResult {
  return {
    content: JSON.stringify(value, null, 2),
    metadata,
  };
}

/**
 * Renders one job status, with optional extra fields in content and metadata.
 *
 * @param status -
 * @param ok -
 * @param extra -
 * @returns
 */
function statusResult(status: JobStatus, ok: boolean, extra: Record<string, unknown> = {}): RenderedResult {
  return jsonResult(
    { ...status, ...extra },
    {
      ok,
      jobId: status.id,
      state: status.state,
      ...extra,
    },
  );
}

/**
 * Maps a domain failure to its rendered error; other errors propagate.
 *
 * @param error -
 * @returns
 */
function toolError(error: unknown): RenderedResult {
  if (error instanceof FsError) return renderError(error, error.code === "outside");
  throw error;
}

/**
 * Runs one tool call as a background job and renders its handle.
 *
 * @param jobs -
 * @param tool -
 * @param run -
 * @param context -
 * @returns
 */
async function runBackgroundSpec(
  jobs: JobManager,
  tool: string,
  run: (signal: AbortSignal) => Promise<RenderedResult>,
  context: ToolContext,
): Promise<RenderedResult> {
  const owner: string = sessionOwner(context);
  const job: JobStatus = await jobs.start(
    tool,
    run,
    owner,
  );
  return jsonResult(
    {
      jobId: job.id,
      tool: job.tool,
      state: job.state,
      statusPath: job.statusPath,
    },
    {
      ok: true,
      background: true,
      jobId: job.id,
      statusPath: job.statusPath,
    },
  );
}

/**
 * Registers one fs tool and its background-capable execute hook.
 *
 * @param editor -
 * @param spec -
 * @param deps -
 */
function registerSpecTool(editor: ToolEditor, spec: AnyTool, deps: RegistrationContext): void {
  const schema: TSchema = withBackground(spec.schema);
  editor.add({
    name: spec.name,
    description: spec.description,
    input: schema,
    options: { namespace: "fs", permission: `fs_${spec.name}` },
    execute: async (input: unknown, context: ToolContext) : Promise<RenderedResult> => {
      try {
        const parsed: unknown = parseSchema<unknown>(
          schema,
          input,
          `${spec.name} input`,
        );
        /**
         * @param request -
         * @returns
         */
        const assertPermission: PermissionAssert = async (
          request: PermissionAssertInput,
        ): Promise<void> => {
          await deps.ctx.permission.assert(
            request,
          );
        };
        const identity: { sessionID: string; agent: string; messageID: string; id: string } = {
          sessionID: context.sessionID,
          agent: context.agent,
          messageID: context.messageID,
          id: context.id,
        };
        /**
         * @param action -
         * @returns
         */
        const permissionFor: (action: string) => PermissionGate = (action: string): PermissionGate =>
          new PermissionGate(
            identity,
            action,
            (full: string) : string => deps.sandbox.resource(full),
            assertPermission,
          );
        /**
         * @param signal -
         * @returns
         */
        const runSpec: (signal: AbortSignal) => Promise<RenderedResult> = async (signal: AbortSignal): Promise<RenderedResult> => {
          const result: ToolResult = await withRuntime(
            getRuntime(),
            () : Promise<ToolResult> => spec.run(
              {
                sandbox: deps.sandbox,
                permission: permissionFor(`fs_${spec.name}`),
                permissionFor,
                concurrency: deps.concurrency,
                signal,
                tmpdir: getRuntime().tmpdir(),
                commandPaths: deps.commandPaths,
                commandEnvVars: deps.commandEnvVars,
                commandEnvFiles: deps.commandEnvFiles,
              },
              parsed as never,
              {},
            ),
          );
          return renderResult(result);
        };

        if ((parsed as { background?: unknown }).background === true) {
          return await runBackgroundSpec(
            deps.jobs,
            spec.name,
            runSpec,
            context,
          );
        }

        return await runSpec(context.signal);
      } catch (error: unknown) {
        return toolError(error);
      }
    },
  });
}

/**
 * Lists jobs, rejecting a list request combined with id, wait, or cancel.
 *
 * @param jobs -
 * @param parsed -
 * @param owner -
 * @returns
 */
function jobListResult(jobs: JobManager, parsed: JobInput, owner: string): RenderedResult {
  if (parsed.id !== undefined || parsed.wait === true || parsed.cancel === true) {
    throw new FsError("list cannot be combined with id, wait, or cancel.", "invalid");
  }
  return jsonResult({ jobs: jobs.list(owner) }, { ok: true });
}

/**
 * Waits for one job and renders its result or current status.
 *
 * @param request -
 * @returns
 */
async function jobWaitResult(request: { jobs: JobManager; id: string; timeoutMs: number | undefined; owner: string }): Promise<RenderedResult> {
  const { jobs, id, timeoutMs = 600000, owner }: typeof request = request;
  const waited: JobWait = await jobs.wait(
    id,
    timeoutMs,
    owner,
  );
  if (waited.result) {
    return {
      content: waited.result.content,
      metadata: {
        ...waited.result.metadata,
        jobId: waited.status.id,
        state: waited.status.state,
        timedOut: waited.timedOut,
      },
    };
  }
  return statusResult(waited.status, false, { timedOut: waited.timedOut });
}

/**
 * Dispatches one parsed `fs.job` request.
 *
 * @param request -
 * @returns
 */
async function runJobTool(request: { jobs: JobManager; input: unknown; context: ToolContext }): Promise<RenderedResult> {
  const { jobs, input, context }: typeof request = request;
  const owner: string = sessionOwner(context);
  const parsed: JobInput = parseSchema<JobInput>(
    JOB_SCHEMA,
    input,
    "job input",
  );
  if (parsed.list === true) return jobListResult(
    jobs,
    parsed,
    owner,
  );
  if (!parsed.id) throw new FsError("job requires id or list.", "invalid");
  if (parsed.cancel === true) {
    if (parsed.wait === true) {
      throw new FsError("cancel and wait are mutually exclusive.", "invalid");
    }
    return statusResult(jobs.cancel(parsed.id, owner), true);
  }
  if (parsed.wait === true) {
    return await jobWaitResult({
      jobs,
      id: parsed.id,
      timeoutMs: parsed.timeoutMs,
      owner,
    });
  }
  return statusResult(jobs.status(parsed.id, owner), true);
}

/**
 * Registers the `fs.job` tool.
 *
 * @param editor -
 * @param jobs -
 */
function registerJobTool(editor: ToolEditor, jobs: JobManager): void {
  editor.add({
    name: "job",
    description:
      "Inspect, wait for, cancel, or list background fs jobs. Jobs are created by passing background: true to any fs tool. wait returns the original tool result when the job completes; a timeout returns the current status.",
    input: JOB_SCHEMA,
    options: { namespace: "fs", permission: "fs_job" },
    execute: async (input: unknown, context: ToolContext) : Promise<RenderedResult> => {
      try {
        return await runJobTool({
          jobs,
          input,
          context,
        });
      } catch (error: unknown) {
        return toolError(error);
      }
    },
  });
}

/** Register the filesystem plugin and its tools. */
export default Plugin.define({
  id: "opencode-fs-plugin",
  async setup(ctx: Plugin.Context) : Promise<() => void> {
    const sandbox: Sandbox = await Sandbox.create(sandboxRoot(ctx));
    const concurrency: number = clampConcurrency(
      typeof ctx.options.concurrency === "number" ? ctx.options.concurrency : undefined,
    );
    const deps: RegistrationContext = {
      ctx,
      sandbox,
      concurrency,
      commandPaths: await resolveCommandPaths(
        ctx.options.commandPaths,
        sandbox.root,
        concurrency,
      ),
      commandEnvVars: resolveCommandEnvVars(ctx.options.commandEnvVars),
      commandEnvFiles: resolveCommandEnvFiles(
        ctx.options.commandEnvFiles,
        sandbox.root,
      ),
      jobs: jobManager(ctx),
    };

    const registration: Awaited<ReturnType<typeof ctx.tool.transform>> = await ctx.tool.transform((editor: ToolEditor) : void => {
      editor.namespace({
        name: "fs",
        description: "Linux-style filesystem and text tools with native command semantics.",
      });

      for (const spec of TOOLS) {
        registerSpecTool(
          editor,
          spec,
          deps,
        );
      }

      registerJobTool(editor, deps.jobs);
    });

    return (): void => {
      deps.jobs.dispose();
      void registration.dispose();
    };
  },
});
