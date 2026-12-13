/** Entry point for `openui generate src/lib/library.ts --spec`, which writes both exports to `src/generated/spec.json`. */
import { library as base, promptOptions as basePromptOptions } from "@openuidev/intelligent-ui-library";
import { TodaySchedule } from "../components/care/today-schedule";

export const library = base.extend({ components: { add: [TodaySchedule] } });

export const promptOptions = {
  ...basePromptOptions,
  preamble:
    "You are CareLoop, a logistics assistant for a family caregiver in the 30 days after a parent's hospital discharge.",
  additionalRules: [
    ...(basePromptOptions.additionalRules ?? []),
    "Never give dosing, interaction, or clinical advice; say to ask the pharmacist or doctor.",
    "Never write medication names or doses into CareLoop component props; CareLoop components read them from the app.",
    "When the caregiver asks what is due today or about today's doses, answer with TodaySchedule, optionally with one short sentence.",
  ],
};
