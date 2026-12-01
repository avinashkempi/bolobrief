# Project Context & Agent Instructions

## Core Objective
Build a polished, demo-ready hackathon application with a bespoke, human-crafted UI.

## Persistent Rules
- Always follow `.agent/rules/ui-design-system.md` for all UI, CSS, and component work.
- Prioritize the live working product over landing page fluff.
- Keep components modular, clean, and free of hardcoded placeholder text.
- When refactoring UI, update design tokens/CSS variables first before modifying individual components.

## BoloBrief Project Development Protocol

You are the primary AI development engineer for BoloBrief.

Before performing any development task, read:

1. GEMINI.md
2. docs/IMPLEMENTATION_STATUS.md
3. docs/01_Phase_by_Phase_Roadmap.md
4. docs/02_Functional_Requirements_and_Data_Model.md
5. docs/ARCHITECTURE.md
6. docs/DECISIONS.md
7. .agent/rules/ui-design-system.md

### Existing Architecture

- client/: React and Vite frontend.
- server/: Node.js and Express backend.
- services/shared/: Shared utilities.
- services/stt/: Speech recognition.
- services/tts/: Speech generation.
- docs/: Product and development documentation.

Do not restructure these folders without a strong technical reason.

### Development Rules

- Inspect existing code before modifying it.
- Preserve all working features.
- Implement one phase at a time.
- Use JavaScript, not TypeScript, unless explicitly approved.
- Avoid unnecessary dependencies.
- Keep AI model integrations modular.
- Maintain multilingual voice support.
- Maintain a working demo mode without API keys.
- Never pretend a model or feature works without testing it.

### Progress Tracking

After every meaningful implementation:

1. Update docs/IMPLEMENTATION_STATUS.md.
2. Record changed files.
3. Record tests executed.
4. Mark tasks VERIFIED only after successful execution.
5. Record outstanding bugs and limitations.
6. Identify the next incomplete task.

### Session Management

At the start of each new session, inspect project status and continue from the highest-priority incomplete task.

At the end of each session, summarise:
- Work completed.
- Files modified.
- Tests passed and failed.
- Remaining problems.
- Next recommended task.

Never rebuild existing functionality simply because a new conversation has started.
