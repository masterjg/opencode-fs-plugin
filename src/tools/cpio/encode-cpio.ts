import type { CpioEncoding } from './cpio-encoding.js';
import type { CpioHeaderEncoding } from './cpio-header-encoding.js';
import type { CpioMember } from './cpio-member.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { NewcCpioHeaderEncoder } from './encode-cpio-header.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const HEADER_LENGTH = 110;
const TRAILER_NAME = 'TRAILER!!!\0';

/** Encodes cpio members and a trailer into a GNU-padded newc archive. */
export class NewcCpioEncoder implements CpioEncoding {
  private readonly alignment: number = FOUR;

  private readonly headerLength: number = HEADER_LENGTH;

  private readonly headers: Ro<CpioHeaderEncoding>;

  private readonly one: number = ONE;

  private readonly thousand: number = THOUSAND;

  private readonly trailerName: Buffer = Buffer.from(TRAILER_NAME, 'utf8');

  private readonly zero: number = ZERO;

  public constructor(headers: Ro<CpioHeaderEncoding> = new NewcCpioHeaderEncoder()) {
    this.headers = headers;
  }

  public encode(entries: Ro<readonly CpioMember[]>, now: number = Date.now()): Buffer {
    const chunks: Buffer[] = [];
    let inode: number = this.one;
    for (const entry of entries) {
      chunks.push(...this.memberChunks(entry, inode));
      inode += this.one;
    }
    chunks.push(...this.trailerChunks(now));
    return Buffer.concat(chunks);
  }

  private align4(value: number): number {
    const remainder: number = value % this.alignment;
    return (this.alignment - remainder) % this.alignment;
  }

  private appendMember(fields: Ro<readonly number[]>, name: Ro<Buffer>, data: Ro<Buffer>): Buffer[] {
    return [
      this.headers.encode(fields),
      Buffer.from(name),
      this.pad4(this.headerLength + name.length),
      Buffer.from(data),
      this.pad4(data.length),
    ];
  }

  private memberChunks(entry: Ro<CpioMember>, inode: number): Buffer[] {
    const name: Buffer = Buffer.from(`${entry.name}\0`, 'utf8');
    const head: number[] = [
      inode,
      entry.mode,
      entry.uid,
      entry.gid,
      this.one,
      entry.mtime,
      entry.data.length,
    ];
    return this.appendMember(
      this.newcFields(head, name.length),
      name,
      entry.data,
    );
  }

  private newcFields(head: Ro<readonly number[]>, nameSize: number): number[] {
    return [
      ...head,
      this.zero,
      this.zero,
      this.zero,
      this.zero,
      nameSize,
      this.zero,
    ];
  }

  private pad4(value: number): Buffer {
    return Buffer.alloc(this.align4(value), this.zero);
  }

  private trailerChunks(now: number): Buffer[] {
    const head: number[] = [
      this.zero,
      this.zero,
      this.zero,
      this.zero,
      this.one,
      Math.floor(now / this.thousand),
      this.zero,
    ];
    return this.appendMember(
      this.newcFields(head, this.trailerName.length),
      this.trailerName,
      Buffer.alloc(this.zero),
    );
  }
}
