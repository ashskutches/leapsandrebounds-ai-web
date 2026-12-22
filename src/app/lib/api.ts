/**
 * The one way the browser reaches the API: through this app's own proxy
 * (/api/bot), which checks the session and adds the admin key on the server.
 * The key and the API's address never reach the browser.
 */
export const API = "/api/bot";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Request failed (${res.status})`);
  return json as T;
}

export const post = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
