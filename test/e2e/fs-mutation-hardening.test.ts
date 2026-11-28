/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import type * as NodeCrypto from "node:crypto";
import type * as NodeFs from "node:fs/promises";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { preserve } from "../../src/core/fsutil.js";
import { Sandbox } from "../../src/core/sandbox.js";
import { cpTool } from "../../src/tools/cp.js";
import { mktempTool } from "../../src/tools/mktemp.js";
import { mvTool } from "../../src/tools/mv.js";
import { makeRoot, pathExists, runSpec } from "../helpers.js";

vi.mock("node:crypto", async (importOriginal: <T = unknown>() => Promise<T>) : Promise<{ randomBytes: (size: number) => Buffer<ArrayBuffer>; createHash(algorithm: string, options?: HashOptions): Hash; createHmac(algorithm: string, key: BinaryLike | KeyObject, options?: Stream.TransformOptions): Hmac; createCipheriv(algorithm: CipherCCMTypes, key: CipherKey, iv: BinaryLike, options: CipherCCMOptions): CipherCCM; createCipheriv(algorithm: CipherOCBTypes, key: CipherKey, iv: BinaryLike, options: CipherOCBOptions): CipherOCB; createCipheriv(algorithm: CipherGCMTypes, key: CipherKey, iv: BinaryLike, options?: CipherGCMOptions): CipherGCM; createCipheriv(algorithm: CipherChaCha20Poly1305Types, key: CipherKey, iv: BinaryLike, options?: CipherChaCha20Poly1305Options): CipherChaCha20Poly1305; createCipheriv(algorithm: string, key: CipherKey, iv: BinaryLike | null, options?: Stream.TransformOptions): Cipheriv; createDecipheriv(algorithm: CipherCCMTypes, key: CipherKey, iv: BinaryLike, options: CipherCCMOptions): DecipherCCM; createDecipheriv(algorithm: CipherOCBTypes, key: CipherKey, iv: BinaryLike, options: CipherOCBOptions): DecipherOCB; createDecipheriv(algorithm: CipherGCMTypes, key: CipherKey, iv: BinaryLike, options?: CipherGCMOptions): DecipherGCM; createDecipheriv(algorithm: CipherChaCha20Poly1305Types, key: CipherKey, iv: BinaryLike, options?: CipherChaCha20Poly1305Options): DecipherChaCha20Poly1305; createDecipheriv(algorithm: string, key: CipherKey, iv: BinaryLike | null, options?: Stream.TransformOptions): Decipheriv; generateKey(type: "hmac" | "aes", options: { length: number; }, callback: (err: Error | null, key: KeyObject) => void): void; generateKeySync(type: "hmac" | "aes", options: { length: number; }): KeyObject; createPrivateKey(key: PrivateKeyInput | RawPrivateKeyInput | JsonWebKeyInput | string | NodeJS.ArrayBufferView): KeyObject; createPublicKey(key: PublicKeyInput | RawPublicKeyInput | JsonWebKeyInput | string | NodeJS.ArrayBufferView | KeyObject): KeyObject; createSecretKey(key: NodeJS.ArrayBufferView): KeyObject; createSecretKey(key: string, encoding: BufferEncoding): KeyObject; createSign(algorithm: string, options?: Stream.WritableOptions): Sign; createVerify(algorithm: string, options?: Stream.WritableOptions): Verify; createDiffieHellman(primeLength: number, generator?: number): DiffieHellman; createDiffieHellman(prime: ArrayBuffer | NodeJS.ArrayBufferView, generator?: number | ArrayBuffer | NodeJS.ArrayBufferView): DiffieHellman; createDiffieHellman(prime: ArrayBuffer | NodeJS.ArrayBufferView, generator: string, generatorEncoding: BinaryToTextEncoding): DiffieHellman; createDiffieHellman(prime: string, primeEncoding: BinaryToTextEncoding, generator?: number | ArrayBuffer | NodeJS.ArrayBufferView): DiffieHellman; createDiffieHellman(prime: string, primeEncoding: BinaryToTextEncoding, generator: string, generatorEncoding: BinaryToTextEncoding): DiffieHellman; getDiffieHellman(groupName: string): DiffieHellmanGroup; createDiffieHellmanGroup(name: string): DiffieHellmanGroup; pbkdf2(password: BinaryLike, salt: BinaryLike, iterations: number, keylen: number, digest: string, callback: (err: Error | null, derivedKey: NonSharedBuffer) => void): void; pbkdf2Sync(password: BinaryLike, salt: BinaryLike, iterations: number, keylen: number, digest: string): NonSharedBuffer; pseudoRandomBytes(size: number): NonSharedBuffer; pseudoRandomBytes(size: number, callback: (err: Error | null, buf: NonSharedBuffer) => void): void; randomInt(max: number): number; randomInt(min: number, max: number): number; randomInt(max: number, callback: (err: Error | null, value: number) => void): void; randomInt(min: number, max: number, callback: (err: Error | null, value: number) => void): void; randomFillSync<T extends NodeJS.ArrayBufferView>(buffer: T, offset?: number, size?: number): T; randomFill<T extends NodeJS.ArrayBufferView>(buffer: T, callback: (err: Error | null, buf: T) => void): void; randomFill<T extends NodeJS.ArrayBufferView>(buffer: T, offset: number, callback: (err: Error | null, buf: T) => void): void; randomFill<T extends NodeJS.ArrayBufferView>(buffer: T, offset: number, size: number, callback: (err: Error | null, buf: T) => void): void; scrypt(password: BinaryLike, salt: BinaryLike, keylen: number, callback: (err: Error | null, derivedKey: NonSharedBuffer) => void): void; scrypt(password: BinaryLike, salt: BinaryLike, keylen: number, options: ScryptOptions, callback: (err: Error | null, derivedKey: NonSharedBuffer) => void): void; scryptSync(password: BinaryLike, salt: BinaryLike, keylen: number, options?: ScryptOptions): NonSharedBuffer; publicEncrypt(key: RsaPublicKey | RsaPrivateKey | KeyLike, buffer: NodeJS.ArrayBufferView | string): NonSharedBuffer; publicDecrypt(key: RsaPublicKey | RsaPrivateKey | KeyLike, buffer: NodeJS.ArrayBufferView | string): NonSharedBuffer; privateDecrypt(privateKey: RsaPrivateKey | KeyLike, buffer: NodeJS.ArrayBufferView | string): NonSharedBuffer; privateEncrypt(privateKey: RsaPrivateKey | KeyLike, buffer: NodeJS.ArrayBufferView | string): NonSharedBuffer; getCiphers(): string[]; getCurves(): string[]; getFips(): 1 | 0; setFips(bool: boolean): void; getHashes(): string[]; createECDH(curveName: string): ECDH; timingSafeEqual(a: NodeJS.ArrayBufferView, b: NodeJS.ArrayBufferView): boolean; generateKeyPairSync(type: "rsa", options: RSAKeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "rsa", options: RSAKeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "rsa", options: RSAKeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "rsa", options: RSAKeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "rsa", options: RSAKeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "rsa-pss", options: RSAPSSKeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "rsa-pss", options: RSAPSSKeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "rsa-pss", options: RSAPSSKeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "rsa-pss", options: RSAPSSKeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "rsa-pss", options: RSAPSSKeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "dsa", options: DSAKeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "dsa", options: DSAKeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "dsa", options: DSAKeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "dsa", options: DSAKeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "dsa", options: DSAKeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "ec", options: ECKeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "ec", options: ECKeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "ec", options: ECKeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "ec", options: ECKeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "ec", options: ECKeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "ed25519", options: ED25519KeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "ed25519", options: ED25519KeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "ed25519", options: ED25519KeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "ed25519", options: ED25519KeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "ed25519", options?: ED25519KeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "ed448", options: ED448KeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "ed448", options: ED448KeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "ed448", options: ED448KeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "ed448", options: ED448KeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "ed448", options?: ED448KeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "x25519", options: X25519KeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "x25519", options: X25519KeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "x25519", options: X25519KeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "x25519", options: X25519KeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "x25519", options?: X25519KeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "x448", options: X448KeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "x448", options: X448KeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "x448", options: X448KeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "x448", options: X448KeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "x448", options?: X448KeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "ml-dsa-44" | "ml-dsa-65" | "ml-dsa-87", options: MLDSAKeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "ml-dsa-44" | "ml-dsa-65" | "ml-dsa-87", options: MLDSAKeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "ml-dsa-44" | "ml-dsa-65" | "ml-dsa-87", options: MLDSAKeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "ml-dsa-44" | "ml-dsa-65" | "ml-dsa-87", options: MLDSAKeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "ml-dsa-44" | "ml-dsa-65" | "ml-dsa-87", options?: MLDSAKeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "ml-kem-1024" | "ml-kem-512" | "ml-kem-768", options: MLKEMKeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "ml-kem-1024" | "ml-kem-512" | "ml-kem-768", options: MLKEMKeyPairOptions<"pem", "der">): KeyPairSyncResult<string, NonSharedBuffer>; generateKeyPairSync(type: "ml-kem-1024" | "ml-kem-512" | "ml-kem-768", options: MLKEMKeyPairOptions<"der", "pem">): KeyPairSyncResult<NonSharedBuffer, string>; generateKeyPairSync(type: "ml-kem-1024" | "ml-kem-512" | "ml-kem-768", options: MLKEMKeyPairOptions<"der", "der">): KeyPairSyncResult<NonSharedBuffer, NonSharedBuffer>; generateKeyPairSync(type: "ml-kem-1024" | "ml-kem-512" | "ml-kem-768", options?: MLKEMKeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPairSync(type: "slh-dsa-sha2-128f" | "slh-dsa-sha2-128s" | "slh-dsa-sha2-192f" | "slh-dsa-sha2-192s" | "slh-dsa-sha2-256f" | "slh-dsa-sha2-256s" | "slh-dsa-shake-128f" | "slh-dsa-shake-128s" | "slh-dsa-shake-192f" | "slh-dsa-shake-192s" | "slh-dsa-shake-256f" | "slh-dsa-shake-256s", options: SLHDSAKeyPairOptions<"pem", "pem">): KeyPairSyncResult<string, string>; generateKeyPairSync(type: "slh-dsa-sha2-128f" | "slh-dsa-sha2-128s" | "slh-dsa-sha2-192f" | "slh-dsa-sha2-192s" | "slh-dsa-sha2-256f" | "slh-dsa-sha2-256s" | "slh-dsa-shake-128f" | "slh-dsa-shake-128s" | "slh-dsa-shake-192f" | "slh-dsa-shake-192s" | "slh-dsa-shake-256f" | "slh-dsa-shake-256s", options: SLHDSAKeyPairOptions<"pem", "der">): KeyPairSyncResult<string, Buffer>; generateKeyPairSync(type: "slh-dsa-sha2-128f" | "slh-dsa-sha2-128s" | "slh-dsa-sha2-192f" | "slh-dsa-sha2-192s" | "slh-dsa-sha2-256f" | "slh-dsa-sha2-256s" | "slh-dsa-shake-128f" | "slh-dsa-shake-128s" | "slh-dsa-shake-192f" | "slh-dsa-shake-192s" | "slh-dsa-shake-256f" | "slh-dsa-shake-256s", options: SLHDSAKeyPairOptions<"der", "pem">): KeyPairSyncResult<Buffer, string>; generateKeyPairSync(type: "slh-dsa-sha2-128f" | "slh-dsa-sha2-128s" | "slh-dsa-sha2-192f" | "slh-dsa-sha2-192s" | "slh-dsa-sha2-256f" | "slh-dsa-sha2-256s" | "slh-dsa-shake-128f" | "slh-dsa-shake-128s" | "slh-dsa-shake-192f" | "slh-dsa-shake-192s" | "slh-dsa-shake-256f" | "slh-dsa-shake-256s", options: SLHDSAKeyPairOptions<"der", "der">): KeyPairSyncResult<Buffer, Buffer>; generateKeyPairSync(type: "slh-dsa-sha2-128f" | "slh-dsa-sha2-128s" | "slh-dsa-sha2-192f" | "slh-dsa-sha2-192s" | "slh-dsa-sha2-256f" | "slh-dsa-sha2-256s" | "slh-dsa-shake-128f" | "slh-dsa-shake-128s" | "slh-dsa-shake-192f" | "slh-dsa-shake-192s" | "slh-dsa-shake-256f" | "slh-dsa-shake-256s", options?: SLHDSAKeyPairKeyObjectOptions): KeyPairKeyObjectResult; generateKeyPair: typeof generateKeyPair; sign(algorithm: string | null | undefined, data: NodeJS.ArrayBufferView, key: KeyLike | SignKeyObjectInput | SignPrivateKeyInput | SignJsonWebKeyInput): NonSharedBuffer; sign(algorithm: string | null | undefined, data: NodeJS.ArrayBufferView, key: KeyLike | SignKeyObjectInput | SignPrivateKeyInput | SignJsonWebKeyInput, callback: (error: Error | null, data: NonSharedBuffer) => void): void; verify(algorithm: string | null | undefined, data: NodeJS.ArrayBufferView, key: KeyLike | VerifyKeyObjectInput | VerifyPublicKeyInput | VerifyJsonWebKeyInput, signature: NodeJS.ArrayBufferView): boolean; verify(algorithm: string | null | undefined, data: NodeJS.ArrayBufferView, key: KeyLike | VerifyKeyObjectInput | VerifyPublicKeyInput | VerifyJsonWebKeyInput, signature: NodeJS.ArrayBufferView, callback: (error: Error | null, result: boolean) => void): void; decapsulate(key: KeyLike | PrivateKeyInput | RawPrivateKeyInput | JsonWebKeyInput, ciphertext: ArrayBuffer | NodeJS.ArrayBufferView): NonSharedBuffer; decapsulate(key: KeyLike | PrivateKeyInput | RawPrivateKeyInput | JsonWebKeyInput, ciphertext: ArrayBuffer | NodeJS.ArrayBufferView, callback: (err: Error, sharedKey: NonSharedBuffer) => void): void; diffieHellman(options: { privateKey: KeyLike | PrivateKeyInput; publicKey: KeyLike | PublicKeyInput; }): NonSharedBuffer; diffieHellman(options: { privateKey: KeyLike | PrivateKeyInput; publicKey: KeyLike | PublicKeyInput; }, callback: (err: Error | null, secret: NonSharedBuffer) => void): void; encapsulate(key: KeyLike | PublicKeyInput | RawPublicKeyInput | JsonWebKeyInput): { sharedKey: NonSharedBuffer; ciphertext: NonSharedBuffer; }; encapsulate(key: KeyLike | PublicKeyInput | RawPublicKeyInput | JsonWebKeyInput, callback: (err: Error, result: { sharedKey: NonSharedBuffer; ciphertext: NonSharedBuffer; }) => void): void; hash(algorithm: string, data: BinaryLike, options?: OneShotDigestOptionsWithStringEncoding | BinaryToTextEncoding): string; hash(algorithm: string, data: BinaryLike, options: OneShotDigestOptionsWithBufferEncoding | "buffer"): NonSharedBuffer; hash(algorithm: string, data: BinaryLike, options: OneShotDigestOptions | BinaryToTextEncoding | "buffer"): string | NonSharedBuffer; getCipherInfo(nameOrNid: string | number, options?: CipherInfoOptions): CipherInfo | undefined; hkdf(digest: string, irm: BinaryLike | KeyObject, salt: BinaryLike, info: BinaryLike, keylen: number, callback: (err: Error | null, derivedKey: ArrayBuffer) => void): void; hkdfSync(digest: string, ikm: BinaryLike | KeyObject, salt: BinaryLike, info: BinaryLike, keylen: number): ArrayBuffer; secureHeapUsed(): SecureHeapUsage; randomUUID(options?: RandomUUIDOptions): UUID; randomUUIDv7(options?: RandomUUIDV7Options): UUID; generatePrime(size: number, callback: (err: Error | null, prime: ArrayBuffer) => void): void; generatePrime(size: number, options: GeneratePrimeOptionsBigInt, callback: (err: Error | null, prime: bigint) => void): void; generatePrime(size: number, options: GeneratePrimeOptionsArrayBuffer, callback: (err: Error | null, prime: ArrayBuffer) => void): void; generatePrime(size: number, options: GeneratePrimeOptions, callback: (err: Error | null, prime: ArrayBuffer | bigint) => void): void; generatePrimeSync(size: number): ArrayBuffer; generatePrimeSync(size: number, options: GeneratePrimeOptionsBigInt): bigint; generatePrimeSync(size: number, options: GeneratePrimeOptionsArrayBuffer): ArrayBuffer; generatePrimeSync(size: number, options: GeneratePrimeOptions): ArrayBuffer | bigint; checkPrime(value: LargeNumberLike, callback: (err: Error | null, result: boolean) => void): void; checkPrime(value: LargeNumberLike, options: CheckPrimeOptions, callback: (err: Error | null, result: boolean) => void): void; checkPrimeSync(candidate: LargeNumberLike, options?: CheckPrimeOptions): boolean; setEngine(engine: string, flags?: number): void; getRandomValues<T extends webcrypto.BufferSource>(typedArray: T): T; argon2(algorithm: Argon2Algorithm, parameters: Argon2Parameters, callback: (err: Error | null, derivedKey: NonSharedBuffer) => void): void; argon2Sync(algorithm: Argon2Algorithm, parameters: Argon2Parameters): NonSharedBuffer; Certificate: typeof Certificate; constants: typeof constants; fips: boolean; Hash: typeof Hash; Hmac: typeof Hmac; KeyObject: typeof KeyObject; Cipheriv: typeof Cipheriv; Decipheriv: typeof Decipheriv; Sign: typeof Sign; Verify: typeof Verify; DiffieHellman: typeof DiffieHellman; DiffieHellmanGroup: DiffieHellmanGroupConstructor; ECDH: typeof ECDH; X509Certificate: typeof X509Certificate; subtle: webcrypto.SubtleCrypto; webcrypto: webcrypto.Crypto; }> => {
  const actual: typeof NodeCrypto = await importOriginal<typeof NodeCrypto>();
  return { ...actual, randomBytes: (size: number) : Buffer<ArrayBuffer> => Buffer.alloc(size) };
});

const copyState: { active: number; max: number; calls: number; yield: boolean; renameError: boolean; beforeRename: null | ((source: string, destination: string) => Promise<void> | void); } = vi.hoisted(() : { active: number; max: number; calls: number; yield: boolean; renameError: boolean; beforeRename: null | ((source: string, destination: string) => Promise<void> | void); } => ({
  active: 0,
  max: 0,
  calls: 0,
  yield: false,
  renameError: false,
  beforeRename: null as null | ((source: string, destination: string) => Promise<void> | void),
}));

vi.mock("node:fs/promises", async (importOriginal: <T = unknown>() => Promise<T>) : Promise<{ copyFile: (src: PathLike, dest: PathLike, mode?: number | undefined) => Promise<void>; rename: (oldPath: PathLike, newPath: PathLike) => Promise<void>; access(path: PathLike, mode?: number): Promise<void>; open(path: PathLike, flags?: string | number, mode?: Mode): Promise<fs.FileHandle>; truncate(path: PathLike, len?: number): Promise<void>; rmdir(path: PathLike, options?: RmDirOptions): Promise<void>; rm(path: PathLike, options?: RmOptions): Promise<void>; mkdir(path: PathLike, options: MakeDirectoryOptions & { recursive: true; }): Promise<string | undefined>; mkdir(path: PathLike, options?: Mode | (MakeDirectoryOptions & { recursive?: false | undefined; }) | null): Promise<void>; mkdir(path: PathLike, options?: Mode | MakeDirectoryOptions | null): Promise<string | undefined>; readdir(path: PathLike, options?: (ObjectEncodingOptions & { withFileTypes?: false | undefined; recursive?: boolean | undefined; }) | BufferEncoding | null): Promise<string[]>; readdir(path: PathLike, options: { encoding: "buffer"; withFileTypes?: false | undefined; recursive?: boolean | undefined; } | "buffer"): Promise<NonSharedBuffer[]>; readdir(path: PathLike, options?: (ObjectEncodingOptions & { withFileTypes?: false | undefined; recursive?: boolean | undefined; }) | BufferEncoding | null): Promise<string[] | NonSharedBuffer[]>; readdir(path: PathLike, options: ObjectEncodingOptions & { withFileTypes: true; recursive?: boolean | undefined; }): Promise<Dirent[]>; readdir(path: PathLike, options: { encoding: "buffer"; withFileTypes: true; recursive?: boolean | undefined; }): Promise<Dirent<NonSharedBuffer>[]>; readlink(path: PathLike, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string>; readlink(path: PathLike, options: BufferEncodingOption): Promise<NonSharedBuffer>; readlink(path: PathLike, options?: ObjectEncodingOptions | string | null): Promise<string | NonSharedBuffer>; symlink(target: PathLike, path: PathLike, type?: string | null): Promise<void>; lstat(path: PathLike, opts?: StatOptions & { bigint?: false | undefined; }): Promise<Stats>; lstat(path: PathLike, opts: StatOptions & { bigint: true; }): Promise<BigIntStats>; lstat(path: PathLike, opts?: StatOptions): Promise<Stats | BigIntStats>; stat(path: PathLike, opts?: StatOptions & { bigint?: false | undefined; }): Promise<Stats>; stat(path: PathLike, opts: StatOptions & { bigint: true; }): Promise<BigIntStats>; stat(path: PathLike, opts?: StatOptions): Promise<Stats | BigIntStats>; statfs(path: PathLike, opts?: StatFsOptions & { bigint?: false | undefined; }): Promise<StatsFs>; statfs(path: PathLike, opts: StatFsOptions & { bigint: true; }): Promise<BigIntStatsFs>; statfs(path: PathLike, opts?: StatFsOptions): Promise<StatsFs | BigIntStatsFs>; link(existingPath: PathLike, newPath: PathLike): Promise<void>; unlink(path: PathLike): Promise<void>; chmod(path: PathLike, mode: Mode): Promise<void>; lchmod(path: PathLike, mode: Mode): Promise<void>; lchown(path: PathLike, uid: number, gid: number): Promise<void>; lutimes(path: PathLike, atime: TimeLike, mtime: TimeLike): Promise<void>; chown(path: PathLike, uid: number, gid: number): Promise<void>; utimes(path: PathLike, atime: TimeLike, mtime: TimeLike): Promise<void>; realpath(path: PathLike, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string>; realpath(path: PathLike, options: BufferEncodingOption): Promise<NonSharedBuffer>; realpath(path: PathLike, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string | NonSharedBuffer>; mkdtemp(prefix: string, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string>; mkdtemp(prefix: string, options: BufferEncodingOption): Promise<NonSharedBuffer>; mkdtemp(prefix: string, options?: ObjectEncodingOptions | BufferEncoding | null): Promise<string | NonSharedBuffer>; mkdtempDisposable(prefix: PathLike, options?: EncodingOption): Promise<fs.DisposableTempDir>; writeFile(file: PathLike | fs.FileHandle, data: string | NodeJS.ArrayBufferView | Iterable<string | NodeJS.ArrayBufferView> | AsyncIterable<string | NodeJS.ArrayBufferView>, options?: (ObjectEncodingOptions & { mode?: Mode | undefined; flag?: OpenMode | undefined; flush?: boolean | undefined; } & EventEmitter.Abortable) | BufferEncoding | null): Promise<void>; appendFile(path: PathLike | fs.FileHandle, data: string | NodeJS.ArrayBufferView | Iterable<string | NodeJS.ArrayBufferView> | AsyncIterable<string | NodeJS.ArrayBufferView>, options?: (ObjectEncodingOptions & fs.FlagAndOpenMode & { flush?: boolean | undefined; }) | BufferEncoding | null): Promise<void>; readFile<T extends NodeJS.ArrayBufferView>(path: PathLike | fs.FileHandle, options: ReadFileOptionsWithBuffer<T>): Promise<BufferView<T>>; readFile(path: PathLike | fs.FileHandle, options?: ReadFileOptionsWithBufferEncoding | null): Promise<NonSharedBuffer>; readFile(path: PathLike | fs.FileHandle, options: ReadFileOptionsWithStringEncoding | BufferEncoding): Promise<string>; readFile(path: PathLike | fs.FileHandle, options: ReadFileOptions | BufferEncoding | null): Promise<string | NonSharedBuffer>; opendir(path: PathLike, options?: OpenDirOptions): Promise<Dir>; watch(filename: PathLike, options?: fs.WatchOptionsWithStringEncoding | BufferEncoding): NodeJS.AsyncIterator<fs.FileChangeInfo<string>>; watch(filename: PathLike, options: fs.WatchOptionsWithBufferEncoding | "buffer"): NodeJS.AsyncIterator<fs.FileChangeInfo<NonSharedBuffer>>; watch(filename: PathLike, options: fs.WatchOptions | BufferEncoding | "buffer"): NodeJS.AsyncIterator<fs.FileChangeInfo<string | NonSharedBuffer>>; cp(source: string | URL, destination: string | URL, opts?: CopyOptions): Promise<void>; glob(pattern: string | readonly string[]): NodeJS.AsyncIterator<string>; glob(pattern: string | readonly string[], options: GlobOptionsWithFileTypes): NodeJS.AsyncIterator<Dirent>; glob(pattern: string | readonly string[], options: GlobOptionsWithoutFileTypes): NodeJS.AsyncIterator<string>; glob(pattern: string | readonly string[], options: GlobOptions): NodeJS.AsyncIterator<Dirent | string>; constants: typeof constants; }> => {
  const actual: typeof NodeFs = await importOriginal<typeof NodeFs>();
  return {
    ...actual,
    copyFile: async (...args: Parameters<typeof actual.copyFile>) : Promise<void> => {
      copyState.active++;
      copyState.max = Math.max(copyState.max, copyState.active);
      copyState.calls++;
      if (copyState.yield) await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : NodeJS.Immediate => setImmediate(resolve));
      try {
        return await actual.copyFile(...args);
      } finally {
        copyState.active--;
      }
    },
    rename: async (...args: Parameters<typeof actual.rename>) : Promise<void> => {
      if (copyState.beforeRename !== null) {
        await copyState.beforeRename(String(args[0]), String(args[1]));
      }
      if (copyState.renameError) {
        throw Object.assign(new Error("EXDEV"), { code: "EXDEV" });
      }
      return actual.rename(...args);
    },
  };
});

const roots: string[] = [];
const files: string[] = [];

afterEach(async () : Promise<void> => {
  copyState.yield = false;
  copyState.renameError = false;
  copyState.beforeRename = null;
  for (const root of (roots.splice(0) as unknown as Iterable<string>)) await fs.rm(root, { recursive: true, force: true });
  for (const file of (files.splice(0) as unknown as Iterable<string>)) await fs.rm(file, { force: true });
});

async function setup(): Promise<{ root: string; outside: string; sb: Sandbox }> {
  const root: string = await makeRoot();
  const outside: string = await makeRoot("fs-plugin-outside-");
  roots.push(root, outside);
  return {
    root,
    outside,
    sb: await Sandbox.create(root),
  };
}

function unique(label: string): string {
  return `${label}-${process.pid}-${Math.random().toString(36).slice(2)}`;
}

describe("cp destination hardening", () : void => {
  it("follows an internal destination symlink without replacing the link", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "src"), "new");
    await fs.writeFile(path.join(root, "target"), "old");
    await fs.symlink("target", path.join(root, "link"));
    await fs.mkdir(path.join(root, "real-dir"));
    await fs.symlink(
            "real-dir",
            path.join(root, "dir-link"),
            "dir",
          );

    await runSpec(
            cpTool,
            { sources: ["src"], destination: "link" },
            sb,
          );
    expect(await fs.readFile(path.join(root, "target"), "utf8")).toBe("new");
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
    expect(await fs.readlink(path.join(root, "link"))).toBe("target");

    await runSpec(
            cpTool,
            { sources: ["src"], destination: "dir-link" },
            sb,
          );
    expect(await fs.readFile(path.join(root, "real-dir/src"), "utf8")).toBe("new");
  });

  it("skips an existing destination with archive noClobber", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target"), "target");
    await fs.writeFile(path.join(root, "existing"), "keep");
    await fs.symlink("target", path.join(root, "link"));

    const result: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      {
        sources: ["link"],
        destination: "existing",
        archive: true,
        noClobber: true,
      },
      sb,
    );
    expect(result.result.metadata?.copied).toBe(0);
    expect(await fs.readFile(path.join(root, "existing"), "utf8")).toBe("keep");
    expect((await fs.lstat(path.join(root, "existing"))).isFile()).toBe(true);
  });

  it("fails closed on an existing symlink inside a recursive destination", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.chmod(outside, 0o750);
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(victim, "outside");
    await fs.chmod(victim, 0o640);
    await fs.mkdir(path.join(root, "dest/src"), { recursive: true });
    await fs.symlink(
            outside,
            path.join(root, "dest/src/sub"),
            "dir",
          );
    await fs.mkdir(path.join(root, "src/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "src/sub/file"), "inside");

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["src"],
          destination: "dest",
          recursive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(victim, "utf8")).toBe("outside");
    expect((await fs.stat(victim)).mode & 0o777).toBe(0o640);
    expect((await fs.stat(outside)).mode & 0o777).toBe(0o750);
    expect(await pathExists(path.join(outside, "file"))).toBe(false);
  });

  it("fails closed on an existing file symlink inside a recursive destination", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(victim, "outside");
    await fs.mkdir(path.join(root, "dest/src"), { recursive: true });
    await fs.symlink(victim, path.join(root, "dest/src/a"));
    await fs.mkdir(path.join(root, "src"));
    await fs.writeFile(path.join(root, "src/a"), "inside");

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["src"],
          destination: "dest",
          recursive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(victim, "utf8")).toBe("outside");
    expect(await fs.readFile(path.join(root, "src/a"), "utf8")).toBe("inside");
  });

  it("rejects a hard-link alias nested inside a recursive destination", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "src"));
    await fs.writeFile(path.join(root, "src/a"), "safe");
    await fs.mkdir(path.join(root, "dest/src"), { recursive: true });
    await fs.link(path.join(root, "src/a"), path.join(root, "dest/src/a"));

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["src"],
          destination: "dest",
          recursive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "src/a"), "utf8")).toBe("safe");
    expect(await fs.readFile(path.join(root, "dest/src/a"), "utf8")).toBe("safe");
  });

  it("replaces an internal destination symlink without touching its outside referent", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(path.join(root, "target"), "target");
    await fs.writeFile(victim, "victim");
    await fs.symlink("target", path.join(root, "link"));
    await fs.symlink(victim, path.join(root, "link2"));

    await runSpec(
            cpTool,
            {
              sources: ["link"],
              destination: "link2",
              archive: true,
            },
            sb,
          );
    expect(await fs.readlink(path.join(root, "link2"))).toBe("target");
    expect(await fs.readFile(victim, "utf8")).toBe("victim");
    expect(await fs.readFile(path.join(root, "target"), "utf8")).toBe("target");
  });

  it("rejects an archived symlink copied onto itself", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target"), "target");
    await fs.symlink("target", path.join(root, "link"));

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["link"],
          destination: "link",
          archive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readlink(path.join(root, "link"))).toBe("target");
  });

  it("still creates a missing destination under noClobber", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "src"), "src");

    await runSpec(
            cpTool,
            {
              sources: ["src"],
              destination: "new",
              noClobber: true,
            },
            sb,
          );
    expect(await fs.readFile(path.join(root, "new"), "utf8")).toBe("src");
  });

  it("rejects copying an archived symlink onto its referent", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target"), "keep");
    await fs.symlink("target", path.join(root, "link"));

    await expect(
      runSpec(
        cpTool,
        {
          sources: ["link"],
          destination: "target",
          archive: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "target"), "utf8")).toBe("keep");
    expect((await fs.lstat(path.join(root, "target"))).isFile()).toBe(true);
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
  });

  it("copies a dangling archived symlink without a referent check", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.symlink("missing-target", path.join(root, "dangling"));

    await runSpec(
            cpTool,
            {
              sources: ["dangling"],
              destination: "copy",
              archive: true,
            },
            sb,
          );
    expect(await fs.readlink(path.join(root, "copy"))).toBe("missing-target");
    expect((await fs.lstat(path.join(root, "dangling"))).isSymbolicLink()).toBe(true);
  });

  it("does not create a noClobber destination's dangling symlink referent", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const target: string = path.join(outside, "created.txt");
    await fs.writeFile(path.join(root, "src"), "src");
    await fs.symlink(target, path.join(root, "dangling"));

    const result: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      {
        sources: ["src"],
        destination: "dangling",
        noClobber: true,
      },
      sb,
    );
    expect(result.result.metadata?.copied).toBe(0);
    expect(await pathExists(target)).toBe(false);
    expect((await fs.lstat(path.join(root, "dangling"))).isSymbolicLink()).toBe(true);
  });

  it("denies an outside target reached through a destination symlink", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(path.join(root, "src"), "replacement");
    await fs.writeFile(victim, "original");
    await fs.symlink(victim, path.join(root, "link"));

    await expect(
      runSpec(
        cpTool,
        { sources: ["src"], destination: "link" },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow("permission denied by test");
    expect(await fs.readFile(victim, "utf8")).toBe("original");
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
  });

  it("gates and writes a dangling destination symlink target outside", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const target: string = path.join(outside, "created.txt");
    await fs.writeFile(path.join(root, "src"), "made");
    await fs.symlink(target, path.join(root, "dangling"));

    await expect(
      runSpec(
        cpTool,
        { sources: ["src"], destination: "dangling" },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow("permission denied by test");
    expect(await pathExists(target)).toBe(false);

    const allowed: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
                                                                                                                                                                                                                                                                        cpTool,
                                                                                                                                                                                                                                                                        { sources: ["src"], destination: "dangling" },
                                                                                                                                                                                                                                                                        sb,
                                                                                                                                                                                                                                                                      );
    expect(await fs.readFile(target, "utf8")).toBe("made");
    expect((await fs.lstat(path.join(root, "dangling"))).isSymbolicLink()).toBe(true);
    expect(allowed.requests).toContainEqual(
      expect.objectContaining({ action: "external_directory", resources: [`${outside}/*`] }),
    );
    expect(allowed.requests).toContainEqual(
      expect.objectContaining({ action: "fs_cp", resources: expect.arrayContaining([target]) }),
    );
  });

  it("rejects a destination symlink loop without writing", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "src"), "src");
    await fs.symlink("loop", path.join(root, "loop"));

    await expect(
      runSpec(
        cpTool,
        { sources: ["src"], destination: "loop" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "io" });
    expect(await fs.readFile(path.join(root, "src"), "utf8")).toBe("src");
  });

  it("rejects a hard-link alias of the source before writing", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "safe");
    await fs.link(path.join(root, "a"), path.join(root, "b"));

    await expect(
      runSpec(
        cpTool,
        { sources: ["a"], destination: "b" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "a"), "utf8")).toBe("safe");
    expect(await fs.readFile(path.join(root, "b"), "utf8")).toBe("safe");
  });

  it("overwrites a different inode on another device", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const shm: string = await fs.mkdtemp("/dev/shm/fs-plugin-test-");
    roots.push(shm);
    const destination: string = path.join(shm, "dest");
    await fs.writeFile(path.join(root, "src"), "new");
    await fs.writeFile(destination, "old");

    await runSpec(
            cpTool,
            { sources: ["src"], destination },
            sb,
          );
    expect(await fs.readFile(destination, "utf8")).toBe("new");
  });

  it(
    "reports every copied file and directory at concurrency 8",
    async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const expected: number = await makeSyntheticTree(root);
    const copied: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      {
        sources: ["tree"],
        destination: "copy",
        recursive: true,
      },
      sb,
      { concurrency: 8 },
    );
    expect(copied.result.metadata?.copied).toBe(expected);
    expect(await fs.readFile(path.join(root, "copy/d7/s7/f79"), "utf8")).toBe("x");
  },
    30_000,
  );

  it("bounds active copies across multiple deep sources", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const sources: string[] = [];
    const filesPerSource: number = 8;
    for (let source: number = 0; source < 8; source++) {
      const name: string = `src${source}`;
      sources.push(name);
      const deep: string = path.join(
                             root,
                             name,
                             "one",
                             "two",
                           );
      await fs.mkdir(deep, { recursive: true });
      await Promise.all(
        Array.from({ length: filesPerSource }, (_: unknown, index: number) : Promise<void> =>
          fs.writeFile(path.join(deep, `f${index}`), "x"),
        ),
      );
    }
    await fs.mkdir(path.join(root, "dest"));

    copyState.active = 0;
    copyState.max = 0;
    copyState.calls = 0;
    copyState.yield = true;
    const result: RunSpecResult<{ recursive?: boolean; archive?: boolean; verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; preserve?: boolean; dereference?: boolean; destination: string; }> = await runSpec(
      cpTool,
      {
        sources,
        destination: "dest",
        recursive: true,
      },
      sb,
      { concurrency: 4 },
    );
    copyState.yield = false;

    expect(copyState.calls).toBe(sources.length * filesPerSource);
    expect(copyState.max).toBeLessThanOrEqual(4);
    expect(copyState.max).toBeGreaterThanOrEqual(2);
    expect(result.result.metadata?.copied).toBe(sources.length * 11);
  });
});

async function makeSyntheticTree(root: string): Promise<number> {
  const branches: number = 8;
  const subdirectories: number = 8;
  const entries: number = 80;
  const source: string = path.join(root, "tree");
  await fs.mkdir(source);
  for (let branch: number = 0; branch < branches; branch++) {
    const branchDir: string = path.join(source, `d${branch}`);
    await fs.mkdir(branchDir);
    for (let sub: number = 0; sub < subdirectories; sub++) {
      const subDir: string = path.join(branchDir, `s${sub}`);
      await fs.mkdir(subDir);
      await Promise.all(
        Array.from({ length: entries }, (_: unknown, index: number) : Promise<void> =>
          fs.writeFile(path.join(subDir, `f${index}`), "x"),
        ),
      );
    }
  }
  return 1 + branches + branches * subdirectories + branches * subdirectories * entries;
}

describe("mv destination hardening", () : void => {
  it("rejects moving a symlink onto its referent", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "target"), "keep");
    await fs.symlink("target", path.join(root, "link"));

    await expect(
      runSpec(
        mvTool,
        { sources: ["link"], destination: "target" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "target"), "utf8")).toBe("keep");
    expect((await fs.lstat(path.join(root, "target"))).isFile()).toBe(true);
    expect((await fs.lstat(path.join(root, "link"))).isSymbolicLink()).toBe(true);
  });

  it("moves a dangling symlink without a referent check", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.symlink("missing-target", path.join(root, "dangling"));

    await runSpec(
            mvTool,
            { sources: ["dangling"], destination: "moved" },
            sb,
          );
    expect(await fs.readlink(path.join(root, "moved"))).toBe("missing-target");
    expect(await pathExists(path.join(root, "dangling"))).toBe(false);
  });

  it("still replaces an existing file with force", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "a"), "a");
    await fs.writeFile(path.join(root, "b"), "b");

    await runSpec(
            mvTool,
            {
              sources: ["a"],
              destination: "b",
              force: true,
            },
            sb,
          );
    expect(await pathExists(path.join(root, "a"))).toBe(false);
    expect(await fs.readFile(path.join(root, "b"), "utf8")).toBe("a");
  });

  it("fails instead of deleting a nonempty destination directory", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "source"));
    await fs.writeFile(path.join(root, "source/inside"), "inside");
    await fs.mkdir(path.join(root, "dest/source"), { recursive: true });
    await fs.writeFile(path.join(root, "dest/source/keep"), "keep");

    await expect(
      runSpec(
        mvTool,
        {
          sources: ["source"],
          destination: "dest",
          force: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "not-empty" });
    expect(await fs.readFile(path.join(root, "source/inside"), "utf8")).toBe("inside");
    expect(await fs.readFile(path.join(root, "dest/source/keep"), "utf8")).toBe("keep");
  });

  it("refuses a cross-device move onto a destination symlink", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(path.join(root, "source"), "source");
    await fs.writeFile(victim, "victim");
    await fs.symlink(victim, path.join(root, "destlink"));
    copyState.renameError = true;

    await expect(
      runSpec(
        mvTool,
        { sources: ["source"], destination: "destlink" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "source"), "utf8")).toBe("source");
    expect(await fs.readFile(victim, "utf8")).toBe("victim");
  });

  it("keeps the source when a cross-device noClobber destination appears during the move", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const source: string = path.join(root, "source");
    const destination: string = path.join(root, "dest");
    await fs.writeFile(source, "source");
    copyState.renameError = true;
    copyState.beforeRename = async (_source: string, target: string): Promise<void> => {
      await fs.writeFile(target, "raced");
    };

    await expect(
      runSpec(
        mvTool,
        {
          sources: ["source"],
          destination,
          noClobber: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "cross-device" });
    expect(await fs.readFile(source, "utf8")).toBe("source");
    expect(await fs.readFile(destination, "utf8")).toBe("raced");
  });

  it("keeps a source when a cross-device update skips a nested entry", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "src/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "src/sub/a"), "source-a");
    await fs.writeFile(path.join(root, "src/sub/b"), "source-b");
    await fs.mkdir(path.join(root, "dest/src/sub"), { recursive: true });
    await fs.writeFile(path.join(root, "dest/src/sub/a"), "dest-a");
    const future: Date = new Date(Date.now() + 120_000);
    await fs.utimes(
            path.join(root, "dest/src/sub/a"),
            future,
            future,
          );
    await fs.utimes(
            path.join(root, "src"),
            future,
            future,
          );
    await fs.utimes(
            path.join(root, "src/sub"),
            future,
            future,
          );
    copyState.renameError = true;

    const move: Promise<RunSpecResult<{ verbose?: boolean; sources?: string[]; source?: string; force?: boolean; noClobber?: boolean; update?: boolean; destination: string; }>> = runSpec(
                                                                                                                                                                                     mvTool,
                                                                                                                                                                                     {
                                                                                                                                                                                       sources: ["src"],
                                                                                                                                                                                       destination: "dest",
                                                                                                                                                                                       update: true,
                                                                                                                                                                                     },
                                                                                                                                                                                     sb,
                                                                                                                                                                                   );
    const error: unknown = await move.catch((value: unknown) : unknown => value);
    expect(error).toMatchObject({ code: "cross-device" });
    expect((error as Error).message).toContain("partial destination");
    expect(await fs.readFile(path.join(root, "src/sub/a"), "utf8")).toBe("source-a");
    expect(await fs.readFile(path.join(root, "src/sub/b"), "utf8")).toBe("source-b");
    expect(await fs.readFile(path.join(root, "dest/src/sub/a"), "utf8")).toBe("dest-a");
  });

  it("completes a mocked cross-device move onto a regular destination", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const source: string = path.join(root, "source");
    const destination: string = path.join(root, "dest");
    await fs.writeFile(source, "new");
    await fs.writeFile(destination, "old");
    copyState.renameError = true;

    await runSpec(
            mvTool,
            { sources: ["source"], destination },
            sb,
          );
    expect(await pathExists(source)).toBe(false);
    expect(await fs.readFile(destination, "utf8")).toBe("new");
  });

  it("bounds EXDEV fallback copies with the shared limiter", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "src/sub"), { recursive: true });
    await Promise.all(
      Array.from({ length: 8 }, (_: unknown, index: number) : Promise<void> =>
        fs.writeFile(path.join(
                       root,
                       "src/sub",
                       `f${index}`,
                     ), "x"),
      ),
    );
    copyState.renameError = true;
    copyState.active = 0;
    copyState.max = 0;
    copyState.calls = 0;
    copyState.yield = true;

    await runSpec(
            mvTool,
            { sources: ["src"], destination: "dest" },
            sb,
            { concurrency: 4 },
          );
    copyState.yield = false;

    expect(await pathExists(path.join(root, "dest/sub/f7"))).toBe(true);
    expect(await pathExists(path.join(root, "src"))).toBe(false);
    expect(copyState.calls).toBe(8);
    expect(copyState.max).toBeLessThanOrEqual(4);
    expect(copyState.max).toBeGreaterThanOrEqual(2);
  });

  it("refuses a destination under the source directory before any fallback", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "src"));
    await fs.writeFile(path.join(root, "src/file"), "keep");
    copyState.renameError = true;

    await expect(
      runSpec(
        mvTool,
        { sources: ["src"], destination: "src/moved" },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(path.join(root, "src/file"), "utf8")).toBe("keep");
    expect(await pathExists(path.join(root, "src/moved"))).toBe(false);
  });
});

describe("preserve hardening", () : void => {
  it("refuses to preserve metadata through a symlink", async () : Promise<void> => {
    const { root, outside }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const victim: string = path.join(outside, "victim");
    await fs.writeFile(victim, "victim");
    await fs.chmod(victim, 0o640);
    await fs.symlink(victim, path.join(root, "link"));

    await expect(
      preserve(path.join(root, "link"), await fs.stat(victim)),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await fs.readFile(victim, "utf8")).toBe("victim");
    expect((await fs.stat(victim)).mode & 0o777).toBe(0o640);
  });
});

describe("mktemp hardening", () : void => {
  it("resolves a relative tmpdir inside the sandbox", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const name: string = unique("mktemp-relative");
    const cwdCandidate: string = path.resolve(name);
    expect(await pathExists(cwdCandidate)).toBe(false);

    const result: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
                                                                                                                         mktempTool,
                                                                                                                         { tmpdir: name, template: "f.XXX" },
                                                                                                                         sb,
                                                                                                                       );
    const created: string = result.result.stdout.toString().trim();
    expect(created).toBe(path.join(
                           root,
                           name,
                           "f.000"),
                         );
    expect(await pathExists(created)).toBe(true);
    expect(await pathExists(cwdCandidate)).toBe(false);
    expect(result.requests).toContainEqual(
      expect.objectContaining({ action: "fs_mktemp", resources: [`${name}/*`] }),
    );
    expect(result.requests.some((request: PermissionAssertInput) : boolean => request.action === "external_directory")).toBe(false);
  });

  it("uses the default template when it is omitted", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const result: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
                                                                                                                         mktempTool,
                                                                                                                         { tmpdir: root },
                                                                                                                         sb,
                                                                                                                       );
    const created: string = result.result.stdout.toString().trim();
    expect(created).toBe(path.join(root, "tmp.0000000000"));
    expect(await pathExists(created)).toBe(true);
  });

  it("uses the trusted OS tmpdir when tmpdir is omitted", async () : Promise<void> => {
    const { sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const template: string = `${unique("opencode-fs")}.XXXXXX`;
    const result: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
                                                                                                                         mktempTool,
                                                                                                                         { template },
                                                                                                                         sb,
                                                                                                                       );
    const created: string = result.result.stdout.toString().trim();
    files.push(created);
    expect(path.dirname(created)).toBe(path.resolve(os.tmpdir()));
    expect(await pathExists(created)).toBe(true);
    expect(result.requests).toContainEqual(
      expect.objectContaining({
        action: "fs_mktemp",
        resources: [path.join(path.resolve(os.tmpdir()), "*")],
      }),
    );
  });

  it("creates private temporary directories under a permissive umask", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const previous: number = process.umask(0o000);
    try {
      const result: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "d.XXX",
          directory: true,
        },
        sb,
      );
      const created: string = result.result.stdout.toString().trim();
      expect((await fs.stat(created)).mode & 0o777).toBe(0o700);
    } finally {
      process.umask(previous);
    }
  });

  it("rejects escaping template and suffix components without writing", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    const escapeName: string = unique("escape");

    await expect(
      runSpec(
        mktempTool,
        { tmpdir: root, template: `../${escapeName}.XXX` },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        { tmpdir: root, template: path.join(outside, "abs.XXX") },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: "/escape",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: "..\\escape",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: ".",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: "..",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "ok.XXX",
          suffix: "a\0b",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "invalid" });

    expect(await fs.readdir(outside)).toEqual([]);
    expect(await pathExists(path.join(path.dirname(root), `${escapeName}.000`))).toBe(false);
  });

  it("does not rename a file over an existing suffix target", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.writeFile(path.join(root, "x.000.suf"), "keep");

    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "x.XXX",
          suffix: ".suf",
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "exists" });
    expect(await fs.readFile(path.join(root, "x.000.suf"), "utf8")).toBe("keep");
    expect(await pathExists(path.join(root, "x.000"))).toBe(false);
  });

  it("does not rename a directory over an existing suffix target", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.mkdir(path.join(root, "d.000.suf"));
    await fs.writeFile(path.join(root, "d.000.suf/keep"), "keep");

    await expect(
      runSpec(
        mktempTool,
        {
          tmpdir: root,
          template: "d.XXX",
          suffix: ".suf",
          directory: true,
        },
        sb,
      ),
    ).rejects.toMatchObject({ code: "exists" });
    expect(await fs.readFile(path.join(root, "d.000.suf/keep"), "utf8")).toBe("keep");
  });

  it("gates an outside tmpdir and creates nothing when denied", async () : Promise<void> => {
    const { outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await expect(
      runSpec(
        mktempTool,
        { tmpdir: outside, template: "t.XXX" },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow("permission denied by test");
    expect(await fs.readdir(outside)).toEqual([]);

    const allowed: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
                                                                                                                          mktempTool,
                                                                                                                          { tmpdir: outside, template: "t.XXX" },
                                                                                                                          sb,
                                                                                                                        );
    const created: string = allowed.result.stdout.toString().trim();
    expect(created).toBe(path.join(outside, "t.000"));
    expect(await pathExists(created)).toBe(true);
    expect(allowed.requests).toContainEqual(
      expect.objectContaining({ action: "external_directory", resources: [`${outside}/*`] }),
    );
  });

  it("gates a tmpdir symlink by its outside target", async () : Promise<void> => {
    const { root, outside, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await fs.symlink(
            outside,
            path.join(root, "tmplink"),
            "dir",
          );

    await expect(
      runSpec(
        mktempTool,
        { tmpdir: "tmplink", template: "t.XXX" },
        sb,
        { deny: true },
      ),
    ).rejects.toThrow("permission denied by test");
    expect(await fs.readdir(outside)).toEqual([]);

    const allowed: RunSpecResult<{ directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }> = await runSpec(
                                                                                                                          mktempTool,
                                                                                                                          { tmpdir: "tmplink", template: "t.XXX" },
                                                                                                                          sb,
                                                                                                                        );
    expect(allowed.result.stdout.toString().trim()).toBe(path.join(outside, "t.000"));
    expect(allowed.requests).toContainEqual(
      expect.objectContaining({ action: "external_directory", resources: [`${outside}/*`] }),
    );
  });

  it("maps a creation failure to a stable error code", async () : Promise<void> => {
    const { root, sb }: { root: string; outside: string; sb: Sandbox; } = await setup();
    await expect(
      runSpec(
        mktempTool,
        { tmpdir: root, template: `${"a".repeat(260)}.XXX` },
        sb,
      ),
    ).rejects.toMatchObject({ code: "io" });
  });
});
