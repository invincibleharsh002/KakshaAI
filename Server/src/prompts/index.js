import { buildAssertionReasonPrompt } from "./assertionReason.prompt.js";
import { buildCasePrompt } from "./case.prompt.js";
import { buildLaPrompt } from "./la.prompt.js";
import { buildMcqPrompt } from "./mcq.prompt.js";
import { buildSaPrompt } from "./sa.prompt.js";
import { CORE_SYSTEM_INSTRUCTION, PROMPT_VERSION } from "./shared.js";
import { buildVsaPrompt } from "./vsa.prompt.js";

const TEMPLATE_BY_TYPE = {
  mcq: buildMcqPrompt,
  assertion_reason: buildAssertionReasonPrompt,
  vsa: buildVsaPrompt,
  sa: buildSaPrompt,
  la: buildLaPrompt,
  case: buildCasePrompt,
};

export function buildQuestionPrompt(type, params) {
  const builder = TEMPLATE_BY_TYPE[type];
  if (!builder) {
    throw new Error(`Unsupported question prompt type: ${type}`);
  }
  return {
    promptVersion: PROMPT_VERSION,
    systemInstruction: CORE_SYSTEM_INSTRUCTION,
    userPrompt: builder(params),
  };
}

export { CORE_SYSTEM_INSTRUCTION, PROMPT_VERSION };
