"use client";

import { useCallback, useEffect, useState } from "react";

import { useDemo } from "@/context/DemoContext";
import { useTrackerContext } from "@/context/TrackerContext";
import { useSupabase } from "@/hooks/useSupabase";
import {
  EMPTY_RESUME_FORM,
  parseResumeToken,
  resumeFormFromRow,
  type ResumeForm,
  type ResumeRow
} from "@/lib/athleteResume";

/**
 * The athlete's own resume (P-07): the saved fields, the published link's
 * token, and actions to save, publish and unpublish. `available` is false
 * before schema_v69 is run, so the Settings card hides itself instead of
 * showing an error.
 */
export function useAthleteResume() {
  const { userId } = useTrackerContext();
  const supabase = useSupabase();
  const demo = useDemo();
  const [form, setForm] = useState<ResumeForm>(EMPTY_RESUME_FORM);
  const [token, setToken] = useState<string | null>(null);
  const [available, setAvailable] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (demo || !userId) return;
    let cancelled = false;
    Promise.all([
      supabase
        .from("athlete_resumes")
        .select("full_name, grad_year, position, club, school, highlight_url, contact_email, bio, public_token")
        .eq("athlete_id", userId)
        .maybeSingle(),
      supabase.from("profiles").select("display_name").eq("user_id", userId).maybeSingle()
    ]).then(([resume, profile]) => {
      if (cancelled) return;
      if (resume.error) {
        console.error("Failed to load resume", resume.error);
        setAvailable(false);
        return;
      }
      setAvailable(true);
      if (resume.data) {
        setForm(resumeFormFromRow(resume.data as ResumeRow));
        setToken(parseResumeToken(resume.data.public_token as string | null));
      } else {
        const name = (profile.data?.display_name as string | null | undefined)?.trim() ?? "";
        setForm({ ...EMPTY_RESUME_FORM, fullName: name });
      }
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, demo, userId]);

  /** Saves the fields. Returns false on failure. */
  const save = useCallback(
    async (row: ResumeRow): Promise<boolean> => {
      if (!userId) return false;
      const { error } = await supabase
        .from("athlete_resumes")
        .upsert({ athlete_id: userId, ...row, updated_at: new Date().toISOString() }, { onConflict: "athlete_id" });
      if (error) {
        console.error("Failed to save resume", error);
        return false;
      }
      setForm(resumeFormFromRow(row));
      return true;
    },
    [supabase, userId]
  );

  /** Publishes and returns the token, or throws with a message to show. */
  const publish = useCallback(async (): Promise<string> => {
    const { data, error } = await supabase.rpc("publish_resume");
    const next = parseResumeToken(typeof data === "string" ? data : null);
    if (error || !next) {
      throw new Error(
        error?.message?.includes("under 13") ? error.message : "Couldn't publish your resume right now. Try again."
      );
    }
    setToken(next);
    return next;
  }, [supabase]);

  const unpublish = useCallback(async (): Promise<boolean> => {
    const { error } = await supabase.rpc("unpublish_resume");
    if (error) {
      console.error("Failed to unpublish resume", error);
      return false;
    }
    setToken(null);
    return true;
  }, [supabase]);

  return { form, token, loaded, available: !demo && available, save, publish, unpublish };
}
