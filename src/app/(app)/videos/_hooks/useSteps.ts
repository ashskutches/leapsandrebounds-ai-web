"use client";
import { TTL, useCached } from "@/app/lib/api";
import type { StudioOptions } from "../../studio/lib";
import { stepsFor } from "../steps";

/** The steps of this server. */
export function useSteps() { return stepsFor(!!useCached<StudioOptions>("/admin/studio/options", TTL.options).data?.features?.video_thumbnails); }
