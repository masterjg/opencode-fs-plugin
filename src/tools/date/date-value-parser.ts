/** Parses a date input value into a Date instance. */
export interface DateValueParser {
  readonly parse: (value: string | undefined, now: number) => Date;
}
