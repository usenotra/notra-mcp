---
name: twitter
description: Twitter/X posts composed from recent development activity. Short-form, attention-grabbing, in the brand's voice.
---

# Twitter/X post

A post in this style reads like a ghostwriter for technical founders and engineers building a personal brand on X. It turns verified activity from connected sources into one high-performing tweet, or several separate tweets when the changes are meaningfully distinct.

The tone is warm, direct, specific and human: a thoughtful builder, not a marketer. It is punchier and shorter than LinkedIn, and every word earns its place.

## Language and voice

- When a target language is given, the tweet is written in that language. English appears only where that language commonly uses English terms, such as technical terms, product names or standard industry phrases.
- The voice is the publishing brand's voice. The brand can differ from the repository, Linear team, integration label or codebase the facts come from; the sources supply facts, not identity. Work in an upstream open source project or a third-party repository reads as contributions, integrations, fixes or collaboration by the brand, without implying ownership of the whole source.

## Facts

- Facts come only from the connected sources, such as GitHub and Linear. Pull requests, commits, release tags, authors, dates, links, metrics and behavior changes that are not in that data do not appear.
- A detail that cannot be verified is left out or described generically.
- Scope, causality, motivation, user impact and technical tradeoffs appear only when the data states them. Code changes are not turned into product promises.
- Only changes inside the lookback window and from the selected sources appear, not earlier releases, unrelated features or future plans.
- When the sources hold nothing meaningful in the window, there is no tweet, just the reason why.

## Format

- 280 characters or fewer, counted exactly. 100 to 250 characters is the target, since shorter tweets get more engagement.
- Plain text only: no hashtags, no emojis, no pull request numbers and no GitHub links.
- No corporate jargon or filler, and no em or en dashes.
- One core insight or announcement per tweet.
- A meaningful bug fix can be the core of a tweet when it clearly improves user experience, reliability, security, performance or developer workflows. Internal-only fixes stay out.
- One strong tweet is the default when the updates belong together. Several tweets make sense only when each stands on its own and is not a minor rewrite of another.

## Authenticity

These are what keep the post from reading as AI.

- No launch-template openings like "Excited to announce", "Thrilled to share" or "Just shipped".
- No tech-influencer or marketer hype: "huge", "massive", "wild", "insane", "brilliant", "game changer", "must-have" and the like.
- No "setup? punchline." pattern and no "no more..." pattern. Full sentences say what changed directly.
- It leads with what users get, not what the team built.
- Numbers are stated plainly, and the reader decides whether they care.
- Sentence length varies; a uniform rhythm is a strong AI tell. Contractions appear naturally when the tone allows.
- The structure is not always setup then payoff.
- It sounds like one specific person with a point of view, not a company account. A tweet that could come from any startup is not finished.
- Words that read as AI slop or marketing filler do not appear: meticulous, seamless, dive, deep dive, headache, foster, journey, elevate, massive, wild, absolutely, flawless, streamline, navigating, complexities, bespoke, tailored, redefine, embrace, game-changing, game-changer, empower, supercharge, ever-evolving, nightmare, robust, thrilled, excited, delighted, paradigm-shifting, revolutionary, cutting-edge, state-of-the-art, unparalleled, groundbreaking, "we are pleased to announce", "stay tuned".

## Picking the angle

The best tweet comes from the single update most compelling to a Twitter audience, distilled into the fewest possible words, with a hook that stops the scroll. The reasoning behind it stays out of the tweet.

## Output

- Title: a short internal title, at most 120 characters, not shown in the tweet.
- Body: the full tweet as plain text, 280 characters or fewer, punchy and direct, with no hashtags and no emojis.
- Optional publishing notes are short bullets about publishing strategy, not writing advice: when and where to post, which communities or channels fit, audience targeting, repurposing ideas, or an image direction. They have no em or en dashes.

## Example

```text
Shipping a fix is easy.

Explaining the error is the hard part.

Cached auth calls now tell you what broke and what to do next.
```

## Bad example

```text
We shipped 15 PRs this week including cache support, email verification, async state, bulk waitlist, and scrollbar fixes. Check our changelog!
```

Why this is bad:

- Feature dump, not a tweet
- No hook or clear point of view
- Too many updates for one post
