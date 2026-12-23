import {
  magic1,
  magic2,
} from '../magic-numbers.js';
import {
  mutableSchema,
  parseSchema,
} from '../../src/core/schema.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import type { Row } from './format-row-types.js';
import { typebox } from '../../src/core/typebox.js';

const schema = typebox.object({ name: typebox.string() }, { additionalProperties: false });

export const SCHEMA_ROWS: readonly (readonly [string, () => void])[] = [
  [
    'accepts valid input',
    (): void => {
      expect(parseSchema(schema, { name: 'x' })).toEqual({ name: 'x' });
    },
  ],
  [
    'copies present and missing schema parameter lists',
    (): void => {
      const present = { ...typebox.string(), params: [magic1, magic2] };
      expect(mutableSchema(typebox.string()).params).toEqual([]);
      expect(mutableSchema(present).params).toEqual([magic1, magic2]);
    },
  ],
  [
    'rejects invalid input with a useful label',
    (): void => {
      const bad: () => unknown = (): unknown => parseSchema(
        schema,
        { name: magic1 },
        'tool input',
      );
      expect(bad).toThrow(/Invalid tool input/u);
      expect((): unknown => parseSchema(
        schema,
        {},
        'tool input',
      )).toThrow(FsError);
      expect((): unknown => parseSchema(
        schema,
        { extra: true, name: 'x' },
        'tool input',
      )).toThrow(
        /Unexpected property/u,
      );
    },
  ],
] satisfies readonly Row[];
