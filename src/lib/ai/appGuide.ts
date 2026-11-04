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

### Bottom nav bar (glass pill, icon + label)
- Two items: "Finance" (the app's own screen, where it opens) and "Settings". The active one is in the accent colour.
- Hidden on pushed screens and while a sheet is open. Android Back on a pushed screen goes back one screen; Back on the "Finance" screen leaves the app.

### Top bar of the "Finance" screen
- Round icons with captions underneath: "AI coach" (sparkle) · "Accounts" (wallet) · "History" (clock-arrow).
- Settings has "РУ" / "EN" language letters here instead.

### First launch
- Language choice: tap Русский or English.`;

const EXPENSES_MAP = `## 2. Finance (nav: "Finance")

### Finance screen
- Account chips (e.g. Cash, Card): tap = switch account; hold a chip, or ⋯ on the selected chip → "Edit account". Round "+" = "Add account". "Transfer" (2+ accounts) moves money between accounts.
- Top bar "Accounts" → a list of accounts with balances; tap one → its edit sheet; "Add account".
- Edit account sheet: name and glyph, "Save"; "Danger zone" → "Archive" (only when another account exists).
- Balance hero: tap to set what you actually have.
- "Due today" recurring payments: "Confirm" / skip.
- Period row "‹" / "›", tap the period name to change the interval. "Expenses" / "Incomes" tiles switch the side shown.
- Category tiles: tap the tile body ("+" badge) = record a new amount in that category; tap the "›" strip on its right edge (or hold the tile) = open the category.
- "Add category"; rows "Budgets", "Recurring payments", "Savings goals". Floating "+" = add an expense / income.

### Amount editor (keypad)
- Big amount, keypad, "Note", category, account chip, "Expense | Income", date "‹"/"›", "A day" / "Whole month"; "Save"; when editing, "Delete this amount" (asks).

### Category screen (tile "›" or hold)
- Glyph and name, the amounts in the window (tap to edit), "Add to this category", "Danger zone" → "Archive".

### Finance history (Finance top bar → "History")
- "Expenses" / "Incomes" and "Day | Calendar | Categories"; charts; calendar ("Open this day"); categories with period chips incl. "Custom".

### Budgets, Recurring payments, Savings goals (rows on Finance)
- Budgets: tap a category → monthly budget, alerts at 80% and 100%.
- Recurring: add / edit payments (repeat weekly / monthly / yearly).
- Savings goals: a goal reads one account's balance; fill it with a transfer.

### Finance settings (Settings → "Finance settings")
- Currency, opening interval, history range.`;

const SETTINGS = `## 3. Settings (nav: "Settings")
- "РУ" / "EN" language; appearance presets and custom colours; "Finance settings"; "AI coach" row → AI settings.
- "Achievements and levels" switch (levels and badges) and "Badges".
- Backups: "Back up automatically", "Export everything", "Replace everything from a file" (asks), CSV export; "Reset every setting" (asks).`;

const ASSISTANT = `## 4. AI coach
### Opening
- "AI coach" (sparkle) in the top bar, or an AI card's prompt chip. Without a working key it opens AI settings first.
### AI settings (Settings → "AI coach")
- Provider (Google Gemini), API key with paste/clear, model, what it reads; "Test & connect"; disconnect (asks).
### AI chat
- Header: "<" Back, clock icon = past chats, "+" = new chat.
- Starter chips, including "App guide". Type a question or tell it what to do; to talk instead of type, tap the mic on your phone's keyboard.
- It can, through a card you must Apply: log an amount (spent or received) and set or remove a category's monthly budget.
- Answer cards: "Suggested changes" → "Apply changes"/"Discard". Nothing changes until Apply; applying shows an Undo toast.`;

/** The whole map the assistant is given. */
export function appGuide(): string {
  return [CONVENTIONS, NAVIGATION, EXPENSES_MAP, SETTINGS, ASSISTANT].join('\n\n');
}
