/** The part of fetch this module uses, so tests inject a fake identity provider and nothing touches the network (DEC-22). */
export interface FetchResponse { status: number; headers: { get(k: string): string | null }; json(): Promise<any>; text(): Promise<string> }
export type Fetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<FetchResponse>;

export const form = (o: Record<string, string>): string => new URLSearchParams(o).toString();
export const FORM_HEADERS = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' };

/** Fetch JSON and say in plain words what went wrong. */
export async function getJson(fetchFn: Fetch, url: string, what: string, headers: Record<string, string> = {}): Promise<{ json: any; res: FetchResponse }> {
  let res: FetchResponse;
  try { res = await fetchFn(url, { headers: { accept: 'application/json', ...headers } }); }
  catch (e) { throw new Error(`${what} could not be reached (${e instanceof Error ? e.message : 'network error'}).`); }
  if (res.status !== 200) throw new Error(`${what} answered ${res.status}.`);
  let json: unknown;
  try { json = await res.json(); } catch { throw new Error(`${what} did not answer with JSON.`); }
  return { json, res };
}
export async function postForm(fetchFn: Fetch, url: string, body: Record<string, string>, what: string, headers: Record<string, string> = {}): Promise<any> {
  let res: FetchResponse;
  try { res = await fetchFn(url, { method: 'POST', headers: { ...FORM_HEADERS, ...headers }, body: form(body) }); }
  catch (e) { throw new Error(`${what} could not be reached (${e instanceof Error ? e.message : 'network error'}).`); }
  let json: any = null;
  try { json = await res.json(); } catch { /* handled below */ }
  if (res.status !== 200) throw new Error(`${what} answered ${res.status}${json && typeof json.error === 'string' ? ` (${json.error})` : ''}.`);
  if (!json || typeof json !== 'object') throw new Error(`${what} did not answer with JSON.`);
  return json;
}
