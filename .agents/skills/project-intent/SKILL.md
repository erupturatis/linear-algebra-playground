---
name: project-intent
description: Resolve conflicting expectations about project behavior, decide where a correction belongs, or run an explicit engineering retrospective. Skip routine edits and preferences confined to one recording.
---

# Project intent

Start with the README in the repository that owns the behavior. When working from the parent folder, read that repository’s AGENTS.md too. Follow the links to the relevant implementation and test. Check whether CI actually runs it.

## Resolve a decision

Separate the latest explicit decision from what the code does and what you infer. Reproduce the smallest case that distinguishes the choices. For motion, compare the transition at the same time and viewport, including the state after interaction.

If the user already settled the choice, follow it. If two plausible outcomes remain and they change the experience, ask one focused question with the observed result, both outcomes and a recommendation. For example, when a lesson is paused mid-reveal, should the editor use the visible vectors or the completed example?

During an audit or discussion, leave the behavior and test expectations intact. If a target is agreed but the fix is deferred, distinguish current and intended behavior in the owning README. Change the expectation alongside the authorized fix.

## Capture a correction

For an approved change, protect the behavior at the nearest reliable boundary. Extend an existing test or run a neglected one. If the rationale would be hard to infer, revise the owning README section in place and link to it elsewhere. Keep a preference for one take in that take.

## Review recurring mistakes

Only revisit agent instructions, this skill or engineering principles during an explicit retrospective. Identify the repeated miss and the evidence that would have prevented it. Prefer one small change to a check, example or instruction. If existing coverage suffices, stop.

Propose the change unless asked to apply it. Compare the original request before and after the revision, then try an unrelated request where the rule should stay idle. Report what changed in questions, edits and verification, and distinguish a walkthrough from a measured result.
