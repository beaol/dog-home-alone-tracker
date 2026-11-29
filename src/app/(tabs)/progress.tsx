import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ForecastView } from '../../components/ForecastView';
import { ProgressChart } from '../../components/ProgressChart';
import { Body, Card, Chip, H1, H2, Label, Row, Screen } from '../../components/ui';
import { analyseHistory, recommend, roundDuration, sortAttempts, stressOnset } from '../../lib/engine';
import { formatDateTime, formatDuration } from '../../lib/format';
import { useStore } from '../../lib/store';
import { useTheme } from '../../lib/theme';
import { startOf, type StartKind } from '../../lib/types';

type Range = 14 | 30 | 'all';

export default function ProgressScreen() {
  const t = useTheme();
  const { data, engineOptions } = useStore();
  const params = useLocalSearchParams<{ view?: string }>();
  const view = params.view === 'forecast' ? 'forecast' : 'history';
  const [range, setRange] = useState<Range>(14);
  const [track, setTrack] = useState<StartKind>('warm');
  const sorted = useMemo(() => sortAttempts(data.attempts), [data.attempts]);
  const rec = useMemo(
    () => recommend(data.attempts, new Date(), data.dogName, { ...engineOptions, track }),
    [data.attempts, data.dogName, engineOptions, track],
  );
  const trackSorted = sorted.filter((a) => startOf(a) === track);
  const shown = range === 'all' ? trackSorted : trackSorted.slice(-range);

  const level = (k: StartKind) => {
    const raw = analyseHistory(sorted.filter((a) => startOf(a) === k)).comfort;
    return raw === null ? null : roundDuration(raw, 'down');
  };
  const warmLevel = level('warm');
  const coldLevel = level('cold');
  const last10 = trackSorted.slice(-10);
  const calmRate = last10.length ? Math.round((last10.filter((a) => stressOnset(a) === null).length / last10.length) * 100) : 0;

  return (
    <Screen>
      <H1>Progress</H1>
      <Segmented
        value={view}
        options={[
          { value: 'history', label: 'History' },
          { value: 'forecast', label: 'Forecast' },
        ]}
        onChange={(v) => router.setParams({ view: v })}
      />
      {view === 'forecast' ? (
        <ForecastView attempts={data.attempts} dog={data.dogName || 'your dog'} options={engineOptions} />
      ) : (
      <>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Stat label="Calm level after warm-ups" value={warmLevel !== null ? formatDuration(warmLevel) : '–'} />
        <Stat label="Calm level cold" value={coldLevel !== null ? formatDuration(coldLevel) : '–'} />
        <Stat label={`Calm, last 10 ${track === 'cold' ? 'cold' : 'after warm-ups'}`} value={last10.length ? `${calmRate}%` : '–'} />
        <Stat label="Absences logged" value={String(sorted.length)} />
      </View>

      <Card>
        <H2>Time alone per absence</H2>
        <Row>
          <Chip label="After warm-ups" selected={track === 'warm'} onPress={() => setTrack('warm')} />
          <Chip label="Cold" selected={track === 'cold'} onPress={() => setTrack('cold')} />
        </Row>
        <Row>
          {([14, 30, 'all'] as Range[]).map((r) => (
            <Chip key={String(r)} label={r === 'all' ? 'All' : `Last ${r}`} selected={range === r} onPress={() => setRange(r)} />
          ))}
        </Row>
        {shown.length ? (
          <ProgressChart key={`${track}-${range}`} attempts={shown} nextTarget={rec.targetSec} />
        ) : (
          <Body muted>{track === 'cold' ? 'No cold absences logged yet.' : 'No absences after warm-ups logged yet.'}</Body>
        )}
      </Card>

      <Card>
        <H2>History</H2>
        <Body muted>Tap an attempt to edit or delete it.</Body>
        {[...sorted].reverse().map((a) => {
          const onset = stressOnset(a);
          return (
            <Pressable
              key={a.id}
              onPress={() => router.push({ pathname: '/attempt/[id]', params: { id: a.id } })}
              style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.border, gap: 2 }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: t.text, fontWeight: '600', fontSize: 15 }}>{formatDateTime(a.startedAt)}</Text>
                <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{formatDuration(a.durationSec)}</Text>
              </View>
              <Text style={{ color: t.textSecondary, fontSize: 13 }}>
                {startOf(a) === 'cold'
                  ? 'Cold'
                  : a.warmups?.length
                    ? `After ${a.warmups.length} warm-up${a.warmups.length > 1 ? 's' : ''}: ${a.warmups.map((w) => formatDuration(w.durationSec)).join(', ')}`
                    : 'After warm-ups'}
              </Text>
              <Text style={{ color: onset === null ? t.goodText : t.criticalText, fontSize: 14 }}>
                {onset === null ? '✓ Calm' : `⚠ ${a.events.length} sign(s), first at ${formatDuration(onset)}`}
              </Text>
              {a.notes ? <Text style={{ color: t.textSecondary, fontSize: 13 }}>{a.notes}</Text> : null}
            </Pressable>
          );
        })}
      </Card>
      </>
      )}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: '45%',
        backgroundColor: t.surface,
        borderColor: t.border,
        borderWidth: 1,
        borderRadius: 14,
        padding: 12,
        gap: 4,
      }}
    >
      <Label>{label}</Label>
      <Text style={{ color: t.text, fontSize: 22, fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.surfaceAlt, borderRadius: 10, padding: 3 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: on ? t.surface : 'transparent' }}
          >
            <Text style={{ color: on ? t.text : t.textSecondary, fontWeight: on ? '700' : '500', fontSize: 15 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
