export const CAT_SCHEMA_DATA: string = `
{"additionalProperties":false,"type":"object","properties":{"number":{"description":"Number all output \
lines (\`-n\`).","type":"boolean"},"numberNonBlank":{"description":"Number only non-blank lines \
(\`-b\`).","type":"boolean"},"path":{"minLength":1,"description":"Alias for a single element of \
\`paths\`.","type":"string"},"paths":{"description":"Files to concatenate. Omit to read stdin.",\
"type":"array","items":{"minLength":1,"type":"string"}},"showEnds":{"description":"Show line ends as \
\`$\` (\`-E\`).","type":"boolean"},"showNonPrinting":{"description":"Show non-printing characters \
(\`-v\`).","type":"boolean"},"showTabs":{"description":"Show tabs as \`^I\` (\`-T\`).","type":"boolean"},\
"squeezeBlank":{"description":"Collapse repeated blank lines (\`-s\`).","type":"boolean"}}}
`;
