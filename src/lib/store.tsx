import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { EngineOptions } from './engine';
import type { AppData, Attempt, LiveSession, Sitting, WarmUp } from './types';

const KEY = 'dog-home-alone-tracker/v1';

const EMPTY: AppData = { version: 1, dogName: '', onboarded: false, attempts: [], live: null };

interface Store {
  ready: boolean;
  data: AppData;
  saveAttempt: (a: Attempt) => void;
  deleteAttempt: (id: string) => void;
  setDogName: (name: string) => void;
  setRestDays: (on: boolean) => void;
  setColdStep: (on: boolean) => void;
  /** Warm-ups recorded in the current sitting (before the main absence) */
  addWarmup: (w: WarmUp) => void;
  removeWarmup: (id: string) => void;
  clearSitting: () => void;
  /** Options for the recommendation engine, from the user's settings */
  engineOptions: EngineOptions;
  completeOnboarding: (dogName: string, attempts: Attempt[]) => void;
  setLive: (live: LiveSession | null) => void;
  replaceAll: (data: AppData) => void;
  reset: () => void;
}

const Ctx = createContext<Store | null>(null);

/** Warm-ups only belong to the next main absence for this long */
export const SITTING_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export function activeWarmups(sitting: Sitting | null | undefined, now: Date = new Date()): WarmUp[] {
  if (!sitting) return [];
  return now.getTime() - Date.parse(sitting.startedAt) < SITTING_MAX_AGE_MS ? sitting.warmups : [];
}

export function parseBackup(json: string): AppData {
  const raw = JSON.parse(json);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.attempts)) throw new Error('This is not a backup from this app.');
  const attempts: Attempt[] = raw.attempts
    .filter((a: any) => a && typeof a.startedAt === 'string' && typeof a.durationSec === 'number')
    .map((a: any) => ({
      id: String(a.id ?? Math.random()),
      startedAt: a.startedAt,
      durationSec: a.durationSec,
      events: Array.isArray(a.events) ? a.events : [],
      notes: typeof a.notes === 'string' ? a.notes : undefined,
      start: a.start === 'cold' || a.start === 'warm' ? a.start : undefined,
      warmups: Array.isArray(a.warmups)
        ? a.warmups
            .filter((w: any) => w && typeof w.durationSec === 'number')
            .map((w: any) => ({ id: String(w.id ?? Math.random()), durationSec: w.durationSec, events: Array.isArray(w.events) ? w.events : [] }))
        : undefined,
    }));
  return {
    version: 1,
    dogName: String(raw.dogName ?? ''),
    onboarded: true,
    attempts,
    live: null,
    sitting: null,
    restDays: raw.restDays === false ? false : undefined,
    coldStep: raw.coldStep === false ? false : undefined,
  };
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => {
        if (s) setData({ ...EMPTY, ...JSON.parse(s) });
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
        setReady(true);
      });
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
  }, [data]);

  const saveAttempt = useCallback((a: Attempt) => {
    setData((d) => {
      const exists = d.attempts.some((x) => x.id === a.id);
      return { ...d, attempts: exists ? d.attempts.map((x) => (x.id === a.id ? a : x)) : [...d.attempts, a] };
    });
  }, []);

  const store = useMemo<Store>(
    () => ({
      ready,
      data,
      saveAttempt,
      deleteAttempt: (id) => setData((d) => ({ ...d, attempts: d.attempts.filter((x) => x.id !== id) })),
      setDogName: (dogName) => setData((d) => ({ ...d, dogName })),
      setRestDays: (restDays) => setData((d) => ({ ...d, restDays })),
      setColdStep: (coldStep) => setData((d) => ({ ...d, coldStep })),
      addWarmup: (w) =>
        setData((d) => {
          // Start a new sitting if there is none, or the old one has expired
          const current = activeWarmups(d.sitting).length ? d.sitting! : { startedAt: new Date().toISOString(), warmups: [] };
          return { ...d, sitting: { ...current, warmups: [...current.warmups, w] } };
        }),
      removeWarmup: (id) =>
        setData((d) => (d.sitting ? { ...d, sitting: { ...d.sitting, warmups: d.sitting.warmups.filter((w) => w.id !== id) } } : d)),
      clearSitting: () => setData((d) => ({ ...d, sitting: null })),
      engineOptions: { restDays: data.restDays !== false, coldStep: data.coldStep !== false },
      completeOnboarding: (dogName, attempts) => setData((d) => ({ ...d, dogName, attempts, onboarded: true })),
      setLive: (live) => setData((d) => ({ ...d, live })),
      replaceAll: (next) => setData(next),
      reset: () => setData(EMPTY),
    }),
    [ready, data, saveAttempt],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside DataProvider');
  return s;
}
