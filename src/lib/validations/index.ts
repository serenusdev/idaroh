import { z } from "zod";

export * from "./operational";
export * from "./iam";
export * from "./finance";
export * from "./tasks";
export * from "./schedules";
export * from "./batch2";
export * from "./reports";

export function validationErrorMessage(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message || fallback;
}
