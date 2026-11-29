import type { Metadata } from "next";

import { PublicResumePage } from "@/components/resume/PublicResume";

import "@/styles/auth.css";
import "@/styles/viewer.css";
import "@/styles/resume.css";

// An unlisted link: the athlete chooses who gets it, so it stays out of search
// results, and the token never leaks to another site through the Referer header.
export const metadata: Metadata = {
  title: "Volleyball resume",
  robots: { index: false, follow: false },
  referrer: "no-referrer"
};

export default async function ResumePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return <PublicResumePage token={t ?? null} />;
}
