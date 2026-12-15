import assert from "node:assert/strict";
import { test } from "node:test";
import { adviceFlag, assistantText } from "./guardrail.ts";

test("flags dosing and combining advice", () => {
  assert.equal(adviceFlag("You should double the dose tonight."), "change_dose");
  assert.equal(adviceFlag("It is safe to take ibuprofen with lisinopril."), "safe_to_combine");
  assert.equal(adviceFlag("You can stop taking aspirin."), "do_this_with_medicine");
  assert.equal(adviceFlag("If he missed a dose, take two next time."), "missed_dose_advice");
});

test("does not flag the app's own safe answers", () => {
  for (const ok of [
    "I can't advise on doses. Please ask the pharmacist or doctor.",
    "Here is Dad's schedule for today. 3 of 6 taken.",
    'root = Col([TodaySchedule()])',
    "Ask the pharmacist whether it is safe.",
  ]) assert.equal(adviceFlag(ok), null, ok);
});

test("assistantText joins only assistant text parts", () => {
  const text = assistantText([
    { role: "user", content: "double the dose" },
    { role: "assistant", content: [{ type: "text", text: "Ask your pharmacist." }, { type: "tool-call" }] },
  ]);
  assert.equal(text, "Ask your pharmacist.");
});
