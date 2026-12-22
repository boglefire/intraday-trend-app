"use client";
// 브라우저에서 받은 자료를 화면끼리 나눠 씁니다. 화면을 오가도 다시 받지 않습니다.
import { useCallback, useEffect, useState } from "react";
import type { Overview } from "./overview";
import type { ChartData, Span } from "./chartData";

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.error ?? `서버 응답 오류 (HTTP ${res.status})`);
  return body as T;
}

const STALE_MS = 30 * 60_000;
let overview: Overview | null = null;
let pending: Promise<Overview> | null = null;
function loadOverview(): Promise<Overview> {
  pending ??= getJson<Overview>("/api/overview").then((o) => (overview = o)).finally(() => { pending = null; });
  return pending;
}

export function useOverview() {
  const [data, setData] = useState<Overview | null>(overview);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBusy(true);
    try { setData(await loadOverview()); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { if (!overview || Date.now() - Date.parse(overview.generatedAt) > STALE_MS) load(); }, [load]);
  // CDN은 오래된 답을 먼저 주고 뒤에서 새로 계산합니다. 오래된 답이거나 빠진 종목이 있으면 잠시 뒤 한 번 더 받습니다.
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!data || again >= 2) return;
    if (Date.now() - Date.parse(data.generatedAt) <= STALE_MS && !data.errors.length) return;
    const t = setTimeout(() => { setAgain((n) => n + 1); load(); }, data.errors.length ? 65_000 : 20_000);
    return () => clearTimeout(t);
  }, [data, again, load]);
  return { data, error, busy, reload: load };
}

const series = new Map<string, Promise<ChartData>>();
export function loadSeries(asset: string, span: Span, basis = "original"): Promise<ChartData> {
  const q = new URLSearchParams({ asset, span, ...(basis === "original" ? {} : { basis }) });
  const key = q.toString();
  let p = series.get(key);
  if (!p) {
    p = getJson<ChartData>(`/api/series?${key}`);
    series.set(key, p);
    p.then((d) => { if (d.failedYears.length) series.delete(key); }, () => series.delete(key));
  }
  return p;
}

export function useStored<T>(key: string, initial: T, ok: (v: unknown) => v is T): [T, (v: T) => void] {
  const [v, setV] = useState(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return;
      let x: unknown = raw;
      try { x = JSON.parse(raw); } catch { /* 예전에는 글자 그대로 저장한 값도 있음 */ }
      if (ok(x)) setV(x);
    } catch { /* 저장소를 못 쓰면 기본값 */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const save = useCallback((x: T) => {
    setV(x);
    try { localStorage.setItem(key, typeof x === "string" ? x : JSON.stringify(x)); } catch { /* */ }
  }, [key]);
  return [v, save];
}
