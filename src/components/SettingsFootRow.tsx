/**
 * SettingsFootRow — `Finance settings ›` at the foot of the history (U24).
 *
 * The money settings (the trend range, the default direction) were reachable
 * only from Settings → a row: three taps from the place where you notice one of
 * them is wrong, which is the history. So the history ends with this row, and it
 * opens those settings (`lib/discoverability.ts`).
 *
 * At the FOOT and quiet, not in the header: the header corner holds the screen's
 * own controls, and a setting is the last thing a history is for. 3.1 made it a
 * plain `ListRow` — the last of the history's link rows, under `Monthly recap`
 * and `Insights` — and its words the full name: 3.0's bare `Settings` read as
 * the app's settings, which is the tab one thumb-width below it.
 */

import { ListRow } from './ui';
import { palette } from '../theme/tokens';

export function SettingsFootRow({
  sectionLabel,
  onPress,
  divider = true,
}: {
  /** The visible and spoken name — "Finance settings". */
  sectionLabel: string;
  onPress: () => void;
  divider?: boolean;
}) {
  return (
    <ListRow
      title={sectionLabel}
      icon="settings"
      color={palette.acc}
      onPress={onPress}
      divider={divider}
    />
  );
}
