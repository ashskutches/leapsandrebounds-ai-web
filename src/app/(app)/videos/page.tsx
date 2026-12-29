import type { Metadata } from "next";
import { Suspense } from "react";
import VideosHome from "./_components/VideosHome";

export const metadata: Metadata = { title: "Video Studio" };

export default function VideosPage() {
  // The open step is read from the address, which is only known in the browser.
  return <Suspense fallback={<div className="skeleton" style={{ height: 480 }} aria-busy="true" />}><VideosHome /></Suspense>;
}
