# BoloBrief phase execution guide

This handoff works in Antigravity, Codex, and other IDEs. Start with the [repository guide](../AGENTS.md), [implementation status](IMPLEMENTATION_STATUS.md), and [release plan](01_Phase_by_Phase_Roadmap.md).

The app starts with two tasks. Client brief review uses project requirements, clarification, approved scope and change history. Bathroom quote review uses corrected site notes, an optional quote and a bathroom checklist to produce an editable draft from confirmed details.

1. Inspect the repository guidance, working tree, status, architecture, and current code for the phase.
2. Run relevant baseline tests and note the actual service modes. Use an isolated database for test runs that create or delete records.
3. Implement the current phase. Keep project APIs, scope approvals, and version history compatible.
4. Run API acceptance checks before changing user-facing task routes. Verify the completed flow in the app, including persistence on reopen, text fallback and demo labelling.
5. Update implementation status with verified results, limitations and the next outstanding task. Document durable architecture decisions in the decision log.

Antigravity uses [GEMINI.md](../GEMINI.md) and the always-on [.agent/rules](../.agent/rules/). Other IDEs can start directly from [AGENTS.md](../AGENTS.md); the app runtime and test commands are the same.
