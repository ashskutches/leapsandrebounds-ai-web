/**
 * A small copy of a stored photo, for a tile. The originals are up to 4 MB, and a
 * column of them stayed blank for seconds. Both stores resize on request. Any
 * other address is returned as it is.
 */
export function smallPhoto(url: string, width: number): string {
  try {
    const u = new URL(url), stored = "/storage/v1/object/public/";
    if (u.host.endsWith(".supabase.co") && u.pathname.startsWith(stored)) {
      u.pathname = `/storage/v1/render/image/public/${u.pathname.slice(stored.length)}`;
      // `contain` keeps the shape. Without it only the width shrinks and the sides are cut off.
      u.search = `?width=${width}&quality=75&resize=contain`;
      return u.toString();
    }
    if (u.host === "cdn.shopify.com") { u.searchParams.set("width", String(width)); return u.toString(); }
  } catch { /* not an address */ }
  return url;
}
