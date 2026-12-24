import * as path from 'node:path';
import {
  type Algorithm,
  type BodyReader,
  type Checksum,
  type Collected,
  type Delivery,
  type Downloaded,
  guardedPermission,
  type Input,
  type Metadata,
} from './curl-types.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
} from '../core/types.js';
import { groupText, matchGroups } from '../core/regex-groups.js';
import { collectBody } from './curl-body.js';
import { download } from './curl-download.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { responseMetadata } from './curl-request.js';
import type { Ro } from '../core/readonly.js';
import { ZERO } from '../core/numbers.js';
const checksumAlgorithm = (value: string | undefined): Algorithm => {
  if (value === 'md5' || value === 'sha1' || value === 'sha256' || value === 'sha512') {
    return value;
  }
  return 'sha256';
};
const parseChecksum = (value: string): Checksum => {
  const match: RegExpExecArray | null = (/^(?:(?<algorithm>md5|sha1|sha256|sha512):)?(?<digest>[0-9a-fA-F]+)$/u).exec(
    mk(value.trim(), /m5s/u),
  );
  if (match === null) {
    throw new FsError(`Invalid checksum: "${value}" (use <algorithm>:<hex>).`, 'invalid');
  }
  const groups: Extract<Record<string, string>, unknown> = matchGroups(match);
  return { algorithm: checksumAlgorithm(groups.algorithm), digest: groupText(
    groups,
    'digest',
    '',
  ).toLowerCase() };
};
const checksumFor = function checksumFor(input: Ro<Input>): Checksum | undefined {
  return mk(typeof input.checksum === 'undefined' ? NO_VALUE : parseChecksum(input.checksum), /m1jg/u);
};
const bodyResult = async (
  metadata: Extract<Exclude<Extract<Exclude<Extract<Ro<Metadata>, unknown>, never>, unknown>, never>, unknown>,
  reader: Exclude<Extract<Ro<BodyReader>, unknown>, never>,
  checksum: Ro<Checksum | undefined>,
): ToolPromise => {
  const collected: Collected = await collectBody(reader, checksum);
  return {
    exitCode: ZERO,
    metadata: {
      ...metadata,
      bytes: collected.body.length,
      checksum: collected.checksum,
      sha256: collected.sha256,
    },
    stdout: collected.body,
  };
};
const deliverFile = async (
  ctx: Extract<Ctx, unknown>,
  output: string,
  metadata: Ro<Metadata>,
  reader: Ro<BodyReader>,
  checksum: Extract<Ro<Checksum | undefined>, unknown>,
): ToolPromise => {
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(output);
  await guardedPermission(
    async (): Promise<void> => await ctx.permission.assert([{ boundary: path.dirname(target.full), target }]),
  );
  const downloaded: Downloaded = await download({ ...{ checksum, full: target.full }, ...{ reader } });
  return textResult(`Downloaded ${String(downloaded.bytes)} bytes to ${output}\n`, {
    ...metadata,
    bytes: downloaded.bytes,
    checksum: downloaded.checksum,
    sha256: downloaded.sha256,
  });
};
export const deliver = async (delivery: Ro<Delivery>): ToolPromise => {
  const metadata: Metadata = responseMetadata(
    delivery.response,
    delivery.finalUrl,
    delivery.method,
    delivery.input.output ?? null,
  );
  const checksum: Checksum | undefined = checksumFor(delivery.input);
  const reader: BodyReader = {
    ...{ mapError: delivery.mapError, maxBytes: delivery.input.maxBytes },
    ...{ response: delivery.response },
  };
  if (typeof delivery.input.output === 'undefined') {
    return await bodyResult(
      metadata,
      reader,
      checksum,
    );
  }
  return await deliverFile(
    delivery.ctx,
    delivery.input.output,
    metadata,
    reader,
    checksum,
  );
};
