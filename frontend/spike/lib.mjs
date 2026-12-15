import { library, promptOptions } from "@openuidev/intelligent-ui-library";
console.log("extend:", typeof library.extend, "root:", library.root);
console.log("promptOptions keys:", Object.keys(promptOptions));
console.log("rules type:", Array.isArray(promptOptions.additionalRules), (promptOptions.additionalRules||[]).length);
console.log("groups:", (promptOptions.componentGroups||[]).map(g=>g.name).join(","));
