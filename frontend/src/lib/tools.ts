import { openui } from "@/lib/openui";

// NFR-9: OpenUI search tools stay; the starter's get_weather demo tool is removed.
export const appTools = {
  ...openui.search.tools(),
} as const;
