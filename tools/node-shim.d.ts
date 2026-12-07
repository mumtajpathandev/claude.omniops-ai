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
    throws(fn: () => unknown, e?: unknown): void;
    rejects(fn: Promise<unknown> | (() => Promise<unknown>), e?: unknown): Promise<void>;
  };
  export default assert;
}
declare module 'node:crypto' {
  export function createHash(alg: string): { update(s: string | Uint8Array): { digest(enc: 'hex'): string } };
  export function randomUUID(): string;
}
declare module 'node:http' {
  export interface IncomingMessage { method?: string; url?: string; headers: Record<string, string | string[] | undefined>; on(ev: string, cb: (...a: any[]) => void): void; }
  export interface ServerResponse { writeHead(code: number, h?: Record<string, string>): void; end(body?: string): void; }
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
}
declare module 'node:path' {
  export function dirname(p: string): string;
}
declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): { run(...a: unknown[]): { changes: number | bigint }; get(...a: unknown[]): any; all(...a: unknown[]): any[] };
    close(): void;
  }
}
declare const process: { env: Record<string, string | undefined>; argv: string[]; exit(c?: number): never; cwd(): string };
declare const console: { log(...a: unknown[]): void; error(...a: unknown[]): void };
declare function fetch(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<{ status: number; json(): Promise<any>; text(): Promise<string> }>;
declare function setTimeout(fn: () => void, ms: number): unknown;
declare class URL { constructor(u: string, base?: string); pathname: string; searchParams: { get(k: string): string | null } }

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
