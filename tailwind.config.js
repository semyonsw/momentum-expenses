/**
 * Tailwind / NativeWind configuration.
 *
 * The scale is deliberately amputated: no default colour palette, a handful of
 * radii, spacing steps and type sizes. A design system you cannot deviate from
 * is what keeps a minimal app minimal six months in.
 *
 * Colour is near-black, four inks, the theme's three stops, and ONE fixed second
 * hue: `coral`, for a budget past 100% and the destructive confirm. Accent TEXT
 * on black is always `acc` (`green-bright` is its old name); text on a gradient
 * or `c2` fill is always `on-acc`.
 *
 * ── 3.1: TWO FACES ──────────────────────────────────────────────────────────
 *
 * Inter for the interface, Manrope for numbers and page titles — loaded in
 * `App.tsx`, which holds the first screen back until they are in. On Android a
 * bundled font is a FAMILY PER WEIGHT: `fontWeight: '600'` on `Inter_400Regular`
 * does not pick a 600 cut, it asks the OS to fake one. So the weight is in the
 * class name (`font-ui-semibold`), and a weighted family must NOT be combined with
 * `font-semibold` / `font-bold` — that stacks a synthetic bold on a real one.
 */

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    // `colors` (not `extend.colors`) — the default Tailwind palette is removed
    // on purpose so `text-blue-500` simply doesn't exist.
    colors: {
      transparent: 'transparent',
      bg: 'rgb(var(--bg) / <alpha-value>)',
      surface: 'rgb(var(--surface) / <alpha-value>)',
      'surface-alt': 'rgb(var(--surface-alt) / <alpha-value>)',
      hairline: 'rgb(var(--hairline) / <alpha-value>)',
      ink: 'rgb(var(--ink) / <alpha-value>)',
      // 3.1: between ink and muted — a secondary button's label, a chip, Back.
      'ink-soft': 'rgb(var(--ink-soft) / <alpha-value>)',
      'ink-muted': 'rgb(var(--ink-muted) / <alpha-value>)',
      'ink-faint': 'rgb(var(--ink-faint) / <alpha-value>)',
      // Over budget and the destructive confirm. Fixed, never themed.
      coral: 'rgb(var(--coral) / <alpha-value>)',
      'green-wash': 'rgb(var(--green-wash) / <alpha-value>)',
      'green-dim': 'rgb(var(--green-dim) / <alpha-value>)',
      green: 'rgb(var(--green) / <alpha-value>)',
      'green-bright': 'rgb(var(--green-bright) / <alpha-value>)',
      // THE THEME, as named stops. `green-*` above are the same variables under
      // their old names — every one of them is derived from these three now
      // (`lib/theme.ts`), and `App.tsx` rewrites them all when the theme changes.
      acc: 'rgb(var(--acc) / <alpha-value>)',
      'on-acc': 'rgb(var(--on-acc) / <alpha-value>)',
      c1: 'rgb(var(--c1) / <alpha-value>)',
      c2: 'rgb(var(--c2) / <alpha-value>)',
      c3: 'rgb(var(--c3) / <alpha-value>)',
    },
    // THE RADIUS SCALE, 3.1: three corners do almost all the work — 14 for
    // anything INSIDE a card (an icon tile, a well, a keypad key), 20 for a card,
    // and the pill for every button and chip. `card` was 18 here and 20 in
    // `theme/tokens.ts`; one number now, in both spellings. `cell` and `sheet`
    // stay for the calendar square and the bottom sheet.
    borderRadius: {
      none: '0',
      cell: '10px', // a calendar square
      inner: '14px', // an icon tile, a well, a keypad key — inside a card
      surface: '14px', // the old name of `inner`, kept for the screens not yet redone
      card: '20px', // a card
      sheet: '22px', // a bottom sheet
      pill: '9999px',
    },
    // THE FACES — see the file header. One family per weight, because Android
    // cannot pick a weight out of a bundled family. `sans` is Inter so a bare
    // `font-sans` is the interface face rather than the platform's.
    fontFamily: {
      sans: ['Inter_400Regular'],
      ui: ['Inter_400Regular'],
      'ui-medium': ['Inter_500Medium'],
      'ui-semibold': ['Inter_600SemiBold'],
      num: ['Manrope_600SemiBold'],
      'num-bold': ['Manrope_700Bold'],
      'num-extrabold': ['Manrope_800ExtraBold'],
    },
    fontSize: {
      // ── THE 3.1 SCALE (the redesign's mockups). New screens use these. ─────
      // Pair each with its face: `page-title` and the two amounts with
      // `font-num-bold`; `h2` with `font-ui-semibold`; the rest with `font-ui`
      // or `font-ui-medium`. `theme/tokens.ts` `typeScale` is the same table as styles.
      'page-title': ['30px', { lineHeight: '36px', letterSpacing: '-0.6px' }],
      h2: ['17px', { lineHeight: '22px' }],
      copy: ['15px', { lineHeight: '20px' }],
      caption: ['13px', { lineHeight: '18px' }],
      tiny: ['12.5px', { lineHeight: '16px' }],
      'amount-hero': ['52px', { lineHeight: '56px', letterSpacing: '-2px' }],
      amount: ['20px', { lineHeight: '24px' }],

      // ── THE 3.0 SCALE, still read by the screens not yet redone. ──────────
      // Do not reach for these in new code; they go when their last user does.
      // `micro` is also the uppercase kicker, hence its tracking.
      micro: ['12.5px', { lineHeight: '16px', letterSpacing: '1.1px' }],
      label: ['14.5px', { lineHeight: '20px' }],
      body: ['17px', { lineHeight: '23px' }],
      title: ['22px', { lineHeight: '28px', letterSpacing: '-0.4px' }],
      'title-lg': ['26px', { lineHeight: '32px', letterSpacing: '-0.6px' }],
      'title-xl': ['30px', { lineHeight: '36px', letterSpacing: '-0.8px' }],
      display: ['40px', { lineHeight: '44px', letterSpacing: '-1.2px' }],
      // (Workout's `task` and the three focus-mode steps are gone: nothing in
      // this app read them after the 3.0 split.)
    },
    spacing: {
      0: '0px',
      // A separator drawn as a View rather than a border needs a height, and
      // `h-hairline` should mean the same 1px everywhere `border-hairline` does.
      hairline: '1px',
      xs: '4px',
      sm: '8px',
      md: '12px',
      lg: '16px',
      xl: '24px',
      xxl: '40px',
      // Momentum's block rhythm: card → section kicker is 22, kicker → list 10.
      kicker: '22px',
      'kicker-gap': '10px',
      hit: '44px', // minimum tap target
      // 3.1: the page's side margin in the mockups, the primary pill, the nav bar.
      gutter: '20px',
      button: '54px',
      nav: '76px',
      bar: '46px', // a top-bar button
      row: '56px', // set rows, list rows
      'row-lg': '64px', // editor / library rows (two lines of text)
      well: '96px', // numeric wells
    },
    extend: {
      borderWidth: {
        hairline: '1px',
      },
    },
  },
  plugins: [],
};
