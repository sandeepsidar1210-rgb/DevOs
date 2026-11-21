/** Pipeline order matters: later stages mean further along. */
export const pipelineStages = ["Wishlist", "Applied", "Assessment", "Interview", "Offer"] as const;
export type PipelineStage = (typeof pipelineStages)[number];
export type ApplicationStage = PipelineStage | "Rejected";

/** Maps to `Application` (+ `InterviewRound` later) in the DB design. */
export interface Application {
  id: string;
  company: string;
  role: string;
  location: string;
  stage: ApplicationStage;
  /** ISO date of the last status change. */
  updatedAt: string;
  nextStep?: string;
}

export const prepAreas = ["Resume & profile", "DSA", "Core CS", "Behavioural"] as const;
export type PrepArea = (typeof prepAreas)[number];

export interface PrepItem {
  id: string;
  title: string;
  area: PrepArea;
  done: boolean;
}
