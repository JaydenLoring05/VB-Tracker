import { CoachPanel } from "@/components/stats/CoachPanel";
import { JumpTracker } from "@/components/stats/JumpTracker";
import { PerformanceProfileForm } from "@/components/stats/PerformanceProfileForm";
import { PRTracker } from "@/components/stats/PRTracker";
import { ProgressCharts } from "@/components/stats/ProgressCharts";
import { ResultsCard } from "@/components/stats/ResultsCard";
import { SkillRadar } from "@/components/stats/SkillRadar";
import { StatsForm } from "@/components/stats/StatsForm";
import { StatsHeadline } from "@/components/stats/StatsHeadline";

import "@/styles/stats.css";

/**
 * Progress: jumps, PRs and graphs. The check-in lives on Today, and what most
 * athletes never fill in is folded away (S-01).
 */
export default function StatsPage() {
  return (
    <div className="stats-page">
      <StatsHeadline />
      <JumpTracker />
      <ResultsCard />
      <PRTracker />
      <div id="stats">
        <ProgressCharts />
      </div>

      <details className="panel stats-more">
        <summary>More: test day numbers, recovery advice, skills and measurements</summary>
        <div className="stats-page">
          <StatsForm />
          <CoachPanel />
          <SkillRadar />
          <PerformanceProfileForm />
        </div>
      </details>
    </div>
  );
}
