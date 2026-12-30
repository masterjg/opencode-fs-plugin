import type { FileType } from '@/core/fs/file-type.js';

/**
 * Renders one `file` tool output line for a detected file type.
 */
export class TypeLineRenderer {
  private readonly mime: boolean;

  /**
   * Creates the type line renderer instance.
   *
   * @param mime The mime input.
   */
  public constructor(mime: boolean) {
    this.mime = mime;
  }

  /**
   * Renders the configured value.
   *
   * @param requested The requested input.
   * @param type The type input.
   * @returns The resulting value.
   */
  public render(requested: string, type: FileType): string {
    return `${requested}: ${this.mime ? type.mime : type.description}`;
  }
}
