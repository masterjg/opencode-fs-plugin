import type { Fixture, ZipFixtureName } from './archive-zip-build.js';
import { gzipKeepFixture, gzipRoundTripFixture } from './archive-zip-gzip-fixtures.js';
import {
  zipCorruptFixture,
  zipEmptyFixture,
  zipEncryptedFixture,
  zipOverwriteFixture,
} from './archive-zip-zip-fixtures.js';

/** Checked archive and compression fixtures keyed by fixture name. */
export const zipFixtures: Readonly<Record<ZipFixtureName, Fixture>> = {
  ...{ gzipKeep: gzipKeepFixture, gzipRoundTrip: gzipRoundTripFixture },
  ...{ zipCorrupt: zipCorruptFixture, zipEmpty: zipEmptyFixture },
  ...{ zipEncrypted: zipEncryptedFixture, zipOverwrite: zipOverwriteFixture },
};
