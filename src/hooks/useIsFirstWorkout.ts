"use client";

import { useEffect, useState } from "react";

import { useDemo } from "@/context/DemoContext";
import { useTrackerContext } from "@/context/TrackerContext";
import { useSupabase } from "@/hooks/useSupabase";

/**
 * True when the athlete has finished exactly one workout, so the summary they
 * are looking at is their first (RF-03). False while loading and if the count
 * can't be read. Always true in the demo.
 */
export function useIsFirstWorkout(): boolean {
  const { userId } = useTrackerContext();
  const supabase = useSupabase();
  const demo = useDemo();
  const [first, setFirst] = useState(false);

  useEffect(() => {
    if (demo || !userId) return;
    let cancelled = false;
    supabase
      .from("workout_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .not("ended_at", "is", null)
      .then(({ count, error }) => {
        if (cancelled) return;
        if (error) {
          console.error("Failed to count finished workouts", error);
          return;
        }
        setFirst(count === 1);
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, demo, userId]);

  return demo ? true : first;
}
