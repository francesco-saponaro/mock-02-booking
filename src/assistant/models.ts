import { z } from "zod";

// Exact model versions, never a moving alias: a new model arrives when we switch here, in a pull request.
const modelName = z
  .string()
  .min(1)
  .refine((name) => !name.includes("latest"), "Pin an exact model version, not a -latest alias.");

const modelsSchema = z.object({
  bookingAssistant: modelName,
});

export function parseModels(config: unknown) {
  return modelsSchema.parse(config);
}

export const models = parseModels({
  bookingAssistant: "claude-opus-5-5",
});
