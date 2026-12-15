# Enjoy: affectUI interaction references

Use Enjoy's theme, existing components and actual runtime data. This is not a vendor dependency or a new visual skin. Keep the Synara-inspired desktop shell and the clean new-chat page.

| Priority | Public reference | Enjoy adaptation |
| --- | --- | --- |
| P0 | [Assistant Overview](https://www.affectui.com/screens/assistant-overview) (product structure only; no Pro assets) | An explicit Project Home, not a replacement for New Chat. Its visual reference is [Synara’s Empty Chat](https://github.com/Emanuele-web04/synara/blob/52f1388eac75aa6e241f1efa938b01690df20640/apps/web/src/components/ChatView.tsx#L7456-L7567); the bottom-anchored composer remains primary; use quiet top shortcuts for recent sessions and pending decisions for the same project. No placeholder totals, usage cards or activity chart. |
| P1 | [Tool Call Card](https://www.affectui.com/components/tool-call-card) (MIT reference) | Compact command/result disclosure in the existing run ledger. Keep file rows and source behavior. Distinguish awaiting approval, missing result, not executed, succeeded, and failed from recorded events. Count failed commands in the failure summary, not denials. No artificial running timer, rerun, output dump or speculative duration. |
| P1 | [Decision Inbox](https://www.affectui.com/components/decision-inbox) (MIT reference) | Clear pending work and one route back to each real confirmation. Never add a second approval path or report zero on failed/unfinished data. |
| Later | [Agent Trail](https://www.affectui.com/components/agent-trail) (Pro reference) | A progress view only when real run/step relationships and ordered events exist. No fabricated subagents or decorative graphs. |

Do not install the Pro registry or copy its implementation or assets. Reimplement the chosen interaction using Enjoy's system. Only adopt MIT source if independently needed and preserve its notices.

Acceptance: distinguish no project, empty/new project, loading, inaccessible data and populated return visits. Project Home and New Chat must not change each other's drafts or send a message on its own. Recent sessions stay scoped; pending items route to the existing decision. In the existing 1100px+ ledger, verify keyboard focus, output expand/collapse (Enter/Space), long command truncation, preserved viewport, and no row pretending it can expand without output. At 733×480 the wide-only switch must not appear.

Project Home visual references at Synara commit `52f1388`: [empty landing](https://github.com/Emanuele-web04/synara/blob/52f1388eac75aa6e241f1efa938b01690df20640/apps/web/src/components/ChatView.tsx#L7456-L7567) for the header and bottom composer; [composer tray](https://github.com/Emanuele-web04/synara/blob/52f1388eac75aa6e241f1efa938b01690df20640/apps/web/src/index.css#L3547-L3587) for the subtle outer tint; [Gradient field](https://github.com/Emanuele-web04/synara/blob/52f1388eac75aa6e241f1efa938b01690df20640/apps/web/src/components/chat/EmptyChatBackdrop.tsx#L322-L352) for its upper three zones. Enjoy uses a static CSS field, a smaller corner radius, and its own logo; it does not ship the Temple image or the animation.
