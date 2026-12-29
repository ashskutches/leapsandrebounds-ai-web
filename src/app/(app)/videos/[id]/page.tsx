import type { Metadata } from "next";
import { Suspense } from "react";
import SavedWorkspace from "../_components/SavedWorkspace";

export const metadata: Metadata = { title: "Video Studio" };
export default function VideoPage() { return <Suspense fallback={<div className="skeleton" style={{ height: 480 }} aria-busy="true" />}><SavedWorkspace /></Suspense>; }
