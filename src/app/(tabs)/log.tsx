import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AttemptForm } from '../../components/AttemptForm';
import { Body, Button, Card, H1, H2, Label, Row, Screen } from '../../components/ui';
import { dayKey, recommend, sortAttempts } from '../../lib/engine';
import { formatClock, formatDuration, uid } from '../../lib/format';
import { activeWarmups, useStore } from '../../lib/store';
import { useTheme } from '../../lib/theme';
import {
  BODY_KINDS,
  INTENSITY_LABEL,
  KIND_LABEL,
  VOCAL_KINDS,
  startOf,
  type Attempt,
  type Intensity,
  type LiveKind,
  type StressKind,
} from '../../lib/types';
import { useNow } from '../../lib/useNow';

const NEXT_INTENSITY: Record<Intensity, Intensity> = { brief: 'intermittent', intermittent: 'continuous', continuous: 'brief' };
/** The user's usual warm-ups, used when no earlier warm-ups have been tracked */
const DEFAULT_WARMUPS = [60, 120, 300];

const LIVE_TITLE: Record<LiveKind, string> = {
  cold: 'Cold absence',
  warmup: 'Warm-up',
  main: 'Main absence',
};

export default function LogScreen() {
  const t = useTheme();
  const { data, setLive, saveAttempt, addWarmup, removeWarmup, clearSitting, engineOptions } = useStore();
  const [mode, setMode] = useState<'choose' | 'manual' | 'review'>('choose');
  const [review, setReview] = useState<Attempt | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const now = useNow(30_000);
  const dog = data.dogName || 'your dog';

  const main = useMemo(
    () => recommend(data.attempts, now, data.dogName, { ...engineOptions, track: 'warm' }),
    [data.attempts, now, data.dogName, engineOptions],
  );
  const cold = useMemo(
    () => recommend(data.attempts, now, data.dogName, { ...engineOptions, track: 'cold' }),
    [data.attempts, now, data.dogName, engineOptions],
  );
  const coldToday = data.attempts.find((a) => startOf(a) === 'cold' && dayKey(new Date(a.startedAt)) === dayKey(now));
  const warmups = activeWarmups(data.sitting, now);

  // Suggest the next warm-up from the last tracked set, or the usual 1, 2, 5 minutes
  const lastSet = [...sortAttempts(data.attempts)].reverse().find((a) => a.warmups?.length)?.warmups?.map((w) => w.durationSec);
  const plan = lastSet?.length ? lastSet : DEFAULT_WARMUPS;
  const nextWarmup = plan[Math.min(warmups.length, plan.length - 1)];

  const start = (kind: LiveKind, targetSec: number) =>
    setLive({ kind, startedAt: new Date().toISOString(), events: [], targetSec });

  const onSaved = (a: Attempt) => {
    saveAttempt(a);
    if (startOf(a) === 'warm') clearSitting();
    setSavedMsg(`Saved: ${formatDuration(a.durationSec)}${a.events.length ? `, ${a.events.length} stress sign(s)` : ', calm'}.`);
    setMode('choose');
    setReview(null);
    if (startOf(a) === 'warm' || a.events.length) router.navigate('/');
  };

  if (data.live) {
    return (
      <LiveTimer
        onEnd={(kind, a) => {
          setLive(null);
          if (kind === 'warmup') {
            addWarmup({ id: a.id, durationSec: a.durationSec, events: a.events });
            setSavedMsg(`Warm-up ${warmups.length + 1} saved: ${formatDuration(a.durationSec)}.`);
            return;
          }
          setReview(
            kind === 'cold'
              ? { ...a, start: 'cold' }
              : { ...a, start: 'warm', warmups: warmups.length ? warmups : undefined },
          );
          setMode('review');
        }}
      />
    );
  }

  if (mode === 'review' && review) {
    return (
      <Screen>
        <H1>Check and save</H1>
        <Body muted>Adjust anything that isn’t right, e.g. if you stopped the timer a bit late.</Body>
        <Card>
          <AttemptForm initial={review} onSubmit={onSaved} secondary={{ title: 'Discard this absence', variant: 'ghost', onPress: () => setMode('choose') }} />
        </Card>
      </Screen>
    );
  }

  if (mode === 'manual') {
    return (
      <Screen>
        <H1>Log an attempt</H1>
        <Card>
          <AttemptForm
            initial={{ id: uid(), startedAt: new Date().toISOString(), durationSec: 0, events: [], start: 'warm' }}
            onSubmit={onSaved}
            secondary={{ title: 'Cancel', variant: 'ghost', onPress: () => setMode('choose') }}
          />
        </Card>
      </Screen>
    );
  }

  const warmupSigns = warmups.some((w) => w.events.length);

  return (
    <Screen>
      <H1>Log</H1>
      {savedMsg && <Body>{savedMsg}</Body>}

      {engineOptions.coldStep !== false && (
        <Card>
          <StepHeader n={1} title="Cold absence" note="Optional, once a day, before any warm-ups" />
          {coldToday ? (
            <Body>
              ✓ Done today: {formatDuration(coldToday.durationSec)}
              {coldToday.events.length ? `, ${coldToday.events.length} stress sign(s)` : ', calm'}.
            </Body>
          ) : (
            <>
              <Body muted>
                Leave without any warm-ups. Suggested: <Text style={{ fontWeight: '700' }}>{formatDuration(cold.targetSec)}</Text>.
              </Body>
              <Button title={`Start cold absence (${formatDuration(cold.targetSec)})`} variant="secondary" onPress={() => start('cold', cold.targetSec)} />
            </>
          )}
        </Card>
      )}

      <Card>
        <StepHeader n={engineOptions.coldStep !== false ? 2 : 1} title="Warm-ups" note="Optional: time them to track them" />
        {warmups.length > 0 ? (
          warmups.map((w, i) => (
            <View key={w.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Body>
                {i + 1}. {formatDuration(w.durationSec)}
                {w.events.length ? ` · ⚠ ${w.events.map((e) => KIND_LABEL[e.kind].toLowerCase()).join(', ')}` : ' · calm'}
              </Body>
              <Pressable accessibilityLabel={`Remove warm-up ${i + 1}`} onPress={() => removeWarmup(w.id)} hitSlop={8}>
                <Text style={{ color: t.criticalText, fontWeight: '600' }}>Remove</Text>
              </Pressable>
            </View>
          ))
        ) : (
          <Body muted>
            {lastSet?.length
              ? `Last time: ${lastSet.map((s) => formatDuration(s)).join(', ')}.`
              : `No warm-ups tracked yet. The suggestions start from your usual 1, 2 and 5 minutes.`}
          </Body>
        )}
        {warmupSigns && (
          <Body muted>
            Stress signs during a warm-up: DeMartini adjusts warm-ups when a dog struggles (more of them, or shorter ones). Consider a
            shorter main absence today.
          </Body>
        )}
        <Button title={`Start warm-up ${warmups.length + 1} (${formatDuration(nextWarmup)})`} variant="secondary" onPress={() => start('warmup', nextWarmup)} />
      </Card>

      <Card>
        <StepHeader n={engineOptions.coldStep !== false ? 3 : 2} title="Main absence" note={warmups.length ? `After ${warmups.length} warm-up${warmups.length > 1 ? 's' : ''}` : 'After your warm-ups'} />
        <Body muted>
          A timer runs while you’re out. Tap the buttons when you see or hear stress signs on your camera. Suggested length:{' '}
          <Text style={{ fontWeight: '700' }}>{formatDuration(main.targetSec)}</Text>.
        </Body>
        <Button title={`Start main absence (${formatDuration(main.targetSec)})`} onPress={() => start('main', main.targetSec)} />
      </Card>

      <Card>
        <H2>Log a past absence</H2>
        <Body muted>Enter an absence you’ve already done: cold or after warm-ups, with times for any stress signs.</Body>
        <Button title="Enter manually" variant="secondary" onPress={() => setMode('manual')} />
      </Card>
      <Text style={{ color: t.textMuted, fontSize: 12, textAlign: 'center' }}>Warm-ups are kept for {dog}’s next main absence for up to 6 hours.</Text>
    </Screen>
  );
}

function StepHeader({ n, title, note }: { n: number; title: string; note: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>{n}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <H2>{title}</H2>
        <Text style={{ color: t.textMuted, fontSize: 13 }}>{note}</Text>
      </View>
    </View>
  );
}

function LiveTimer({ onEnd }: { onEnd: (kind: LiveKind, a: Attempt) => void }) {
  const t = useTheme();
  const { data, setLive } = useStore();
  const live = data.live!;
  const kind: LiveKind = live.kind ?? 'main';
  const now = useNow(1000);
  const elapsed = Math.max(0, Math.floor((now.getTime() - Date.parse(live.startedAt)) / 1000));
  const target = live.targetSec ?? 0;
  const reached = target > 0 && elapsed >= target;
  const pct = target ? Math.min(1, elapsed / target) : 0;

  const addEvent = (k: StressKind) => setLive({ ...live, events: [...live.events, { id: uid(), kind: k, atSec: elapsed, intensity: 'brief' }] });
  const end = () => onEnd(kind, { id: uid(), startedAt: live.startedAt, durationSec: Math.max(1, elapsed), events: live.events });

  return (
    <Screen>
      <H1>{LIVE_TITLE[kind]} running</H1>
      <Card style={{ alignItems: 'center' }}>
        <Text style={{ color: t.text, fontSize: 64, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{formatClock(elapsed)}</Text>
        {target > 0 && (
          <>
            <View style={{ width: '100%', height: 8, borderRadius: 4, backgroundColor: t.surfaceAlt, overflow: 'hidden' }}>
              <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: reached ? t.good : t.accent }} />
            </View>
            <Text style={{ color: reached ? t.goodText : t.textSecondary, fontWeight: '600', fontSize: 16 }}>
              {reached ? `✓ Target ${formatClock(target)} reached. Go back in calmly.` : `Target ${formatClock(target)}`}
            </Text>
          </>
        )}
      </Card>

      {live.events.some((e) => e.kind === 'howl' || e.intensity === 'continuous') && (
        <Card style={{ borderColor: t.critical, borderWidth: 1.5 }}>
          <Text style={{ color: t.criticalText, fontWeight: '700' }}>Consider going back now.</Text>
          <Body muted>The sources agree: return before the distress builds, and don’t continue the exercise today.</Body>
        </Card>
      )}

      <Card>
        <Label>Tap when you hear</Label>
        <Row>
          {VOCAL_KINDS.map((k) => (
            <BigTap key={k} label={KIND_LABEL[k]} onPress={() => addEvent(k)} />
          ))}
        </Row>
        <Label>Tap when you see</Label>
        <Row>
          {BODY_KINDS.map((k) => (
            <BigTap key={k} small label={KIND_LABEL[k]} onPress={() => addEvent(k)} />
          ))}
        </Row>
      </Card>

      {live.events.length > 0 && (
        <Card>
          <Label>Logged signs (tap to change intensity)</Label>
          {live.events.map((e) => (
            <Pressable
              key={e.id}
              onPress={() => setLive({ ...live, events: live.events.map((x) => (x.id === e.id ? { ...x, intensity: NEXT_INTENSITY[x.intensity] } : x)) })}
              style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}
            >
              <Body>
                {formatClock(e.atSec)} · {KIND_LABEL[e.kind]}
              </Body>
              <Text style={{ color: t.accent, fontWeight: '600' }}>{INTENSITY_LABEL[e.intensity]}</Text>
            </Pressable>
          ))}
        </Card>
      )}

      <Button title={kind === 'warmup' ? 'I’m back, end warm-up' : 'I’m back, end absence'} onPress={end} />
      <Button title="Cancel (don’t save)" variant="ghost" onPress={() => setLive(null)} />
    </Screen>
  );
}

function BigTap({ label, onPress, small }: { label: string; onPress: () => void; small?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        paddingVertical: small ? 10 : 16,
        paddingHorizontal: small ? 12 : 18,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: t.critical,
        backgroundColor: pressed ? t.critical : t.surface,
        minWidth: small ? undefined : 96,
        alignItems: 'center',
      })}
    >
      {({ pressed }) => <Text style={{ color: pressed ? '#fff' : t.criticalText, fontWeight: '700', fontSize: small ? 14 : 17 }}>{label}</Text>}
    </Pressable>
  );
}
