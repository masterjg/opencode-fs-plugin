/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as NodeFs from "node:fs/promises";
import * as fs from "node:fs/promises";
import { RelayControlServer } from "../../src/core/relay-control.js";
import { makeRoot } from "../helpers.js";

interface FakeSocket {
  destroyed: number;
}

interface FakeState {
  listenError: Error;
  failSocketChmod: boolean;
  acceptOnListen: boolean;
  sockets: FakeSocket[];
  closed: number;
}

const state: FakeState = vi.hoisted<FakeState>(() : { listenError: Error; failSocketChmod: false; acceptOnListen: false; sockets: never[]; closed: number; } => ({
  listenError: new Error("listen failed"),
  failSocketChmod: false,
  acceptOnListen: false,
  sockets: [],
  closed: 0,
}));

vi.mock("node:fs/promises", async (importOriginal: <T = unknown>() => Promise<T>) : Promise<{ chmod: (target: fs.FileHandle | string, mode: number) => Promise<void>; access(path: PathLike, mode?: number): Promise<void>; copyFile(src: PathLike, dest: PathLike, mode?: number): Promise<void>; open(path: PathLike, flags?: string | number, mode?: Mode): Promise<fs.FileHandle>; rename(oldPath: PathLike, newPath: PathLike): Promise<void>; truncate(path: PathLike, len?: number): Promise<void>; rmdir(path: PathLike, options?: RmDirOptions): Promise<void>; rm(path: PathLike, options?: RmOptions): Promise<void>; mkdir(path: PathLike, options: MakeDirectoryOptions & { recursive: true; }): Promise<string | undefined>; mkdir(path: PathLike, options?: Mode | (MakeDirectoryOptions & { recursive?: false | undefined; }) | null): Promise<void>; mkdir(path: PathLike, options?: Mode | MakeDirectoryOptions | null): Promise<string | undefined>; readdir(path: PathLike, options?: (ObjectEncodingOptions & { withFileTypes?: false | undefined; recursive?: boolean | undefined; }) | BufferEncoding | null): Promise<string[]>; readdir(path: PathLike, options: { encoding: "buffer"; withFileTypes?: false | undefined; recursive?: boolean | undefined; } | "buffer"): Promise<NonSharedBuffer[]>; readdir(path: PathLike, options?: (ObjectEncodingOptions & { withFileTypes?: false | undefined; recursive?: boolean | undefined; }) | BufferEncoding | null): Promise<string[] | NonSharedBuffer[]>; readdir(path: PathLike, options: ObjectEncodingOptions & { withFileTypes: true; recursive?: boolean | undefined; }): Promise<Dirent[]>; readdir(path: PathLike, options: { encoding: "buffer"; withFileTypes: true; recursive?: boolean | undefined; }): Promise<Dirent<NonSharedBuffer>[]>; readlink(path: PathLike, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string>; readlink(path: PathLike, options: BufferEncodingOption): Promise<NonSharedBuffer>; readlink(path: PathLike, options?: ObjectEncodingOptions | string | null): Promise<string | NonSharedBuffer>; symlink(target: PathLike, path: PathLike, type?: string | null): Promise<void>; lstat(path: PathLike, opts?: StatOptions & { bigint?: false | undefined; }): Promise<Stats>; lstat(path: PathLike, opts: StatOptions & { bigint: true; }): Promise<BigIntStats>; lstat(path: PathLike, opts?: StatOptions): Promise<Stats | BigIntStats>; stat(path: PathLike, opts?: StatOptions & { bigint?: false | undefined; }): Promise<Stats>; stat(path: PathLike, opts: StatOptions & { bigint: true; }): Promise<BigIntStats>; stat(path: PathLike, opts?: StatOptions): Promise<Stats | BigIntStats>; statfs(path: PathLike, opts?: StatFsOptions & { bigint?: false | undefined; }): Promise<StatsFs>; statfs(path: PathLike, opts: StatFsOptions & { bigint: true; }): Promise<BigIntStatsFs>; statfs(path: PathLike, opts?: StatFsOptions): Promise<StatsFs | BigIntStatsFs>; link(existingPath: PathLike, newPath: PathLike): Promise<void>; unlink(path: PathLike): Promise<void>; lchmod(path: PathLike, mode: Mode): Promise<void>; lchown(path: PathLike, uid: number, gid: number): Promise<void>; lutimes(path: PathLike, atime: TimeLike, mtime: TimeLike): Promise<void>; chown(path: PathLike, uid: number, gid: number): Promise<void>; utimes(path: PathLike, atime: TimeLike, mtime: TimeLike): Promise<void>; realpath(path: PathLike, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string>; realpath(path: PathLike, options: BufferEncodingOption): Promise<NonSharedBuffer>; realpath(path: PathLike, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string | NonSharedBuffer>; mkdtemp(prefix: string, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string>; mkdtemp(prefix: string, options: BufferEncodingOption): Promise<NonSharedBuffer>; mkdtemp(prefix: string, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string | NonSharedBuffer>; mkdtempDisposable(prefix: PathLike, options?: EncodingOption): Promise<fs.DisposableTempDir>; writeFile(file: PathLike | fs.FileHandle, data: string | NodeJS.ArrayBufferView | Iterable<string | NodeJS.ArrayBufferView> | AsyncIterable<string | NodeJS.ArrayBufferView>, options?: (ObjectEncodingOptions & { mode?: Mode | undefined; flag?: OpenMode | undefined; flush?: boolean | undefined; } & EventEmitter.Abortable) | BufferEncoding | null): Promise<void>; appendFile(path: PathLike | fs.FileHandle, data: string | NodeJS.ArrayBufferView | Iterable<string | NodeJS.ArrayBufferView> | AsyncIterable<string | NodeJS.ArrayBufferView>, options?: (ObjectEncodingOptions & fs.FlagAndOpenMode & { flush?: boolean | undefined; }) | BufferEncoding | null): Promise<void>; readFile<T extends NodeJS.ArrayBufferView>(path: PathLike | fs.FileHandle, options: ReadFileOptionsWithBuffer<T>): Promise<BufferView<T>>; readFile(path: PathLike | fs.FileHandle, options?: ReadFileOptionsWithBufferEncoding | null): Promise<NonSharedBuffer>; readFile(path: PathLike | fs.FileHandle, options: ReadFileOptionsWithStringEncoding | BufferEncoding): Promise<string>; readFile(path: PathLike | fs.FileHandle, options: ReadFileOptions | BufferEncoding | null): Promise<string | NonSharedBuffer>; opendir(path: PathLike, options?: OpenDirOptions): Promise<Dir>; watch(filename: PathLike, options?: fs.WatchOptionsWithStringEncoding | BufferEncoding): NodeJS.AsyncIterator<fs.FileChangeInfo<string>>; watch(filename: PathLike, options: fs.WatchOptionsWithBufferEncoding | "buffer"): NodeJS.AsyncIterator<fs.FileChangeInfo<NonSharedBuffer>>; watch(filename: PathLike, options: fs.WatchOptions | BufferEncoding | "buffer"): NodeJS.AsyncIterator<fs.FileChangeInfo<string | NonSharedBuffer>>; cp(source: string | URL, destination: string | URL, opts?: CopyOptions): Promise<void>; glob(pattern: string | readonly string[]): NodeJS.AsyncIterator<string>; glob(pattern: string | readonly string[], options: GlobOptionsWithFileTypes): NodeJS.AsyncIterator<Dirent>; glob(pattern: string | readonly string[], options: GlobOptionsWithoutFileTypes): NodeJS.AsyncIterator<string>; glob(pattern: string | readonly string[], options: GlobOptions): NodeJS.AsyncIterator<Dirent | string>; constants: typeof constants; }> => {
  const actual: typeof NodeFs = await importOriginal<typeof NodeFs>();
  return {
    ...actual,
    chmod: async (target: fs.FileHandle | string, mode: number) : Promise<void> => {
      // The private dir uses 0700; the socket uses 0600.
      if (mode === 0o600 && state.failSocketChmod) throw new Error("chmod denied");
      return actual.chmod(target as string, mode);
    },
  };
});

vi.mock("node:net", () : { createServer: (onConnection: (socket: FakeNodeSocket) => void) => FakeServer; } => {
  class FakeNodeSocket implements FakeSocket {
    destroyed: number = 0;

    setNoDelay(): this {
      return this;
    }

    on(): this {
      return this;
    }

    write(): boolean {
      return true;
    }

    end(): this {
      return this;
    }

    destroy(): this {
      this.destroyed++;
      return this;
    }
  }

  class FakeServer {
    private readonly errorListeners: Array<(error: Error) => void> = [];
    private readonly onConnection: (socket: FakeNodeSocket) => void;

    constructor(onConnection: (socket: FakeNodeSocket) => void) {
      this.onConnection = onConnection;
    }

    on(event: string, listener: (error: Error) => void): this {
      if (event === "error") this.errorListeners.push(listener);
      return this;
    }

    once(event: string, listener: (error: Error) => void): this {
      if (event === "error") this.errorListeners.push(listener);
      return this;
    }

    off(): this {
      return this;
    }

    // Emit to every registered listener, like a real server would, so the
    // server's swallow listener and the start() reject listener both run.
    listen(_path: string, callback?: () => void): this {
      if (state.acceptOnListen) {
        callback?.();
        const socket: FakeNodeSocket = new FakeNodeSocket();
        state.sockets.push(socket);
        this.onConnection(socket);
        return this;
      }
      queueMicrotask(() : void => {
        for (const listener of (((this.errorListeners as unknown as Iterable<(error: Error) => void>) as unknown as Iterable<(error: Error) => void>) as unknown as Iterable<(error: Error) => void>)) listener(state.listenError);
      });
      return this;
    }

    close(callback?: () => void): this {
      state.closed++;
      callback?.();
      return this;
    }
  }

  return { createServer: (onConnection: (socket: FakeNodeSocket) => void) : FakeServer => new FakeServer(onConnection) };
});

const roots: string[] = [];

beforeEach(() : void => {
  state.failSocketChmod = false;
  state.acceptOnListen = false;
  state.sockets.length = 0;
  state.closed = 0;
});

afterEach(async () : Promise<void> => {
  for (const root of (((roots.splice(0) as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
});

describe("relay control start error", () : void => {
  it("rejects and removes its directory when listen emits an asynchronous error", async () : Promise<void> => {
    const baseDir: string = await makeRoot("relay-start-error-");
    roots.push(baseDir);
    const server: RelayControlServer = new RelayControlServer({ runId: 1n, assertNetwork: async () : Promise<void> => {}, baseDir });

    await expect(server.start()).rejects.toMatchObject({
      code: "io",
      message: expect.stringMatching(/relay control server failed to start: listen failed/),
    });

    expect(await fs.readdir(baseDir)).toEqual([]);
    expect(server.socketPath).toBe("");
    expect(state.closed).toBe(1);
    // start() reset the flag, so close() after a failed start is a no-op.
    await server.close();
  });

  it("ends an accepted session and cleans up when the socket chmod fails", async () : Promise<void> => {
    const baseDir: string = await makeRoot("relay-start-error-");
    roots.push(baseDir);
    state.acceptOnListen = true;
    state.failSocketChmod = true;
    const server: RelayControlServer = new RelayControlServer({
      runId: 1n,
      assertNetwork: async () : Promise<void> => {},
      requestTimeoutMs: 60_000,
      baseDir,
    });

    await expect(server.start()).rejects.toMatchObject({
      code: "io",
      message: expect.stringMatching(/relay control server failed to start: chmod denied/),
    });

    expect(state.sockets).toHaveLength(1);
    expect(state.sockets[0]!.destroyed).toBe(1);
    expect(state.closed).toBe(1);
    expect(server.pendingCount).toBe(0);
    expect(server.decidedCount).toBe(0);
    expect(server.socketPath).toBe("");
    expect(await fs.readdir(baseDir)).toEqual([]);
  });
});
