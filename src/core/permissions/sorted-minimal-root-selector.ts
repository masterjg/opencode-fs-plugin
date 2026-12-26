import type { MinimalRootSelector } from './minimal-root-selector.js';

const ROOT_PATH = '/';

/** Sorts unique roots and removes entries covered by an ancestor root. */
export class SortedMinimalRootSelector implements MinimalRootSelector {
  private readonly rootPath: string = ROOT_PATH;

  public select(roots: readonly string[]): readonly string[] {
    const unique: readonly string[] = [...new Set(roots)].sort();
    return unique.filter(
      (root: string): boolean => !unique.some(
        (other: string): boolean => this.isCovered(root, other),
      ),
    );
  }

  private isCovered(root: string, other: string): boolean {
    return other !== root
      && (other === this.rootPath || root.startsWith(`${other}${this.rootPath}`));
  }
}
