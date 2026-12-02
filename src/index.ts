import { Type, type TSchema } from "@sinclair/typebox";
import { Plugin } from "@opencode/plugin";
import type { ToolContext, ToolEditor } from "@opencode/plugin/promise/tool";
import type { TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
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

const ARCHIVE_TOOLS: readonly AnyTool[] = [arTool, cpioTool, gunzipTool, gzipTool, tarTool, unzipTool, zipTool];
const TEXT_TOOLS: readonly AnyTool[] = [base64Tool, catTool, commTool, cutTool, ddTool, diffTool, foldTool, grepTool];
const FORMAT_TOOLS: readonly AnyTool[] = [headTool, nlTool, odTool, pasteTool, revTool, sedTool];
const RECORD_TOOLS: readonly AnyTool[] = [shufTool, sortTool, splitTool, stringsTool, tacTool, tailTool];
const FILTER_TOOLS: readonly AnyTool[] = [trTool, uniqTool, wcTool, teeTool, truncateTool, touchTool];
const FILE_TOOLS: readonly AnyTool[] = [chmodTool, chownTool, cpTool, fileTool, hashTool, lnTool];
const DIR_TOOLS: readonly AnyTool[] = [lsTool, mkdirTool, mktempTool, mountpointTool, mvTool, readlinkTool];
const REMOVE_TOOLS: readonly AnyTool[] = [rmTool, rmdirTool, statTool, syncTool, trashTool];
const SYSTEM_TOOLS: readonly AnyTool[] = [dateTool, dfTool, duTool, findTool, findmntTool, idTool];
const PROCESS_TOOLS: readonly AnyTool[] = [killTool, pgrepTool, psTool, unameTool, uptimeTool];
const ACTION_TOOLS: readonly AnyTool[] = [commandTool, curlTool, pipeTool];

const TOOLS: readonly AnyTool[] = [
  ...ARCHIVE_TOOLS,
  ...TEXT_TOOLS,
  ...FORMAT_TOOLS,
  ...RECORD_TOOLS,
  ...FILTER_TOOLS,
  ...FILE_TOOLS,
  ...DIR_TOOLS,
  ...REMOVE_TOOLS,
  ...SYSTEM_TOOLS,
  ...PROCESS_TOOLS,
  ...ACTION_TOOLS,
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

const JOB_SCHEMA: TObject<{ id: TOptional<TString>; wait: TOptional<TBoolean>; cancel: TOptional<TBoolean>; list: TOptional<TBoolean>; timeoutMs: TOptional<TInteger>; }> = Type.Object(
  {
    id: Type.Optional(Type.String({ description: "Background job id." })),
    wait: Type.Optional(Type.Boolean({ description: "Wait for the job to finish." })),
    cancel: Type.Optional(Type.Boolean({ description: "Abort a running job." })),
    list: Type.Optional(Type.Boolean({ description: "List all jobs, newest first." })),
    timeoutMs: timeoutMsField("Maximum wait in milliseconds. Default 600000.", 1),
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
  return {
    content: JSON.stringify(
      {
        jobId: job.id,
        tool: job.tool,
        state: job.state,
        statusPath: job.statusPath,
      },
      null,
      2,
    ),
    metadata: {
      ok: true,
      background: true,
      jobId: job.id,
      statusPath: job.statusPath,
    },
  };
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
        /**
         * @param action -
         * @returns
         */
        const permissionFor: (action: string) => PermissionGate = (action: string): PermissionGate =>
          new PermissionGate(
            {
              sessionID: context.sessionID,
              agent: context.agent,
              messageID: context.messageID,
              id: context.id,
            },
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
        if (error instanceof FsError) {
          return renderError(error, error.code === "outside");
        }
        throw error;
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
  return {
    content: JSON.stringify(
      { jobs: jobs.list(owner) },
      null,
      2,
    ),
    metadata: { ok: true },
  };
}

/**
 * Cancels one job and renders its status.
 *
 * @param jobs -
 * @param id -
 * @param wait -
 * @param owner -
 * @returns
 */
function jobCancelResult(
  jobs: JobManager,
  id: string,
  wait: boolean | undefined,
  owner: string,
): RenderedResult {
  if (wait === true) {
    throw new FsError("cancel and wait are mutually exclusive.", "invalid");
  }
  const status: JobStatus = jobs.cancel(id, owner);
  return {
    content: JSON.stringify(
      status,
      null,
      2,
    ),
    metadata: {
      ok: true,
      jobId: status.id,
      state: status.state,
    },
  };
}

/**
 * Waits for one job and renders its result or current status.
 *
 * @param jobs -
 * @param id -
 * @param timeoutMs -
 * @param owner -
 * @returns
 */
async function jobWaitResult(
  jobs: JobManager,
  id: string,
  timeoutMs: number | undefined,
  owner: string,
): Promise<RenderedResult> {
  const waited: JobWait = await jobs.wait(
    id,
    timeoutMs ?? 600000,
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
  return {
    content: JSON.stringify(
      { ...waited.status, timedOut: waited.timedOut },
      null,
      2,
    ),
    metadata: {
      ok: false,
      jobId: waited.status.id,
      state: waited.status.state,
      timedOut: waited.timedOut,
    },
  };
}

/**
 * Renders one job's current status.
 *
 * @param jobs -
 * @param id -
 * @param owner -
 * @returns
 */
function jobStatusResult(jobs: JobManager, id: string, owner: string): RenderedResult {
  const status: JobStatus = jobs.status(id, owner);
  return {
    content: JSON.stringify(
      status,
      null,
      2,
    ),
    metadata: {
      ok: true,
      jobId: status.id,
      state: status.state,
    },
  };
}

/**
 * Dispatches one parsed `fs.job` request.
 *
 * @param jobs -
 * @param input -
 * @param context -
 * @returns
 */
async function runJobTool(jobs: JobManager, input: unknown, context: ToolContext): Promise<RenderedResult> {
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
  if (parsed.cancel === true) return jobCancelResult(
    jobs,
    parsed.id,
    parsed.wait,
    owner,
  );
  if (parsed.wait === true) {
    return await jobWaitResult(
      jobs,
      parsed.id,
      parsed.timeoutMs,
      owner,
    );
  }
  return jobStatusResult(
    jobs,
    parsed.id,
    owner,
  );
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
        return await runJobTool(
          jobs,
          input,
          context,
        );
      } catch (error: unknown) {
        if (error instanceof FsError) {
          return renderError(error, error.code === "outside");
        }
        throw error;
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
