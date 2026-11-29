import { Pressable, Text, View } from 'react-native';
import { formatDuration, uid } from '../lib/format';
import { useTheme } from '../lib/theme';
import { KIND_LABEL, type WarmUp } from '../lib/types';
import { DurationField } from './DurationField';
import { Body, Button } from './ui';

/** Optional list of warm-up absences done before the main absence. */
export function WarmupEditor({ warmups, onChange }: { warmups: WarmUp[]; onChange: (w: WarmUp[]) => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: 8 }}>
      {warmups.length === 0 && <Body muted>Optional: add each warm-up and how long it was.</Body>}
      {warmups.map((w, i) => (
        <View key={w.id} style={{ gap: 4, padding: 10, borderRadius: 10, backgroundColor: t.surfaceAlt }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>Warm-up {i + 1}</Text>
            <Pressable accessibilityLabel={`Remove warm-up ${i + 1}`} onPress={() => onChange(warmups.filter((x) => x.id !== w.id))} hitSlop={8}>
              <Text style={{ color: t.criticalText, fontWeight: '600' }}>Remove</Text>
            </Pressable>
          </View>
          <DurationField
            label={`Warm-up ${i + 1}`}
            value={w.durationSec}
            onChange={(durationSec) => onChange(warmups.map((x) => (x.id === w.id ? { ...x, durationSec } : x)))}
          />
          {w.events.length > 0 && (
            <Text style={{ color: t.criticalText, fontSize: 13 }}>
              ⚠ {w.events.map((e) => `${KIND_LABEL[e.kind].toLowerCase()} at ${formatDuration(e.atSec)}`).join(', ')}
            </Text>
          )}
        </View>
      ))}
      <Button
        title="+ Add warm-up"
        variant="secondary"
        onPress={() => onChange([...warmups, { id: uid(), durationSec: 60, events: [] }])}
      />
    </View>
  );
}
