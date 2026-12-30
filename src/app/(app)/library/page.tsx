import type { Metadata } from "next";
import { Home } from "./_components/pages";

export const metadata: Metadata = { title: "Library" };
export default function LibraryPage() { return <Home />; }
