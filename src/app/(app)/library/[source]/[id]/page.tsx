import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { One } from "../../_components/pages";

export const metadata: Metadata = { title: "Library" };
export default async function CollectionRoute({ params }: { params: Promise<{ source: string; id: string }> }) {
  const { source, id } = await params;
  if ((source !== "image" && source !== "video") || !(/^[0-9a-f-]{36}$/i.test(id) || (id === "earlier" && source === "image"))) notFound();
  return <One source={source} id={id} />;
}
