import type { ApplicationStage as DbStage, PrepArea as DbPrepArea, RoundOutcome as DbRoundOutcome } from "@/lib/generated/prisma/enums";
import { enumMap } from "@/lib/enum-map";
import type { ApplicationStage, PrepArea, RoundOutcome } from "../types";

export const stageMap = enumMap<DbStage, ApplicationStage>({
  WISHLIST: "Wishlist",
  APPLIED: "Applied",
  ASSESSMENT: "Assessment",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  REJECTED: "Rejected",
});

export const outcomeMap = enumMap<DbRoundOutcome, RoundOutcome>({ PENDING: "Pending", PASSED: "Passed", FAILED: "Failed" });

export const prepAreaMap = enumMap<DbPrepArea, PrepArea>({
  RESUME: "Resume & profile",
  DSA: "DSA",
  CORE_CS: "Core CS",
  BEHAVIOURAL: "Behavioural",
});
