# Spot the Gap phase execution guide

Use the [repository guide](../AGENTS.md), [status](IMPLEMENTATION_STATUS.md), [release plan](01_Phase_by_Phase_Roadmap.md), [workflow contracts](02_Functional_Requirements_and_Data_Model.md), [architecture](ARCHITECTURE.md) and [decision log](DECISIONS.md). Antigravity also loads [GEMINI.md](../GEMINI.md) and the shared rules.

1. Take the earliest unfinished exit check in the active roadmap. Identify the existing route, handler, schema, UI caller and fixture it affects. Preserve local edits.
2. Use a disposable SQLite database. Reopen a legacy record and capture the current response through Express before changing it. Record the provider mode.
3. Implement the smallest complete phase through its public entry point. Preserve original sources, project/version IDs, stakeholder links, draft edits and demo labels. Use the existing provider boundary for model calls.
4. Exercise the relevant acceptance scenarios through Express, including follow-up, source correction, stale revision, retry and reopen. Complete the workflow architecture gates before applying the visual redesign.
5. During the UI phase, use shared theme tokens and components first. Walk the shared review on desktop and mobile, including voice failure and keyboard-only entry.
6. Run the server and client tests and client build. Record the commands, observed results, changed areas, limitations and next incomplete check in implementation status. Keep live, mocked and demo evidence distinguishable.
