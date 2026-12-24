import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"text, sort, sed and pipe tools","cases":[{"input":{"numeric":true,"unique":true},"name":"sorts \
numerically and uniquely","tool":"sort","expect":{"stdin":"10 b\\n2 a\\n2 a\\n","stdoutEquals":"2 a\\n10 \
b\\n"}},{"input":{"reverse":true},"name":"reverses the order","tool":"sort","expect":{"stdin":"a\\nb\\n",\
"stdoutEquals":"b\\na\\n"}},{"input":{"field":{"$value":0},"ignoreCase":true,"separator":" "},\
"name":"sorts by a case-insensitive field","tool":"sort","expect":{"stdin":"x B\\ny a\\n",\
"stdoutEquals":"y a\\nx B\\n"}},{"input":{"count":true},"name":"counts duplicate groups","tool":"uniq",\
"expect":{"stdin":"a\\na\\nb\\n","stdoutContains":"2 a"}},{"input":{"repeated":true},"name":"keeps only \
repeated lines","tool":"uniq","expect":{"stdin":"a\\na\\nb\\n","stdoutEquals":"a\\n"}},\
{"input":{"ignoreCase":true,"uniqueOnly":true},"name":"keeps unique lines ignoring case","tool":"uniq",\
"expect":{"stdin":"a\\nA\\nb\\n","stdoutEquals":"b\\n"}},{"input":{"skipChars":{"$value":1},\
"skipFields":{"$value":2}},"name":"skips leading fields","tool":"uniq","expect":{"stdin":"x a\\ny a\\n",\
"stdoutEquals":"x a\\n"}},{"input":{"delimiter":":","fields":"1,3"},"name":"cuts selected fields",\
"tool":"cut","expect":{"stdin":"a:b:c:d\\n","stdoutEquals":"a:c\\n"}},{"input":{"complement":true,\
"delimiter":":","fields":"2"},"name":"complements a field","tool":"cut","expect":{"stdin":"a:b:c\\n",\
"stdoutEquals":"a:c\\n"}},{"input":{"characters":"1-2"},"name":"cuts character ranges","tool":"cut",\
"expect":{"stdin":"abcd\\n","stdoutEquals":"ab\\n"}},{"input":{"bytes":"2"},"name":"cuts bytes",\
"tool":"cut","expect":{"stdin":"abc\\n","stdoutEquals":"b\\n"}},{"input":{"delimiter":":","fields":"1",\
"onlyDelimited":true},"name":"keeps lines without a delimiter","tool":"cut",\
"expect":{"stdin":"plain\\na:b\\n","stdoutEquals":"plain\\na\\n"}},{"input":{},"name":"rejects a request \
with no selector","tool":"cut","expect":{"error":"invalid","stdin":"x"}},{"input":{"set1":"a-z",\
"set2":"A-Z"},"name":"translates a range","tool":"tr","expect":{"stdin":"abc\\n",\
"stdoutEquals":"ABC\\n"}},{"input":{"delete":true,"set1":"0-9"},"name":"deletes a range","tool":"tr",\
"expect":{"stdin":"a1b2\\n","stdoutEquals":"ab\\n"}},{"input":{"set1":"a","squeeze":true},\
"name":"squeezes repeats","tool":"tr","expect":{"stdin":"aaab\\n","stdoutEquals":"ab\\n"}},\
{"input":{"complement":true,"delete":true,"set1":"a-z"},"name":"deletes the complement of a range",\
"tool":"tr","expect":{"stdin":"a1b!\\n","stdoutEquals":"ab\\n"}},{"input":{"set1":"[:digit:]","set2":"x"},\
"name":"translates a character class","tool":"tr","expect":{"stdin":"a1b2\\n","stdoutEquals":"axbx\\n"}},\
{"input":{"set1":"\\\\"},"name":"rejects a dangling backslash","tool":"tr","expect":{"error":"invalid",\
"stdin":"x"}}]}
`;

const HOOKS: string = `
{"values":[2,0,1]}
`;

defineDecodedSuite(Q1, HOOKS);
