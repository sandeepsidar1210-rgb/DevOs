import { z } from "zod";

export const profileSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string().min(1),
  image: z.string().nullable(),
});
export type Profile = z.infer<typeof profileSchema>;
