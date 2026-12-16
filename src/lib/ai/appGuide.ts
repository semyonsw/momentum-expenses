/**
 * The app, described for the assistant — so "where do I set a budget?" gets a
 * path of taps rather than "I can only see your data".
 *
 * ── WHY A HAND-CHECKED MAP AND NOT THE SCREENS THEMSELVES ──────────────────
 *
 * The model never sees the UI; everything it knows about the app is what this
 * file says. So it is written the way the user would describe it — the on-screen
 * English labels in quotes, icons named by what they look like, every hold and
 * hidden tap spelled out — and built from the JSX, not from the header comments,
 * because a header says what a screen was meant to do and the JSX what it does.
 *
 * ── AND WHY IT CANNOT QUIETLY GO STALE ─────────────────────────────────────
 *
 * A guide that names a button the app no longer has is worse than no guide.
 * `appGuide.test.ts` checks that every quoted label below still exists in the
 * source; rename a button and that test names the line to fix here.
 *
 * REJECTED: generating it from the i18n catalogue. The catalogue has the words
 * but not where they are, and "where" is the whole question.
 *
 * Sent with the chat (`aiPrompts.ts`): "where is X" is asked from the chat.
 */

/** How to use the guide — the rules, kept apart from the map they apply to. */
export const APP_GUIDE_RULES = `APP GUIDE. Below is a map of this app's screens and controls. Use it whenever the user asks where something is, how to do something in the app, what a button does, what the app can do, or asks for a guide or documentation.
- Answer "where/how" with the exact path of taps as a short numbered list in one "text" block (e.g. "1. Settings tab (gear). 2. "AI coach" row. 3. ..."), naming icons by how they look. Mention a hold or hidden tap explicitly — those are what users miss.
- If the user writes in Russian, describe the controls in Russian; the quoted labels in the map are the English UI text, so translate them naturally rather than quoting English.
- For "what can this app do" or a full guide: one "summary" block per part of the map with notes (at most 4 notes each, short), then offer to explain any part.
- If the user could do it through you (the "AI coach" part of the map lists what you can change), say so and offer it — but still say where it is in the app.
- Never describe a screen, button or feature the map does not contain. If it is not there, say the app does not have it. This app is one log; it has no screens for anything else.`;

const CONVENTIONS = `APP MAP
Conventions: "tap" = short press, "hold" = long-press. Labels in quotes are the exact on-screen English text. Icon-only buttons are described by icon. Every hold has a visible twin (a ⋯ button, a labelled button or a ⋮⋮ grip). Most destructive actions show an "Undo" toast for a few seconds; the rest ask first.`;

const NAVIGATION = `## 1. Navigation

### Bottom nav bar (icon + label)
- Three items: "Finance" (the app's own screen, where it opens), a raised round "Add" in the middle (opens the keypad for a new amount), and "Settings". The active section is in the accent colour on a tinted pill.
- Hidden on pushed screens and while a sheet is open. Android Back on a pushed screen goes back one screen; Back on the "Finance" screen leaves the app.

### Top bar of the "Finance" screen
- The page title "Finance" on the left; a labelled "History" pill on the right.
- The app is in English only.`;

const EXPENSES_MAP = `## 2. Finance (nav: "Finance")

### Finance screen
- Account chips (e.g. Cash, Online): tap = switch account. "+ Account" adds one. The "Accounts" row near the bottom lists every account → its edit sheet (name, glyph, archive).
- Balance: "Set balance" to enter what you actually have.
- Four labelled buttons: "Expense", "Income", "Transfer" (needs 2+ accounts), "Ask AI".
- "Due today" recurring payments: "Confirm" / "Skip".
- Month card: "‹" / "›" step the period, tap its name to change the interval; "Spent" / "Earned" switch the side shown.
- "Where it went": one row per category; tap a row = open the category. "Add category" at the end.
- Rows "Budgets", "Recurring payments", "Savings goals".
- The nav bar's middle "Add" button records a new amount.

### Amount editor (keypad)
- Big amount and keypad ("Erase" deletes a digit), "Add a note", the Expense / Income switch, labelled chips Category, Account and Day (the Day sheet has "Counts for": this day or the whole month); "Save expense"; when editing, "Delete this amount" (asks).

### Category screen (tap a row on Finance)
- Total, a six-month chart, the monthly budget ("Set budget"), the amounts (tap to edit), "Add expense to <name>"; "More" → rename / change icon, archive.

### History (Finance → "History")
- "Day | Calendar | Categories"; one chart with spending and balance, ranges 1W to All; calendar ("Open this day"); categories with ranges and custom dates.

### Budgets, Recurring payments, Savings goals (rows on Finance)
- Budgets: "Set budget" per category, "Set a budget"; alerts at 80% and 100%.
- Recurring: "Add a payment"; due ones show "Skip" or confirm (repeat weekly / monthly / yearly).
- Savings goals: "Add a goal"; a goal reads one account's balance; fill it with a transfer.

### Finance settings (Settings → "Finance settings")
- Currency, opening interval, history range.`;

const SETTINGS = `## 3. Settings (nav: "Settings")
- Appearance presets and "Custom colours"; "Finance settings"; "AI coach" row → AI settings.
- "Achievements" switch (levels and badges).
- Backups: "Back up now", "Auto-backup", "Restore from a file" (asks), "Export CSV", "Choose backup folder"; "Reset settings" (asks).`;

const ASSISTANT = `## 4. AI coach
### Opening
- "Ask AI" on Finance. Without a working key it opens AI settings first.
### AI settings (Settings → "AI coach")
- Provider (Google Gemini), API key with paste/clear, model, what it reads; "Test key"; disconnect (asks).
### AI chat
- Header: "Back", "Past chats", "New chat".
- Starter chips, including "App guide". Type a question or tell it what to do; to talk instead of type, tap the mic on your phone's keyboard.
- It can, through a card you must Apply: log an amount (spent or received) and set or remove a category's monthly budget.
- Answer cards: "Suggested changes" → "Apply changes"/"Discard". Nothing changes until Apply; applying shows an Undo toast.`;

/** The whole map the assistant is given. */
export function appGuide(): string {
  return [CONVENTIONS, NAVIGATION, EXPENSES_MAP, SETTINGS, ASSISTANT].join('\n\n');
}
