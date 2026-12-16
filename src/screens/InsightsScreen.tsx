/**
 * InsightsScreen — patterns in the spending log (X2).
 *
 *   ‹ Back
 *   Insights
 *   Patterns, not causes
 *   ╭──────────────────────────────────────────╮
 *   │ You spend 62% more a day on weekends     │
 *   │ than on weekdays.                        │
 *   │ Weekends                  4,200 a day    │
 *   │ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬     │
 *   │ Weekdays                  2,600 a day    │
 *   │ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬──────────────────     │
 *   │ based on 16 weekend days and 40 weekdays │
 *   ╰──────────────────────────────────────────╯
 *
 * Every card is a sentence the numbers under it prove, with its sample in a
 * small caption — the thresholds that decide whether a card exists at all are
 * in `lib/insights.ts`, and nothing here adds or rounds anything.
 *
 * 3.1 has no mockup for this page; it is drawn in the History page's language:
 * a `Card` per pattern, each bar labelled ABOVE with its name and its figure
 * (the Top categories rows), the larger side in the accent and the other in ink
 * at half strength, so which side is bigger reads without the colour too.
 *
 * "Correlation, not cause" was a paragraph above the cards; it is the header's
 * subtitle now — said once, where it frames everything under it. The empty state
 * keeps the rule (what will appear and what it takes) in one card, so a new user
 * knows the page is waiting on data rather than broken.
 */

import { ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { ScreenHeader } from '../components/ScreenHeader';
import { Card, ProgressBar } from '../components/ui';
import { useInsights } from '../hooks/useInsights';
import { useMoneyScale } from '../hooks/useMoneyScale';
import { useLanguage, useT } from '../hooks/useT';
import {
  describeInsight,
  INSIGHT_WINDOW_DAYS,
  MIN_DAYS_PER_GROUP,
  MIN_RELATIVE,
  type InsightCard,
} from '../lib/insights';
import { useSettings } from '../state/settingsStore';
import { fonts, palette, typeScale } from '../theme/tokens';

const CAPTION = {
  fontFamily: fonts.ui,
  fontSize: 13,
  lineHeight: 18,
  color: palette.inkMuted,
  fontVariant: ['tabular-nums' as const],
};

export function InsightsScreen({ onBack }: { onBack: () => void }) {
  const t = useT();
  const lang = useLanguage();
  const found = useInsights();
  const currency = useSettings((s) => s.currencyCode);
  const scale = useMoneyScale();
  const cards = found.map((insight) => ({
    id: insight.id,
    card: describeInsight(insight, { currency, scale }, lang),
  }));

  return (
    <View className="flex-1 bg-bg">
      <StatusBar style="light" />
      <ScreenHeader
        title={t('Insights')}
        subtitle={t('Patterns in your spending, not causes')}
        onBack={onBack}
      />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {cards.length > 0 ? (
          cards.map(({ id, card }) => <InsightCardView key={id} card={card} />)
        ) : (
          <Card padding={16}>
            <Text maxFontSizeMultiplier={1.3} style={[typeScale.body, { color: palette.ink }]}>
              {t('Nothing to show yet.')}
            </Text>
            <Text maxFontSizeMultiplier={1.3} style={[CAPTION, { marginTop: 6 }]}>
              {t(
                'A card appears when weekends and weekdays differ by {relative}% or more, with {days} days of each in the last {window} weeks.',
                {
                  days: MIN_DAYS_PER_GROUP,
                  window: Math.round(INSIGHT_WINDOW_DAYS / 7),
                  relative: Math.round(MIN_RELATIVE * 100),
                },
              )}
            </Text>
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

function InsightCardView({ card }: { card: InsightCard }) {
  const aLeads = card.aBar >= card.bBar;
  return (
    <Card padding={16}>
      <View
        accessible
        accessibilityLabel={`${card.title} ${card.aLabel}: ${card.aText}. ${card.bLabel}: ${card.bText}. ${card.sample}.`}
      >
        <Text
          maxFontSizeMultiplier={1.3}
          style={[typeScale.body, { color: palette.ink, fontSize: 16, lineHeight: 22 }]}
        >
          {card.title}
        </Text>
        <View style={{ marginTop: 14, gap: 12 }}>
          <Side label={card.aLabel} text={card.aText} fraction={card.aBar} lead={aLeads} />
          <Side label={card.bLabel} text={card.bText} fraction={card.bBar} lead={!aLeads} />
        </View>
        <Text
          maxFontSizeMultiplier={1.3}
          style={[CAPTION, { marginTop: 12, color: palette.inkFaint }]}
        >
          {card.sample}
        </Text>
      </View>
    </Card>
  );
}

/** One side of the comparison: its name and figure on a line, the bar under. */
function Side({
  label,
  text,
  fraction,
  lead,
}: {
  label: string;
  text: string;
  fraction: number;
  lead: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={[typeScale.body, { flex: 1, fontFamily: fonts.uiMedium, color: palette.ink }]}
        >
          {label}
        </Text>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          style={{
            fontFamily: fonts.num,
            fontSize: 15,
            lineHeight: 20,
            color: lead ? palette.acc : palette.ink,
            fontVariant: ['tabular-nums'],
          }}
        >
          {text}
        </Text>
      </View>
      <ProgressBar fraction={fraction} height={6} color={lead ? palette.acc : palette.inkMuted} />
    </View>
  );
}
