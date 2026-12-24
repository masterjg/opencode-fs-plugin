export const HEAD_SCHEMA_DATA: string = `
{"additionalProperties":false,"type":"object","properties":{"bytes":{"minimum":1,"description":"Number of \
bytes (\`-c\`).","type":"integer"},"lines":{"minimum":1,"description":"Number of lines. Default: 10 \
(\`-n\`).","type":"integer"},"paths":{"description":"Files to read. Omit to read stdin.","type":"array",\
"items":{"minLength":1,"type":"string"}},"quiet":{"description":"Never print file headers (\`-q\`).",\
"type":"boolean"},"skip":{"minimum":0,"description":"Skip this many leading lines before output (\`sed -n \
'a,bp'\` ranges).","type":"integer"},"verbose":{"description":"Always print file headers (\`-v\`).",\
"type":"boolean"}}}
`;
