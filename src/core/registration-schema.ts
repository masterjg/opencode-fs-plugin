import type { DeepReadonly } from './readonly.js';
import { mutableSchema } from './schema.js';
import type { TSchema } from '@sinclair/typebox';
import { typebox } from './typebox.js';

const BACKGROUND_DESCRIPTION: string = [
  'Run this operation as a background job and return a job id immediately.',
  'Use fs.job to wait, inspect, cancel, or list jobs.',
].join(' ');

/**
 * Adds the shared `background` option to a tool input schema.
 * @param schema - Tool input schema.
 * @returns The extended closed schema.
 */
export const withBackground = function withBackground(schema: DeepReadonly<TSchema>): TSchema {
  const background: TSchema = typebox.optional(
    typebox.boolean({
      description: BACKGROUND_DESCRIPTION,
    }),
  );
  return typebox.composite([mutableSchema(schema), typebox.object({ background })], { additionalProperties: false });
};
