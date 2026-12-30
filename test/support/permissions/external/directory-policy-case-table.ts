const ROOT_CASE_TABLE: readonly string[] = [
  'allow all|allow:*|/',
  'allow rooted double-star|allow:/**|/',
  'allow rooted star|allow:/*|/',
  'allow subtree double-star|allow:ROOT/work/**|ROOT/work',
  'allow subtree star|allow:ROOT/work/*|ROOT/work',
  'skip trailing slash|allow:ROOT/work//**|',
  'skip plain path|allow:ROOT/work|',
  'skip mid double-star|allow:ROOT/*/cache/**|',
  'skip mid question glob|allow:ROOT/?/cache/**|',
  'skip doubled root slash|allow://**|',
  'skip relative path|allow:tmp/**|',
  'match action star wildcard|allow:ROOT/a/**:external_*|ROOT/a',
  'match action question wildcard|allow:ROOT/b/**:external_direct?ry|ROOT/b',
  'skip other actions|allow:ROOT/a/**:fs_command;allow:ROOT/b/**:external.directory*|',
  'sort and merge roots|allow:ROOT/b/**;allow:ROOT/work/**;allow:ROOT/work/secret/**|ROOT/b;ROOT/work',
  'drop roots under filesystem root|allow:ROOT/work/**;allow:*|/',
  'ignore earlier deny and ask|deny:ROOT/work/**;ask:/var/**;allow:ROOT/work/**|ROOT/work',
  'keep allow beside disjoint deny|allow:ROOT/work/**;deny:/var/run/**|ROOT/work',
  'drop allow with descendant deny|allow:ROOT/work/**;deny:ROOT/work/secret/**|',
  'drop allow with ancestor ask|allow:ROOT/work/sub/**;ask:ROOT/**|',
  'drop allow with equal deny|allow:ROOT/work/**;deny:ROOT/work/**|',
  'drop star allow with later deny|allow:*;deny:ROOT/a/**|',
  'drop allow with later star deny|allow:ROOT/a/**;deny:*|',
  'drop allow with question-glob deny|allow:ROOT/work/**;deny:ROOT/work/se?ret/**|',
  'keep allow beside wildcard deny|allow:ROOT/work/**;deny:/home/*/secret/**|ROOT/work',
  'drop allow with leading-question deny|allow:ROOT/work/**;deny:?ome/**|',
  'drop allow with shorter prefix deny|allow:ROOT/work/**;deny:ROOT/w*|',
  'drop root allow with wildcard deny|allow:*;deny:ROOT/*/x|',
  'drop allow with literal deny|allow:ROOT/work/**;deny:ROOT/work/file|',
];

/**
 * Encoded external-directory policy root-case table.
 */
export const directoryPolicyCaseTable = { rows: ROOT_CASE_TABLE };
