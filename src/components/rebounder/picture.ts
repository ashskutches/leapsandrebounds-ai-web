/**
 * The rebounder from the chosen angle, as a picture the image maker builds the scene around.
 * Drawn and stored when something is really made, and once for each colour, size and angle.
 */
import { api } from "@/app/lib/api";
import { isFront, viewOf, type RebounderSize, type View } from "./angle";

/** Goes up with the model, so a picture of an older one is not used again. */
const MODEL = 3;
const stored = new Map<string, Promise<string>>();
export function anglePicture(o: { size: RebounderSize; color: string; view: View }): Promise<string | null> {
  const view = viewOf(o.view);
  // From the front there is the real photograph, and nothing is more like it than that.
  if (isFront(view)) return Promise.resolve(null);
  const key = [MODEL, o.color, o.size, view.turn, view.tilt].join(" "), known = stored.get(key);
  if (known) return known;
  const made = (async () => {
    const { photograph } = await import("./viewer"), form = new FormData();
    form.append("file", await photograph({ ...o, view }), "rebounder.jpg");
    return (await api<{ url: string }>("/admin/studio/rebounder-view", { method: "POST", body: form })).url;
  })();
  stored.set(key, made); made.catch(() => stored.delete(key));
  return made;
}
