---
trigger: always_on
---

# Implementation Workflow Rules

Use these shared rules in any IDE. Antigravity loads them through the repository configuration.

1. **Read Documentation Before Coding:** Before making any code changes, read `AGENTS.md` and the core project documentation (`docs/IMPLEMENTATION_STATUS.md`, `docs/01_Phase_by_Phase_Roadmap.md`, `docs/02_Functional_Requirements_and_Data_Model.md`, `docs/ARCHITECTURE.md`, and `docs/DECISIONS.md`).
2. **Check Status at Session Start:** Inspect `docs/IMPLEMENTATION_STATUS.md` at the start of every session to understand the current state and continue from the highest-priority incomplete task.
3. **Work Phase by Phase:** Implement one phase at a time according to `docs/01_Phase_by_Phase_Roadmap.md`. Do not skip ahead or restructure existing directories without a strong technical reason.
4. **Preserve Existing Functionality:** Inspect existing code before modifying it and ensure all working features remain intact.
5. **Test Every Implemented Feature:** Verify every implemented feature by running tests or executing the relevant code paths directly.
6. **Update Implementation Status:** Update `docs/IMPLEMENTATION_STATUS.md` after every meaningful task to record changed files, tests executed, outstanding bugs or limitations, and the next incomplete task.
7. **Record Architectural Changes:** Document any architectural decisions or structural changes in `docs/DECISIONS.md`.
8. **Never Mark Untested Features Complete:** Only mark a task or feature as complete/`VERIFIED` after it has been tested and observed passing.
