import {
  closedObject,
  flagField,
  readTool,
  stringField,
} from './cp.js';
import {
  FIVE,
  FOUR,
  ONE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { fsFailure } from './df.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  fsType: TOptional<TString>;
  noHeader: TOptional<TBoolean>;
  paths: TOptional<TArray<TString>>;
}> = closedObject({
  fsType: stringField('Only this filesystem type.'),
  noHeader: flagField('Omit the header row.'),
  paths: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: 'Only mounts containing these paths.' }),
  ),
});
interface Mount {
  fsType: string;
  options: string;
  source: string;
  target: string;
}

/**
 * Reads the mount table for the current process.
 *
 * @returns The mountinfo text.
 */
const mountInfoText = async (): Promise<string> => await fs.readFile('/proc/self/mountinfo', 'utf8').catch(fsFailure);

/**
 * Parses one mountinfo line.
 *
 * @param line - One `/proc/self/mountinfo` line.
 * @returns The decoded mount record.
 */
export const parseMount = (line: string): Mount => {
  const fields: string[] = line.split(' ');
  const separator: number = fields.indexOf('-');

  /**
   * Decodes the octal escapes mountinfo uses for spaces and specials.
   *
   * @param value - Encoded mountinfo field.
   * @returns The decoded field.
   */
  const decode = (value: string): string =>
    value.replaceAll(/\\(?<octal>[0-7]{3})/gu, (...args: DeepReadonly<[string, string]>): string =>
      String.fromCharCode(Number.parseInt(args[ONE], 8)));
  return {
    fsType: String(fields[separator + ONE]),
    options: String(fields[FIVE]),
    source: decode(String(fields[separator + TWO])),
    target: decode(String(fields[FOUR])),
  };
};
export const findmntTool: ToolSpec<Input> = readTool<Input>(
  'findmnt',
  'List mounted filesystems from /proc/self/mountinfo with target, source, type, and options (`-T`, `-t`, `-n`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    await ctx.permission.assertTrusted(['*']);
    const text: string = await mountInfoText();
    const mounts: Mount[] = text.split('\n').filter(Boolean)
      .map(parseMount);
    const filters: string[] = (input.paths ?? []).map((value: string): string => {
      const normalized: string = value.replace(/\/+$/u, '');
      return normalized.length > ZERO ? normalized : '/';
    });
    const rows: string[] = mounts
      .filter(
        (mount: DeepReadonly<Mount>): boolean => typeof input.fsType === 'undefined' || mount.fsType === input.fsType,
      )
      .filter(
        (mount: DeepReadonly<Mount>): boolean =>
          filters.length === ZERO
          || filters.some(
            (path: string): boolean =>
              mount.target === path
              || mount.target === '/'
              || path.startsWith(`${mount.target}/`)
              || mount.target.startsWith(`${path}/`),
          ),
      )
      .map((mount: DeepReadonly<Mount>): string => `${mount.target} ${mount.source} ${mount.fsType} ${mount.options}`);
    const header: string = 'TARGET SOURCE FSTYPE OPTIONS';
    const lines: string[] = input.noHeader ?? false ? rows : [header, ...rows];
    return textResult(lines.length > ZERO ? `${lines.join('\n')}\n` : '', { mounts: rows.length });
  },
);
