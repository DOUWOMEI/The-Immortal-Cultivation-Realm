# The Immortal Cultivation Realm — Staffing Plan

This document turns the role structure in `docs/TEAM.md` into people, phases, and handoffs. Headcounts are estimates that grow by phase. Actual hiring depends on budget and available talent.

## 1. Principles
1. **Small first:** each phase hires only for the current milestone to avoid idle capacity.
2. **One owner per role:** each role has exactly one lead who signs off on their domain.
3. **Iron rules apply everywhere:** no clipping, collision on every visible object, Simplified Chinese player text, and documented asset sources. Every hire is briefed on these.
4. **Data-driven:** numbers, realms, and story come from `docs/ARCHIVE_UE5.md`, the single design reference. Changes are recorded.

## 2. Headcount by Phase (estimates)

| Phase | Roadmap Stage | Core Headcount | Key Roles |
|---|---|---|---|
| 0. Prototype (current) | Browser playable prototype | 1–3 | Design + front-end engineering |
| 1. MVP (UE5) | L_Main + starter village + training ground | 8–12 | 3 programmers, 2 designers, 2 artists, 1 QA, 1 producer |
| 2. Core loop | Cave, market, alchemy, saves | 15–22 | Add systems programming, UI, level design, audio |
| 3. Payoff | Breakthrough and tribulation presentation | 22–30 | Add technical art, VFX, animation, voice coordination |
| 4. Content expansion | Secret realms, tournament, large map | 35–60+ | Add environment art, content design, localization, outsourcing |

Triple-A quality typically requires the Phase 4 scale. Do not hire at scale before Phase 1.

## 3. Roles and Hiring Priority

| Priority | Role | Earliest Phase | Hiring Route | First Deliverable |
|---|---|---|---|---|
| P0 | Producer | 1 | Full-time | Milestone plan, risk register |
| P0 | Engine / Gameplay Lead | 1 | Full-time | Project skeleton, event bus (149 Event.* channels) |
| P0 | Systems Designer | 1 | Full-time | Realm, root, and golden finger balance tables |
| P0 | Level Designer | 1 | Full-time | Greybox of L_NewbieVillage |
| P0 | Art Director | 1 | Full-time or consultant | Palette, quality colors, UI style guide |
| P1 | Combat Programmer | 1 | Full-time | Five-element interactions, skills, monster AI |
| P1 | UI Programmer / UI Artist | 1–2 | Full-time | HUD, panels, Common UI framework |
| P1 | Character / Environment Artist (3D) | 1–2 | Full-time or outsourced | Protagonist, NPCs, starter village assets |
| P1 | QA Engineer | 1 | Full-time | Regression checklist, save compatibility tests |
| P2 | Technical Artist | 2 | Full-time | Lumen / Nanite standards, material library |
| P2 | Animator | 2 | Full-time or outsourced | Combat and breakthrough animations |
| P2 | Audio Designer / Composer | 2–3 | Mostly outsourced | SFX pack, theme song, scene music |
| P2 | VFX Artist | 3 | Full-time | Tribulation, breakthrough, skill effects (Niagara) |
| P3 | Voice Coordinator (Chinese) | 3–4 | Outsourced | Voice scripts and recording |
| P3 | Localization Coordinator | 4 | Full-time | Maintenance of the ST_XiuXian string table |
| P3 | Asset Pipeline Engineer | 2–4 | Full-time | Chinese naming standard, source notes, credits |
| P3 | Narrative / Quest Designer | 2–4 | Full-time | Seven-act main quest, sect tasks, NPC dialogue |

## 4. Immediate Next Steps (Phase 0 → 1)
1. Decide the budget and whether to hire people, or assign each role to a separate AI agent working on its own part of the repository. Each agent owns one role and writes deliverables to the repository.
2. Open a GitHub issue for each P0 role, naming the owner and first deliverable.
3. Approve Phase 1 MVP scope: L_Main + starter village + training ground, with experience-based leveling.
4. Advance to the next phase only after the milestone passes QA and the iron-rules check.

## 5. Milestone Exit Criteria (applies to every milestone)
- [ ] No clipping: entities do not pass through walls, floors, or other entities.
- [ ] Every visible entity has real collision and a physical material (UE5 phase).
- [ ] All player-visible text is Simplified Chinese; code identifiers are English.
- [ ] External assets are renamed to Chinese, archived, and recorded in the source-notes file and `CREDITS.md`.
- [ ] Numbers match the design document, and changes are recorded.
- [ ] Saves can be read and written, and older saves still load.
