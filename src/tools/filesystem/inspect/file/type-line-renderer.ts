import type { FileType } from '@/core/fs/file-type.js';

/** Renders one `file` tool output line for a detected file type. */
export class FileTypeLineRenderer {
  private readonly mime: boolean;

  public constructor(mime: boolean) {
    this.mime = mime;
  }

  public render(requested: string, type: FileType): string {
    return `${requested}: ${this.mime ? type.mime : type.description}`;
  }
}
