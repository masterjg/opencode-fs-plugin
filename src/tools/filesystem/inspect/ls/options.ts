/**
 * Flag options shared by ls listing, sorting, and formatting.
 */
export interface Options {
  readonly all?: boolean;
  readonly almostAll?: boolean;
  readonly classify?: boolean;
  readonly directory?: boolean;
  readonly extensionSort?: boolean;
  readonly fullTime?: boolean;
  readonly groupDirectoriesFirst?: boolean;
  readonly hide?: readonly string[];
  readonly human?: boolean;
  readonly ignore?: readonly string[];
  readonly inode?: boolean;
  readonly long?: boolean;
  readonly noGroup?: boolean;
  readonly noOwner?: boolean;
  readonly numericIds?: boolean;
  readonly onePerLine?: boolean;
  readonly quote?: boolean;
  readonly recursive?: boolean;
  readonly reverse?: boolean;
  readonly size?: boolean;
  readonly slash?: boolean;
  readonly sortBy?: 'name' | 'size' | 'time' | 'none';
  readonly timeStyle?: 'full-iso' | 'long-iso' | 'iso' | 'locale';
  readonly versionSort?: boolean;
}
