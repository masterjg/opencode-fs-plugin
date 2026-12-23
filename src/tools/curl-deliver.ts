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
import { groupText, matchGroups } from '../core/regex-groups.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import { collectBody } from './curl-body.js';
import type { DeepReadonly } from '../core/readonly.js';
import { download } from './curl-download.js';
import { FsError } from '../core/errors.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { responseMetadata } from './curl-request.js';
import { ZERO } from '../core/numbers.js';

/** @param value - @returns */
const checksumAlgorithm = (value: string | undefined): Algorithm => {
  if (value === 'md5' || value === 'sha1' || value === 'sha256' || value === 'sha512') {
    return value;
  }
  return 'sha256';
};

const parseChecksum = (value: string): Checksum => {
  const match: RegExpExecArray | null = (/^(?:(?<algorithm>md5|sha1|sha256|sha512):)?(?<digest>[0-9a-fA-F]+)$/u).exec(
    value.trim(),
  );
  if (match === null) {
    throw new FsError(`Invalid checksum: "${value}" (use <algorithm>:<hex>).`, 'invalid');
  }
  const groups: Record<string, string> = matchGroups(match);
  return { algorithm: checksumAlgorithm(groups.algorithm), digest: groupText(
    groups,
    'digest',
    '',
  ).toLowerCase() };
};

const checksumFor = function checksumFor(input: DeepReadonly<Input>): Checksum | undefined {
  return typeof input.checksum === 'undefined' ? NO_VALUE : parseChecksum(input.checksum);
};

const bodyResult = async (
  metadata: DeepReadonly<Metadata>,
  reader: DeepReadonly<BodyReader>,
  checksum: DeepReadonly<Checksum | undefined>,
): Promise<ToolResult> => {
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
  ctx: DeepReadonly<RunContext>,
  output: string,
  metadata: DeepReadonly<Metadata>,
  reader: DeepReadonly<BodyReader>,
  checksum: DeepReadonly<Checksum | undefined>,
): Promise<ToolResult> => {
  const target: ResolvedTarget = await ctx.sandbox.resolveForCreate(output);
  await guardedPermission(
    async (): Promise<void> => await ctx.permission.assert([{ boundary: path.dirname(target.full), target }]),
  );
  const downloaded: Downloaded = await download({
    checksum,
    full: target.full,
    reader,
  });
  return textResult(`Downloaded ${String(downloaded.bytes)} bytes to ${output}\n`, {
    ...metadata,
    bytes: downloaded.bytes,
    checksum: downloaded.checksum,
    sha256: downloaded.sha256,
  });
};

/**
 * Delivers the response as a file or collected body.
 *
 * @param delivery - Delivery context.
 * @returns The tool result.
 */
export const deliver = async (delivery: DeepReadonly<Delivery>): Promise<ToolResult> => {
  const metadata: Metadata = responseMetadata(
    delivery.response,
    delivery.finalUrl,
    delivery.method,
    delivery.input.output ?? null,
  );
  const checksum: Checksum | undefined = checksumFor(delivery.input);
  const reader: BodyReader = {
    mapError: delivery.mapError,
    maxBytes: delivery.input.maxBytes,
    response: delivery.response,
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
