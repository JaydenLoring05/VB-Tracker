"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useTrackerContext } from "@/context/TrackerContext";
import { useSupabase } from "@/hooks/useSupabase";
import { saveTryWorkout } from "@/lib/saveTryWorkout";
import { readyToSave } from "@/lib/tryWorkout";
import { readTryWorkout, writeTryWorkout } from "@/lib/tryWorkoutStorage";

// One save at a time, even if this mounts twice.
let saving = false;

/**
 * Puts the workout a visitor did on /try onto the account they just made or
 * signed in to (B-20). Runs on any signed-in page. If it fails, the workout
 * stays in the browser, the athlete can retry, and the next visit tries again.
 */
export function TryWorkoutSaver() {
  const supabase = useSupabase();
  const router = useRouter();
  const { userId, reloadData, reportSyncError } = useTrackerContext();

  useEffect(() => {
    async function save() {
      const workout = readTryWorkout();
      if (saving || !readyToSave(workout)) return;
      saving = true;
      try {
        await saveTryWorkout(supabase, userId, workout, () => writeTryWorkout({ ...workout, saved: true }));
        reloadData();
        // The layout works out the weekly free limit on the server, so have it look again.
        router.refresh();
      } catch (error) {
        console.error("Failed to save the workout done before sign-up", error);
        reportSyncError("Your first workout hasn't saved yet. It's still on this device.", () => void save());
      } finally {
        saving = false;
      }
    }
    void save();
  }, [supabase, userId, router, reloadData, reportSyncError]);

  return null;
}
