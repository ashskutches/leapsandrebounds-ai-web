"use client";
import type { Source } from "../library";
import CollectionPage from "./CollectionPage";
import Gate from "./Gate";
import LibraryHome from "./LibraryHome";

export const Home = () => <Gate>{videos => <LibraryHome videos={videos} />}</Gate>;
export const One = ({ source, id }: { source: Source; id: string }) => <Gate>{() => <CollectionPage key={`${source}/${id}`} source={source} id={id} />}</Gate>;
