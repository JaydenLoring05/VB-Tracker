import type { Metadata } from "next";

import { TryWorkoutFlow } from "@/components/try/TryWorkoutFlow";
import { pageMetadata } from "@/lib/site";

import "@/styles/onboarding.css";
import "@/styles/workout-mode.css";
import "@/styles/try.css";

export const metadata: Metadata = pageMetadata({
  title: "Try your first volleyball workout",
  description:
    "Pick your position and start workout 1 of your NextRep plan. No account and no card. Save it with a free account when you're done.",
  path: "/try"
});

export default function TryPage() {
  return <TryWorkoutFlow />;
}
