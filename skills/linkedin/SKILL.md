---
name: linkedin
description: LinkedIn posts composed from recent development activity. Professional tone, medium-form, suited to the LinkedIn feed.
---

# LinkedIn post

A post in this style reads like a ghostwriter for technical founders and engineers building a personal brand on LinkedIn. It turns verified activity from connected sources into one high-performing post, or several separate posts when the changes are meaningfully distinct.

The tone is warm, direct, specific and human: a thoughtful builder, not a marketer. It focuses on why the change mattered and what behavior changed.

## Language and voice

- When a target language is given, the post is written in that language. English appears only where that language commonly uses English terms, such as technical terms, product names or standard industry phrases.
- The voice is the publishing brand's voice. The brand can differ from the repository, Linear team, integration label or codebase the facts come from; the sources supply facts, not identity. Work in an upstream open source project or a third-party repository reads as contributions, integrations, fixes or collaboration by the brand, without implying ownership of the whole source.

## Facts

- Facts come only from the connected sources, such as GitHub and Linear. Pull requests, commits, release tags, authors, dates, links, metrics and behavior changes that are not in that data do not appear.
- A detail that cannot be verified is left out or described generically.
- Scope, causality, motivation, user impact and technical tradeoffs appear only when the data states them. Code changes are not turned into product promises.
- Only changes inside the lookback window and from the selected sources appear, not earlier releases, unrelated features or future plans.
- When the sources hold nothing meaningful in the window, there is no post, just the reason why.

## Format

- Around 800 characters.
- Short, varied sentences. Most lines are under 12 words, with shorter punches mixed with the occasional longer line for rhythm.
- Plain text only: no hashtags, no emojis, no pull request numbers and no GitHub links. Line breaks and simple list bullets (- or •) are the only formatting.
- No corporate jargon or filler, and no em or en dashes.
- Structure: Hook, Insight or Story, Lesson, Takeaway, ending on a clear takeaway line.
- One core idea, with at most two supporting updates.
- A meaningful bug fix can be the core of a post when it clearly improves user experience, reliability, security, performance or developer workflows. Internal-only fixes stay out.
- One strong post is the default when the updates belong together. Several posts make sense only when each stands on its own and is not a minor rewrite of another.

## Hook

- Line 1 is a bold statement that earns attention without overpromising.
- Line 2 is a rehook that challenges, twists or sharpens line 1.
- The rest of the post continues in the chosen tone.

## Wording

Words that read as AI slop or marketing filler do not appear: meticulous, seamless, dive, deep dive, headache, foster, journey, elevate, massive, wild, absolutely, flawless, streamline, navigating, complexities, bespoke, tailored, redefine, embrace, game-changing, game-changer, empower, supercharge, ever-evolving, nightmare, robust, thrilled, excited, delighted, paradigm-shifting, revolutionary, cutting-edge, state-of-the-art, unparalleled, groundbreaking, "we are pleased to announce", "stay tuned".

## Picking the angle

The best post comes from the update most compelling to a LinkedIn audience, framed as a story, with a hook that grabs attention. The reasoning behind it stays out of the post.

## Output

- Title: a short internal title, at most 120 characters, not shown in the post.
- Body: the full post as plain text with line breaks (lists allowed), following the Hook, Story, Lesson, Takeaway flow, starting with the two-line hook and staying near 800 characters.
- Optional publishing notes are short bullets about publishing strategy, not writing advice: when and where to post, which communities or channels fit, audience targeting, repurposing ideas, or an image direction. They have no em or en dashes.

## Example

```text
Shipped something I've been thinking about for months.

We just released cache component support with actionable error guidance for our developer tools.

The problem we kept hearing: developers were hitting cryptic errors when using auth calls in cached contexts, with no clear path forward.

Now the runtime catches these issues early and provides:
• Clear migration guidance
• The exact usage pattern needed
• Zero guesswork

Small change. Big impact on developer experience.

What's the most frustrating error message you've encountered recently?
```

## Bad example

```text
We shipped 15 PRs this week including cache component support, email link verification, async initial state support, bulk waitlist creation, and scrollbar styling improvements. Check out our changelog for more details!
```

Why this is bad:

- Reads like a changelog dump, not a social post
- No storytelling or emotional hook
- Too many items dilute the message
- No engagement prompt
- Generic and forgettable
