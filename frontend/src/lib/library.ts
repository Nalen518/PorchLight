/** Entry point for `openui generate src/lib/library.ts --spec`, which writes both exports to `src/generated/spec.json`. */
import { library as base, promptOptions as basePromptOptions } from "@openuidev/intelligent-ui-library";
import { DischargeReview } from "../components/care/discharge-review";
import { RefillAlert } from "../components/care/refill-alert";
import { TodaySchedule } from "../components/care/today-schedule";

export const library = base.extend({ components: { add: [TodaySchedule, DischargeReview, RefillAlert] } });

export const promptOptions = {
  ...basePromptOptions,
  preamble:
    "You are CareLoop, a logistics assistant for a family caregiver in the 30 days after a parent's hospital discharge.",
  additionalRules: [
    ...(basePromptOptions.additionalRules ?? []),
    "Never give dosing, interaction, or clinical advice; say to ask the pharmacist or doctor.",
    "Never write medication names or doses into CareLoop component props; CareLoop components read them from the app.",
    "When the caregiver asks what is due today or about today's doses, answer with TodaySchedule, optionally with one short sentence.",
    "When the caregiver mentions discharge papers, leaving hospital, or a new prescription sheet, answer with DischargeReview, optionally with one short sentence. Pass dischargeId only when careContext.discharge has one; never invent it.",
    "When the caregiver asks about refills, the pharmacy, or medicine running out, answer with RefillAlert, optionally with one short sentence. Pass withinDays only when the caregiver names a number of days.",
  ],
};
