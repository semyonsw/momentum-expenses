# Momentum Expenses

[![Platform](https://img.shields.io/badge/platform-Android%208.0%2B-3ddc84)](INSTALL.md)
[![Stack](https://img.shields.io/badge/stack-Expo%2054%20%C2%B7%20RN%200.81%20%C2%B7%20TS-000020)](#what-it-does)
[![Tests](https://img.shields.io/badge/tests-1000%2B-1f9d55)](#tests)
[![Storage](https://img.shields.io/badge/storage-local--first-0b7285)](#what-it-does)

**Count.** A local-first Android expense tracker: an all-time balance, a grid of
categories, budgets, recurring amounts and an optional AI assistant. Split out
of Momentum at 3.0.0, where it was the money section of a three-section app.

> ### Install it
>
> | I want… | What to do |
> |---|---|
> | **the app on my phone** | grab `momentum-expenses-<version>.apk`, open it in Files, tap install — or plug the phone in and let the installer push it over USB |
> | **the project on my computer** | **Windows:** double-click `Install.bat` · **Linux/macOS/WSL:** `./install.sh` |
>
> Details and troubleshooting: **[INSTALL.md](INSTALL.md)**.

- **Stack** — Expo (React Native) + TypeScript + NativeWind + Zustand, persisted
  to AsyncStorage. No account, no server, no cloud build.
- **Design** — near-black glass, tabular numerals, and a three-colour theme
  (eight presets plus your own three). Dark only.

```bash
npm ci                   # exactly the locked tree — see BUILD_ANDROID.md
npx expo start           # dev server
npm test                 # 1000+ tests: money, budgets, recurring, stores, backups
npm run typecheck
npm run lint
```

## What it does

| | |
| --- | --- |
| Backups happen on their own | pick a folder once and the whole log is written into it every week, four copies deep, without being asked. Settings states the age of the last one — `Today`, `12 days ago`, `Never` — because a backup you have to remember is a backup you do not have |
| Русский, and English | the app ships in Russian. `РУ` / `EN` in the top-right corner of Settings, two letters in their own script so the switch is legible to somebody who cannot read the screen it is on. Nothing is stored translated — the tabs, the muscle groups and the section names are identifiers in English underneath — so switching language mid-session moves nothing but the words |
| Bubbles | every button, row, chip and tab opens a ring from the point your thumb landed. It costs nothing at rest and it is the whole app answering a touch the same way |
| Money | an all-time balance that does not move when the window does, expenses and incomes as a selector rather than a summary, and a grid of categories. **Tap a category and the editor opens on it** — in the direction you are reading, and **on the day you are reading**, so stepping back to the 16th and tapping `Food` records the 16th rather than today. A taxi is Transport, a number, Save. **Long press** for `Edit category`, or for the direction a tap cannot reach |
| An amount belongs to a day, or to a whole month | rent is not spent on the 3rd. A whole-month amount counts towards the month, the year and the balance, and towards no single day — every screen that shows one says so |
| Money over time | behind the **⟲** in the corner: a line per day up to three months, per month past that, with the range on chips: what went out, the running balance beside it, and which five categories are the reason. The balance line opens at what you already had rather than at zero |
| Budgets, goals, recurring | a monthly budget per category with alerts, savings goals, and amounts that repeat on their own |
| Export / Import | the money, the settings and the assistant's chats as one readable JSON file (`workout-tracker-backup`, version 2 — the format Momentum 2.x wrote). Importing a combined 2.x backup takes only its money and settings; the training log and tasks in it are left alone |
| An assistant, if you want one | off until you paste your own Google AI key into `Settings → AI assistant`; kept in the phone's keystore, never in a backup. It answers about your money and can suggest budget changes or new amounts, nothing written until you apply them |

## Android APK

Android-only, sideloaded: `momentum-expenses-<version>.apk`, package
`com.semyonsw.momentum.expenses`. **[BUILD_ANDROID.md](BUILD_ANDROID.md)** covers
installing it, rebuilding locally, and the signing key — which decides whether an
APK updates the install on the phone or is refused by it.

```bash
tools/release-apk.sh --no-push    # built and verified (WSL)
```

## Layout

```
App.tsx                     providers, the error boundary, notifications
src/navigation/AppShell     the money section, Settings, and a stack
src/screens/                one file per screen, all plain props-and-callbacks
src/components/             primitives, sheets, ErrorBoundary, ConfirmSheet…
src/hooks/                  auto-backup, budget alerts, insights, timers
src/lib/                    the decisions: money, budgets, recurring, forecast,
                            trends, backup, auto-backup, i18n, the AI — all pure,
                            all tested
src/state/                  money, settings and the assistant — zustand, every
                            one validated on the way in
src/theme/tokens.ts         the values className can't reach
plugins/                    Expo config plugin (release signing)
.github/workflows/          ci.yml on every push (test, typecheck, lint)
```

Each file opens with a header explaining what it owns and why it is built the way
it is; those headers are the design document.
