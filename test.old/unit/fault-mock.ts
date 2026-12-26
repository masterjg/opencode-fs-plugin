import type * as FsModuleImport from 'node:fs/promises';
import { wrapFs } from './fault-proxy.js';

type FsModule = typeof FsModuleImport;

/** Wraps the real fs module for a vitest vi.mock factory. */
export const wrapFsMock = async (importOriginal: <T = unknown>() => Promise<T>): Promise<FsModule> => {
  const actual: FsModule = await importOriginal<FsModule>();
  return wrapFs(actual);
};
