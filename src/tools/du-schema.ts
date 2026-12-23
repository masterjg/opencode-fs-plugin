import { closedObject, flagField } from './cp.js';
import { ONE, ZERO } from '../core/numbers.js';
import type {
  Static,
  TArray,
  TBoolean,
  TInteger,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import { typebox } from '../core/typebox.js';

export type Input = Static<typeof inputSchema>;
export const inputSchema: TObject<{
  all: TOptional<TBoolean>;
  follow: TOptional<TBoolean>;
  human: TOptional<TBoolean>;
  maxDepth: TOptional<TInteger>;
  oneFileSystem: TOptional<TBoolean>;
  paths: TOptional<TArray<TString>>;
  summarize: TOptional<TBoolean>;
  total: TOptional<TBoolean>;
}> = closedObject({
  all: flagField('Print every file, not just directories (`-a`).'),
  follow: flagField('Follow symlinks (`-L`).'),
  human: flagField('Human-readable sizes (`-h`).'),
  maxDepth: typebox.optional(typebox.integer({ description: 'Maximum recursion depth (`-d`).', minimum: ZERO })),
  oneFileSystem: flagField('Stay on the starting filesystem (`-x`).'),
  paths: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: "Paths to measure. Default: ['.']." }),
  ),
  summarize: flagField('Only print a total per argument (`-s`).'),
  total: flagField('Print a grand total (`-c`).'),
});
