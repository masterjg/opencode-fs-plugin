
const ROOT_PATH = '/';

/**
 * Sorts unique roots and removes entries covered by an ancestor root.
 */
export class SortedMinimalRootSelector {
  private readonly rootPath: string = ROOT_PATH;

  /**
   * Selects the configured value.
   *
   * @param roots The roots input.
   * @returns The resulting value.
   */
  public select(roots: readonly string[]): readonly string[] {
    const unique: readonly string[] = [...new Set(roots)].sort();
    return unique.filter(
      (root: string): boolean => !unique.some(
        (other: string): boolean => this.isCovered(root, other),
      ),
    );
  }

  /**
   * Checks the covered condition.
   *
   * @param root The root input.
   * @param other The other input.
   * @returns The resulting value.
   */
  private isCovered(root: string, other: string): boolean {
    return other !== root
      && (other === this.rootPath || root.startsWith(`${other}${this.rootPath}`));
  }
}
