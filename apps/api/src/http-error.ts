/** An error a handler throws to answer with a plain JSON error and a status code. Shared by app.ts and the modules it calls. */
export class HttpError extends Error {
  status: number; code: string; headers: Record<string, string>;
  constructor(status: number, code: string, message: string, headers: Record<string, string> = {}) { super(message); this.status = status; this.code = code; this.headers = headers; }
}
