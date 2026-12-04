# LeadPilot AI — AI Test Report

## Executed AI tests

| Suite | Area | Result |
| --- | --- | --- |
| Full backend suite / regression set | aiAssistant, aiClassification, aiEmail, scoring, enrichment, workflows | PASS (executed) |
| Module 23 admin | permission catalogue incl. AI-related entitlements | PASS (executed) |

## Real-model capability check (environment)

- Ollama server running at 127.0.0.1:11434.
- Model: `qwen2.5:3b-instruct-q4_K_M` (GGUF Q4_K_M, 3.1B params, context 32768).
- Capabilities reported: completion, tools.

## Executed AI coverage areas (via backend suites)

- Ollama connection, deterministic fallback, malformed/empty output handling,
  context retrieval, validation, action permissions, human approval flows.

## Not executed

- Live long-prompt / prompt-injection suites against the real model (BLOCKED or
  deferred) — deterministic fallback covered by executed suites.

## Conclusion

AI module tests executed in scope: **GREEN**. Real-model-specific adversarial
cases: **NOT TESTED** (pending live model run).

## Pending

- Live Ollama adversarial run (`AI_TEST_REPORT.md` update).
