import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  rejectCall,
  runCall,
  seed,
} from './archive-common.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

export type Context = DeepReadonly<CaseContext>;
type BufferRef = DeepReadonly<Buffer>;
export type Fixture = (context: Context) => Promise<void>;
export type ZipFixtureName = 'gzipKeep' | 'gzipRoundTrip' | 'zipCorrupt' | 'zipEmpty' | 'zipEncrypted' | 'zipOverwrite';

const EMPTY_ZIP_HEX: string = [
  '504b030414000000000000000000000000000000',
  '00000000000000000000504b0102140014000000',
  '0000000000000000000000000000000000000000',
  '00000000000000000000000000000000504b0506',
  '00000000010001002e0000001e0000000000',
].join('');

const emptyNameZip = (): Buffer => Buffer.from(EMPTY_ZIP_HEX, 'hex');

const EOCD_SIGNATURE: Buffer = Buffer.from('504b0506', 'hex');

const endOfCentralDirectory = (buffer: BufferRef): number => buffer.lastIndexOf(EOCD_SIGNATURE);

const patched = (buffer: BufferRef, offset: number, value: number): Buffer => {
  const copy: Buffer = Buffer.from(buffer);
  copy[offset] = value;
  return copy;
};

const zipBytes = async (context: Context, archive: string): Promise<Buffer> => {
  const { root, sb } = context;
  await seed({ files: { alpha: 'a' }, root });
  await runCall(sb, [zipTool, { archive, paths: ['alpha'] }]);
  return await fs.readFile(path.join(root, archive));
};

const expectUnzipIo = async (
  { root, sb }: Context,
  archive: string,
  bytes: BufferRef,
  extra: Readonly<Record<string, unknown>>,
): Promise<void> => {
  await fs.writeFile(path.join(root, archive), bytes);
  const input: Record<string, unknown> = { archive, ...extra };
  await rejectCall(sb, { call: [unzipTool, input], code: 'io' });
};

export {
  emptyNameZip,
  endOfCentralDirectory,
  expectUnzipIo,
  patched,
  zipBytes,
};
