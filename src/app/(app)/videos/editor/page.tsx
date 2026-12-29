import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TryEditor from "./TryEditor";

export const metadata: Metadata = { title: "Video editor" };

/** The editor on its own, to try and test it. Only on a developer's machine, until a real page uses it. */
export default async function EditorPage({ searchParams }: { searchParams: Promise<{ hooks?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  return <TryEditor hooks={(await searchParams).hooks !== undefined} />;
}
