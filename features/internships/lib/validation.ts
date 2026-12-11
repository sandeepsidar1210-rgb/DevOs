import { z } from "zod";
import { isDateKey } from "@/lib/dates";
import { optionalLink, optionalText, requiredText } from "@/lib/validation/fields";
import { applicationStages, prepAreas, roundOutcomes } from "../types";

/** Shared by the forms and the Server Actions. */
export const INTERNSHIP_LIMITS = { applications: 500, roundsPerApplication: 20, prepItems: 200 } as const;

export const stageSchema = z.enum(applicationStages, { error: "Pick a stage." });

export const applicationInputSchema = z.object({
  company: requiredText(80, "Company is required."),
  role: requiredText(120, "Role is required."),
  location: requiredText(80, "Location is required (or Remote)."),
  stage: stageSchema,
  nextStep: optionalText(160),
  url: optionalLink,
  notes: optionalText(4000),
});

export const roundInputSchema = z.object({
  title: requiredText(120, "Name this round."),
  date: optionalText(10).refine((d) => d === null || isDateKey(d), "Pick a valid date."),
  outcome: z.enum(roundOutcomes, { error: "Pick an outcome." }),
  notes: optionalText(4000),
});

export const prepInputSchema = z.object({
  title: requiredText(160, "Describe the item."),
  area: z.enum(prepAreas, { error: "Pick an area." }),
});
