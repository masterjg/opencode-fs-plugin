import { decodeNumberMap, requiredValue } from './encoded-data.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../src/core/numbers.js';

const NUMBER_DATA: ReadonlyMap<string, number> = decodeNumberMap(`
{"magic0":"0","magic0o010644":"4516","magic0o040300":"16576","magic0o100":"64","magic0o100644":"33188",\
"magic0o101776":"33790","magic0o104755":"35309","magic0o1755":"1005","magic0o311":"201",\
"magic0o600":"384","magic0o644":"420","magic0o700":"448","magic0o755":"493","magic0o7777":"4095",\
"magic0x01021994":"16914836","magic0x05":"5","magic0x0a":"10","magic0x100000000":"4294967296",\
"magic0x20":"32","magic0x41":"65","magic0x47":"71","magic0x4e":"78","magic0x61":"97","magic0x89":"137",\
"magic0xef53":"61267","magic0xffffffff":"4294967295","magic10":"10","magic10000":"10000",\
"magic1024":"1024","magic11":"11","magic120":"120","magic12345":"12345","magic130":"130","magic15":"15",\
"magic1577836800":"1577836800","magic192":"192","magic1p5":"1.5","magic200":"200","magic201":"201",\
"magic250":"250","magic257":"257","magic300":"300","magic302":"302","magic31":"31","magic4":"4",\
"magic4096":"4096","magic443":"443","magic5":"5","magic5000":"5000","magic60":"60","magic64":"64",\
"magic8000":"8000","magic86460":"86460","magic99":"99","magic0o020644":"8612","magic0o040755":"16877",\
"magic0o1000":"512","magic0o100666":"33206","magic0o101777":"33791","magic0o120777":"41471",\
"magic0o1777":"1023","magic0o40755":"16877","magic0o6000":"3072","magic0o666":"438","magic0o744":"484",\
"magic0o7755":"4077","magic0x00":"0","magic0x02014b50":"33639248","magic0x06":"6","magic0x0d":"13",\
"magic0x1234":"4660","magic0x30":"48","magic0x45":"69","magic0x4b":"75","magic0x50":"80","magic0x62":"98",\
"magic0x8b":"139","magic0xfe":"254","magic100":"100","magic1000000":"1000000","magic108":"108",\
"magic110":"110","magic120000":"120000","magic124":"124","magic14":"14","magic1500":"1500","magic16":"16",\
"magic172":"172","magic1969":"1969","magic2":"2","magic2000":"2000","magic2020":"2020",\
"magic2147483648":"2147483648","magic255":"255","magic260":"260","magic3":"3","magic3000":"3000",\
"magic303":"303","magic36":"36","magic400":"400","magic42":"42","magic46":"46","magic50":"50",\
"magic511":"511","magic600":"600","magic7":"7","magic8":"8","magic8080":"8080","magic8888":"8888",\
"magic90":"90","magic999999":"999999","magic0o000":"0","magic0o022":"18","magic0o060644":"24996",\
"magic0o100000":"32768","magic0o100777":"33279","magic0o104644":"35236","magic0o140644":"49572",\
"magic0o2755":"1517","magic0o444":"292","magic0o640":"416","magic0o6755":"3565","magic0o750":"488",\
"magic0o777":"511","magic0x01":"1","magic0x04034b50":"67324752","magic0x06054b50":"101010256",\
"magic0x1f":"31","magic0x3d":"61","magic0x46":"70","magic0x4c":"76","magic0x53":"83","magic0x7f":"127",\
"magic0xff":"255","magic1":"1","magic1000":"1000","magic1000000000000":"1000000000000","magic12":"12",\
"magic123":"123","magic148":"148","magic1572864":"1572864","magic168":"168","magic172800":"172800",\
"magic20":"20","magic2000000":"2000000","magic2068":"2068","magic22":"22","magic256":"256",\
"magic263":"263","magic30":"30","magic30000":"30000","magic307":"307","magic404":"404","magic500":"500",\
"magic512":"512","magic6":"6","magic60000":"60000","magic677":"677","magic7200":"7200","magic80":"80",\
"magic8192":"8192","magic90000":"90000"}
`);

/** Numeric literal result for common exact-value names. */
type MagicResult<Name extends string> = Name extends 'magic0'
  ? typeof ZERO
  : Name extends 'magic1'
    ? typeof ONE
    : Name extends 'magic2'
      ? typeof TWO
      : number;

/** Checks whether a stored number matches the literal mapping for its name. */
const isMagicResult = function isMagicResult<Name extends string>(
  value: number,
  name: Name,
): value is MagicResult<Name> {
  const validZero: boolean = value === ZERO;
  if (name === 'magic0') {
    return validZero;
  }
  if (name === 'magic1') {
    return value === ONE;
  }
  return name !== 'magic2' || value === TWO;
};

/** Returns the named test numeric constant. */
export const mv = function mv<Name extends string>(name: Name): MagicResult<Name> {
  const value: number = requiredValue(NUMBER_DATA, name);
  if (!isMagicResult(value, name)) {
    throw new RangeError(`unexpected value for ${name}`);
  }
  return value;
};

/** Shared bigint test constant. */
export const magic5n = 5n;
