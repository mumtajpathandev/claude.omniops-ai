/* Minimal typings for the Node built-ins this repo uses, so `tsc` works offline.
   Replace with `@types/node` once packages can be installed (see docs/adr/0002). */
declare module 'node:test' {
  export function test(name: string, fn: () => void | Promise<void>): void;
  export function describe(name: string, fn: () => void): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function before(fn: () => void | Promise<void>): void;
  export function after(fn: () => void | Promise<void>): void;
}
declare module 'node:assert/strict' {
  const assert: {
    (v: unknown, m?: string): void;
    equal(a: unknown, b: unknown, m?: string): void;
    notEqual(a: unknown, b: unknown, m?: string): void;
    deepEqual(a: unknown, b: unknown, m?: string): void;
    ok(v: unknown, m?: string): asserts v;
    match(s: string, re: RegExp, m?: string): void;
    doesNotMatch(s: string, re: RegExp, m?: string): void;
    throws(fn: () => unknown, e?: unknown): void;
    rejects(fn: Promise<unknown> | (() => Promise<unknown>), e?: unknown): Promise<void>;
  };
  export default assert;
}
declare module 'node:crypto' {
  export function createHash(alg: string): { update(s: string | Uint8Array): { digest(enc: 'hex'): string; digest(enc: 'base64url'): string; digest(enc: 'base64'): string; digest(): Uint8Array } };
  export function scrypt(password: string, salt: Uint8Array, keylen: number, o: { N: number; r: number; p: number; maxmem: number }, cb: (e: Error | null, key: Uint8Array) => void): void;
  export function createHmac(alg: string, key: string | Uint8Array): { update(s: string | Uint8Array): { digest(enc: 'base64url'): string } };
  export function randomUUID(): string;
  export function randomBytes(n: number): Uint8Array & { toString(enc?: string): string };
  export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
  /** Identity (SSO) support: verifying and, in tests, signing JSON Web Tokens. */
  export type KeyObject = { type: string; export(o: { format: 'jwk' } | { format: 'pem'; type: string }): any };
  export function createPublicKey(o: { key: unknown; format: 'jwk' } | string): KeyObject;
  export function createPrivateKey(o: string | { key: string }): KeyObject;
  export function generateKeyPairSync(type: 'rsa' | 'ec', o: { modulusLength?: number; namedCurve?: string }): { publicKey: KeyObject; privateKey: KeyObject };
  export function verify(alg: string | null, data: Uint8Array, key: KeyObject | { key: KeyObject; dsaEncoding?: 'ieee-p1363' | 'der' }, sig: Uint8Array): boolean;
  export function sign(alg: string | null, data: Uint8Array, key: KeyObject | { key: KeyObject; dsaEncoding?: 'ieee-p1363' | 'der' }): Uint8Array;
}
declare module 'node:http' {
  export interface IncomingMessage { method?: string; url?: string; socket: { remoteAddress?: string; encrypted?: boolean }; headers: Record<string, string | string[] | undefined>; on(ev: string, cb: (...a: any[]) => void): void; }
  export interface ServerResponse { writeHead(code: number, h?: Record<string, string | string[]>): void; end(body?: string | Uint8Array): void; }
  export interface Server { listen(port: number, hostOrCb?: string | (() => void), cb?: () => void): void; close(cb?: () => void): void; address(): { port: number } | string | null; }
  export function createServer(h: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>): Server;
}
declare module 'node:child_process' {
  export function execSync(cmd: string, o?: { encoding?: 'utf8'; stdio?: string[] }): string;
}
declare module 'node:fs' {
  export function readFileSync(p: string, enc: 'utf8'): string;
  export function readdirSync(p: string): string[];
  export function existsSync(p: string): boolean;
  export function mkdirSync(p: string, o?: { recursive?: boolean }): void;
  export function writeFileSync(p: string, d: string): void;
  export function rmSync(p: string, o?: { recursive?: boolean; force?: boolean }): void;
}
declare module 'node:path' {
  export function dirname(p: string): string;
  export function join(...p: string[]): string;
  export function extname(p: string): string;
  export function normalize(p: string): string;
  export const sep: string;
}
declare module 'node:fs/promises' {
  export function readFile(p: string): Promise<Uint8Array & { length: number }>;
  export function readFile(p: string, enc: 'utf8'): Promise<string>;
  export function stat(p: string): Promise<{ isFile(): boolean }>;
}
declare module 'node:url' { export function fileURLToPath(u: string | URL): string }
interface ImportMeta { url: string }
declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): { run(...a: unknown[]): { changes: number | bigint }; get(...a: unknown[]): any; all(...a: unknown[]): any[] };
    close(): void;
  }
}
declare const process: { env: Record<string, string | undefined>; argv: string[]; exit(c?: number): never; cwd(): string };
declare const console: { log(...a: unknown[]): void; warn(...a: unknown[]): void; error(...a: unknown[]): void };
declare function fetch(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<{ status: number; headers: { get(k: string): string | null }; json(): Promise<any>; text(): Promise<string> }>;
declare function setTimeout(fn: () => void, ms: number): unknown;
declare class URLSearchParams { constructor(init?: Record<string, string> | string); get(k: string): string | null; set(k: string, v: string): void; toString(): string }
declare class URL { constructor(u: string, base?: string); host: string; pathname: string; hostname: string; port: string; protocol: string; search: string; hash: string; username: string; password: string; searchParams: URLSearchParams; toString(): string }
declare const Buffer: {
  from(s: string | Uint8Array, enc?: 'utf8' | 'base64' | 'base64url' | 'hex'): Uint8Array & { toString(enc?: 'utf8' | 'base64' | 'base64url' | 'hex'): string };
  concat(l: Uint8Array[]): Uint8Array;
};

declare module 'node:zlib' {
  export function inflateRawSync(b: Uint8Array): Uint8Array;
  export function deflateRawSync(b: Uint8Array): Uint8Array;
}
declare class TextDecoder { constructor(label?: string); decode(b: Uint8Array): string }
declare class TextEncoder { encode(s: string): Uint8Array }
declare function atob(s: string): string;
declare function btoa(s: string): string;
declare function atob(s: string): string;
declare function btoa(s: string): string;
