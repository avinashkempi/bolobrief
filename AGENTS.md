# BoloBrief development guide

This is the shared repository guidance for people and coding agents in any IDE. Antigravity loads the compatibility entry in [GEMINI.md](GEMINI.md) and the rules in [.agent/rules](.agent/rules/).

Start with [implementation status](docs/IMPLEMENTATION_STATUS.md), [the release plan](docs/01_Phase_by_Phase_Roadmap.md), [functional requirements](docs/02_Functional_Requirements_and_Data_Model.md), [architecture](docs/ARCHITECTURE.md), and [decisions](docs/DECISIONS.md). Use the shared [execution guide](docs/03_Antigravity_Phase_Execution_Prompt.md) when starting or resuming a phase.

- Use the existing JavaScript, React, Express, SQLite and speech service boundaries.
- Follow the [UI design rules](.agent/rules/ui-design-system.md) for component and styling changes. Update shared styles first when needed.
- Verify the workflow logic through its real endpoints before redesigning its screens.
- Keep existing project IDs, scope versions and stakeholder review links usable. Use explicit user task selection to route new work.
- Preserve editable multilingual transcripts and text input. Label sample transcripts and sample analysis wherever they appear.
- Keep model weights, credentials, private recordings and local databases out of Git. Follow the [implementation workflow rules](.agent/rules/implementation-workflow.md).
- Record test results, changed areas, and remaining limitations in [implementation status](docs/IMPLEMENTATION_STATUS.md). Label behavior verified only after running its acceptance check.
