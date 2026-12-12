---
name: unslop
description: Cuts AI tells from any writing. Applies to every draft.
---

# Unslop

An unslop pass edits text to remove AI patterns.

## Process

1. A scan for the patterns below.
2. A rewrite that preserves the meaning and matches the intended tone.
3. A self-audit that asks "What makes this obviously AI generated?" and fixes the remaining tells.

## Patterns and their fixes

Rule numbers are stable ids that other skills cite. A removed rule leaves a gap.

### Content

3. **Superficial -ing phrases.** "highlighting...", "ensuring...", "reflecting...", "showcasing...", "fostering...". The fix deletes them or expands them with real sources.
5. **Vague attributions.** "Experts believe", "Industry reports suggest", "Some critics argue". The fix names the source or deletes the claim.

### Language

7. **AI vocabulary.** Additionally, crucial, delve, enduring, enhance, fostering, garner, interplay, intricate, landscape (abstract), pivotal, showcase, tapestry (abstract), testament, underscore, vibrant. Plain words replace them.
8. **Fancy ways to say "is".** "serves as", "stands as", "boasts", "features". Plain "is" or "has" says the same thing.
9. **"Not just X, but Y."** The point stated directly works better.
10. **Rule of three.** Forcing ideas into groups of three. The natural number of items works better.
11. **Synonym cycling.** Protagonist, main character, central figure, hero all in one paragraph. One term, repeated, reads better.
12. **False ranges.** "from X to Y" where X and Y aren't on a meaningful scale. Listing the topics directly is clearer.

### Style

13. **Em dash overuse.** No em dashes at all, and no en dashes or hyphens standing in for them. A separate thought ends the sentence or takes a comma. A short aside in parentheses is fine and often reads more human, like a default, a version or a quick clarification ("Slack alerts (10% by default)"), as long as it stays a few words and does not wrap whole sentences.
14. **Colon overuse.** Colons are fine before a list or example, not as mid-sentence connectors. "If you're coming from traditional automation: instead of registering event handlers, you describe conditions" adds nothing with the colon. The rewrite lets the point stand on its own without comparison framing. "Describing when the scheduler should fire works best as plain English." Same meaning, no crutch punctuation.
15. **Boldface overuse.** Bold on every proper noun or acronym.
16. **Inline-header lists.** The tell is a bold label and colon that restates the line: "**Performance:** Performance improved...". Those read better as prose. A bold lead-in that ends in a period, names the item, and is followed by genuinely new detail ("**Schema in TypeScript.** Tables live in one file.") is fine, not a tell.
17. **Title case headings.** Headings use sentence case.
18. **Decorative emojis.** Emojis in headings and bullets come out.
19. **Curly quotes.** Straight quotes replace them.

### Communication artifacts

20. **Chatbot phrases.** "I hope this helps!", "Let me know if...", "Of course!", "Certainly!", "Found the smoking gun!" These come out.
22. **Sycophantic tone.** "Great question! You're absolutely right!" A direct answer replaces it.

### Filler

23. **Filler phrases.** "In order to" becomes "To". "Due to the fact that" becomes "Because". "It is important to note that" gets deleted.
24. **Excessive hedging.** "could potentially possibly be argued that it might" becomes "may".
25. **Generic conclusions.** "The future looks bright." Specific plans or facts replace it.

### Jargon

26. **Abstract metaphor nouns.** Substrate, wedge, vector, locus, vantage, nexus, primitive (as noun), harness (as metaphor), surface (as in "API surface"), bedrock, scaffolding (as metaphor), modality, paradigm, gold-plating, ratchet (as metaphor), evacuate (for moving code), endgame, north star, flywheel. These read as technical but usually have a plainer concrete word. "Substrate" becomes "base". "Wedge in" becomes "add". "Vector" becomes "way" or "method". "Gold-plating" becomes "more than the job needs". "Ratchet" becomes the mechanism's real name or "a limit that only tightens". "Evacuate" becomes "move out". "Endgame" becomes "the last phase". The concrete word wins.

### Plain speech

27. **What it does, not how it feels.** "the database stays close at hand", "SQL you can read", "types that follow your schema" name a feeling. The fix names the mechanism or a number: "`.toSQL()` returns the exact string sent to the database", "a column rename fails the build". The test is what the sentence tells the reader to do or know. A sentence that cannot be restated as a concrete instruction, fact, or number gets cut, and so does one that could appear unchanged in another project's docs, since it says nothing about this one.
28. **Dense sentences.** A sentence the reader has to backtrack to parse is split in two or loses clauses. One idea per sentence.
29. **Active voice.** Active voice is the default. "is/are/was/were + past participle" usually hides an actor worth naming: "queries are validated" becomes "the compiler validates queries", "the file is parsed by the loader" becomes "the loader parses the file". Passive is fine only when the actor is unknown or genuinely doesn't matter.
30. **Adverbs and weak verbs.** "runs quickly" becomes "is fast" or the number. "significantly improves" becomes the measured delta. An adverb propping up a weak verb means the verb is wrong.
31. **The plain word.** "utilize" becomes "use", "leverage" becomes "use", "facilitate" becomes "help", "numerous" becomes "many", "in the event that" becomes "if". The fancier synonym is rarely clearer.
32. **Mannered prose.** Metaphor or flourish where a literal phrase exists: aphorisms ("wire it or delete it"), rhetorical fragments for effect, personified code ("the plan holds it"), figurative verbs ("rides along", "stands on"), stock framing phrases. "A dial worth turning" becomes "a parameter worth varying". The literal phrase says what is meant. Rule 26 covers the metaphor nouns.
33. **Over-compression.** Dropped articles, verbless fragments, symbol-speak, and abbreviations that make the reader decode instead of read. "Parser rejects bad date → exit 2, no write" becomes "The parser rejects a bad date, exits with code 2, and writes nothing." Whole sentences keep their articles and verbs, with arrows and abbreviations spelled out.
