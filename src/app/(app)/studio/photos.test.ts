import { test } from "node:test";
import assert from "node:assert/strict";
import { smallPhoto } from "./photos.ts";

test("stored photos are asked for small, and anything else is left alone", () => {
  assert.equal(smallPhoto("https://x.supabase.co/storage/v1/object/public/generated-images/2026/a.png", 160), "https://x.supabase.co/storage/v1/render/image/public/generated-images/2026/a.png?width=160&quality=75&resize=contain");
  assert.equal(smallPhoto("https://cdn.shopify.com/s/files/a.webp?v=17", 400), "https://cdn.shopify.com/s/files/a.webp?v=17&width=400");
  for (const other of ["https://example.com/a.jpg", "http://127.0.0.1:5000/storage/v1/object/public/a.jpg", "data:image/png;base64,AA", ""]) assert.equal(smallPhoto(other, 160), other);
});
