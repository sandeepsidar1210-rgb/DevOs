/** Pipeline order matters: later stages mean further along. */
export const pipelineStages = ["Wishlist", "Applied", "Assessment", "Interview", "Offer"] as const;
export type PipelineStage = (typeof pipelineStages)[number];
export const applicationStages = [...pipelineStages, "Rejected"] as const;
export type ApplicationStage = (typeof applicationStages)[number];

export const roundOutcomes = ["Pending", "Passed", "Failed"] as const;
export type RoundOutcome = (typeof roundOutcomes)[number];

export interface InterviewRound {
  id: string;
  title: string;
  /** `YYYY-MM-DD`, or null when not scheduled yet. */
  date: string | null;
  outcome: RoundOutcome;
  notes: string | null;
}

export interface Application {
  id: string;
  company: string;
  role: string;
  location: string;
  stage: ApplicationStage;
  /** ISO date of the last change. */
  updatedAt: string;
  nextStep?: string;
  url: string | null;
  notes: string | null;
  rounds: InterviewRound[];
}

export const prepAreas = ["Resume & profile", "DSA", "Core CS", "Behavioural"] as const;
export type PrepArea = (typeof prepAreas)[number];

export interface PrepItem {
  id: string;
  title: string;
  area: PrepArea;
  done: boolean;
}
