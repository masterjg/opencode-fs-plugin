import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { CpioHeaderDefaults } from '@/tools/archive/cpio/header/cpio-header-defaults.js';
import { CpioHeaderLayout } from '@/tools/archive/cpio/header/cpio-header-layout.js';
import { FourByteCpioPadding } from '@/tools/archive/cpio/records/four-byte-cpio-padding.js';
import { CpioHeaderEncoder as NewcCpioHeaderEncoder } from '@/tools/archive/cpio/newc/cpio-header-encoder.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { TimeUnits } from '@/core/time-units.js';

const ABSENT_CHECKSUM = 0;

const ABSENT_DEVICE_NUMBER = 0;

const ABSENT_INODE = 0;

const FIRST_MEMBER_INODE = 1;

const PADDING_FILL_BYTE = 0;

const REGULAR_FILE_LINK_COUNT = 1;

const TRAILER_NAME = 'TRAILER!!!\0';

/**
 * Encodes cpio members and a trailer into a GNU-padded newc archive.
 */
export class CpioEncoder {
  private readonly absentChecksum: number = ABSENT_CHECKSUM;

  private readonly absentDeviceNumber: number = ABSENT_DEVICE_NUMBER;

  private readonly headers: NewcCpioHeaderEncoder;

  private readonly padding: FourByteCpioPadding = new FourByteCpioPadding();

  private readonly trailerName: Buffer = Buffer.from(TRAILER_NAME, 'utf8');

  /**
   * Creates the cpio encoder instance.
   *
   * @param headers The headers input.
   */
  public constructor(headers: NewcCpioHeaderEncoder = new NewcCpioHeaderEncoder()) {
    this.headers = headers;
  }

  /**
   * Handles the encode operation.
   *
   * @param entries The entries input.
   * @param now The now input.
   * @returns The resulting value.
   */
  public encode(entries: Ro<readonly ArchiveMember[]>, now: number = Date.now()): Buffer {
    const chunks: Buffer[] = [];
    let inode: number = FIRST_MEMBER_INODE;
    for (const entry of entries) {
      chunks.push(...this.memberChunks(entry, inode));
      inode += SequenceIndexes.next;
    }
    chunks.push(...this.trailerChunks(now));
    return Buffer.concat(chunks);
  }

  /**
   * Appends the member.
   *
   * @param fields The fields input.
   * @param name The name input.
   * @param data The data input.
   * @returns The resulting value.
   */
  private appendMember(fields: Ro<readonly number[]>, name: Ro<Buffer>, data: Ro<Buffer>): Buffer[] {
    return [
      this.headers.encode(fields),
      Buffer.from(name),
      this.pad4(CpioHeaderLayout.headerLength + name.length),
      Buffer.from(data),
      this.pad4(data.length),
    ];
  }

  /**
   * Handles the member chunks operation.
   *
   * @param entry The entry input.
   * @param inode The inode input.
   * @returns The resulting value.
   */
  private memberChunks(entry: Ro<ArchiveMember>, inode: number): Buffer[] {
    const name: Buffer = Buffer.from(`${entry.name}\0`, 'utf8');
    const head: number[] = [
      inode,
      entry.mode,
      entry.uid,
      entry.gid,
      REGULAR_FILE_LINK_COUNT,
      entry.mtime,
      entry.data.length,
    ];
    return this.appendMember(
      this.newcFields(head, name.length),
      name,
      entry.data,
    );
  }

  /**
   * Handles the newc fields operation.
   *
   * @param head The head input.
   * @param nameSize The name size input.
   * @returns The resulting value.
   */
  private newcFields(head: Ro<readonly number[]>, nameSize: number): number[] {
    return [
      ...head,
      this.absentDeviceNumber,
      this.absentDeviceNumber,
      this.absentDeviceNumber,
      this.absentDeviceNumber,
      nameSize,
      this.absentChecksum,
    ];
  }

  /**
   * Handles the pad4 operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private pad4(value: number): Buffer {
    return Buffer.alloc(this.padding.padding(value), PADDING_FILL_BYTE);
  }

  /**
   * Handles the trailer chunks operation.
   *
   * @param now The now input.
   * @returns The resulting value.
   */
  private trailerChunks(now: number): Buffer[] {
    const head: number[] = [
      ABSENT_INODE,
      CpioHeaderDefaults.absentMode,
      CpioHeaderDefaults.absentOwnerId,
      CpioHeaderDefaults.absentOwnerId,
      REGULAR_FILE_LINK_COUNT,
      Math.floor(now / TimeUnits.millisecondsPerSecond),
      CollectionSizes.empty,
    ];
    return this.appendMember(
      this.newcFields(head, this.trailerName.length),
      this.trailerName,
      Buffer.alloc(CollectionSizes.empty),
    );
  }
}
