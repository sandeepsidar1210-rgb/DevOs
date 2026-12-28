"use server";

import { refresh } from "next/cache";
import { getCurrentUserId } from "@/lib/server/current-user";
import { changePractice } from "./practice-service";

export async function savePractice(input: unknown) {
  const result = await changePractice(await getCurrentUserId(), input);
  refresh();
  return result;
}
