import * as support from './archive-security-support-api.js';
import {
  alphabeticSuffixTest,
  bigMemberCreateTest,
  bigMemberRoundTripTest,
  dirMemberErrorTest,
  numericSuffixTest,
} from './archive-security-support-decoder-extra-actions.js';
import {
  arSizeTest,
  legacyFixtureTest,
} from './archive-security-support-decoder-actions.js';
import { magic2000, magic30000 } from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { gnuFixtureTest } from './archive-security-support-decoder-gnu-actions.js';

support.defineArchiveTests([
  [
    'archive decoder hardening',
    'rejects an ar member size that would not advance the offset',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await arSizeTest(fixture),
    magic2000,
  ],
  [
    'archive decoder hardening',
    'reads a GNU-compatible hexadecimal newc fixture and rejects invalid fields',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await gnuFixtureTest(fixture),
  ],
  [
    'archive decoder hardening',
    'reads static legacy-octal old-padding newc archives, including an empty archive',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await legacyFixtureTest(fixture),
  ],
  [
    'archive decoder hardening',
    'maps a directory member creation failure to an archive error',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await dirMemberErrorTest(fixture),
  ],
  [
    'archive decoder hardening',
    'round-trips a member larger than 16 MiB through hexadecimal newc fields',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await bigMemberCreateTest(fixture);
      await bigMemberRoundTripTest(fixture);
    },
    magic30000,
  ],
  [
    'archive decoder hardening',
    'rejects alphabetic and numeric suffix overflow before writing any chunk',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await alphabeticSuffixTest(fixture);
      await numericSuffixTest(fixture);
    },
    magic30000,
  ],
]);
