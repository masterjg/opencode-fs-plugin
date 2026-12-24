type SplitLine<Text extends string> = Text extends `${infer Head}\n${infer Tail}`
  ? [Head, ...SplitLine<Tail>]
  : [Text];
type MergeObjects<Parts extends readonly object[]> = Parts extends readonly [
  infer Head extends object,
  ...infer Tail extends readonly object[],
]
  ? Head & MergeObjects<Tail>
  : object;
type SplitDelimiter<Text extends string, Delimiter extends string>
  = Text extends `${infer Head}${Delimiter}${infer Tail}`
    ? [Head, ...SplitDelimiter<Tail, Delimiter>]
    : [Text];
type LiteralUnion<Text extends string> = SplitDelimiter<Text, '|'>[number];
type LeafType<Text extends string> = Text extends 'b'
  ? boolean
  : Text extends 's'
    ? string
    : Text extends 'i'
      ? number
      : Text extends 'u'
        ? unknown
        : Text extends `l(${infer Values})`
          ? LiteralUnion<Values>
          : Text extends `r(${infer Value})`
            ? Record<string, LeafType<Value>>
            : never;
type ParseType<Text extends string> = Text extends `${infer Inner}[]`
  ? ParseType<Inner>[]
  : ParseTypeLeaf<Text>;
type ParseTypeLeaf<Text extends string> = Text extends `o(${infer Fields})`
  ? ParseNestedFields<Fields, ','>
  : LeafType<Text>;
type ParseNestedFields<Text extends string, Delimiter extends string>
  = MergeObjects<ParseFieldParts<SplitDelimiter<Text, Delimiter>>>;
type ParseFieldParts<Parts extends readonly string[]> = {
  [Index in keyof Parts]: Parts[Index] extends ''
    ? object
    : Parts[Index] extends `${infer Name}:${infer Value}`
      ? ParseOneField<Name, Value>
      : object;
};
type ParseOneField<Name extends string, Value extends string> = Value extends `${infer Base}?`
  ? { readonly [Key in Name]?: ParseType<Base> }
  : { readonly [Key in Name]: ParseType<Value> };
export type SchemaInput<Spec extends string> = MergeObjects<ParseFieldParts<SplitLine<Spec>>>;
