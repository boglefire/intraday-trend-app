// Sonbal 허브의 /mcp를 서버에서 부르는 작은 클라이언트.
// 설정: SONBAL_URL(허브 /mcp 주소), SONBAL_TOKEN(읽기 전용 고정 토큰). 토큰은 오류 메시지에 넣지 않습니다.

export class SonbalError extends Error {
  readonly cause: string;
  retryInS?: number;
  constructor(cause: string, message: string) {
    super(message);
    this.name = "SonbalError";
    this.cause = cause;
  }
}

export function hasSonbal(): boolean {
  return Boolean(process.env.SONBAL_URL?.trim() && process.env.SONBAL_TOKEN?.trim());
}

let sessionId: string | undefined; // 같은 함수 인스턴스가 살아 있는 동안 다시 씁니다
let opening: Promise<void> | undefined; // 동시에 들어온 호출이 세션 하나를 함께 기다립니다
let nextId = 1;

export function resetSonbalSession(): void {
  sessionId = undefined;
  opening = undefined;
}

const timeoutMs = () => Number(process.env.SONBAL_TIMEOUT_MS) || 20_000;

function settings(): { url: string; token: string } {
  const url = process.env.SONBAL_URL?.trim();
  const token = process.env.SONBAL_TOKEN?.trim();
  if (!url || !token) throw new SonbalError("not_configured", "SONBAL_URL or SONBAL_TOKEN is not set");
  return { url, token };
}

const hide = (text: string, token: string) => text.split(token).join("***").slice(0, 300);

async function post(
  body: unknown,
  withSession: boolean
): Promise<{ status: number; session: string | null; message: any }> {
  const { url, token } = settings();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    Authorization: `Bearer ${token}`,
  };
  if (withSession && sessionId) headers["Mcp-Session-Id"] = sessionId;
  let res: Response;
  let text: string;
  try {
    res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(timeoutMs()) });
    text = await res.text();
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new SonbalError("timeout", `Sonbal did not answer within ${timeoutMs()} ms`);
    throw new SonbalError("hub_error", `Sonbal unreachable: ${hide(String(e), token)}`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new SonbalError("unauthorized", `Sonbal refused the token (HTTP ${res.status}): ${hide(text, token)}`);
  }
  if (res.status === 404 && withSession) return { status: 404, session: null, message: undefined };
  if (!res.ok && res.status !== 202) {
    throw new SonbalError("hub_error", `Sonbal HTTP ${res.status}: ${hide(text, token)}`);
  }
  let message: any;
  if (text.trim()) {
    if ((res.headers.get("content-type") ?? "").includes("text/event-stream")) {
      const lines = text.split(/\r?\n/).filter((l) => l.startsWith("data:"));
      const last = lines.at(-1);
      message = last ? JSON.parse(last.slice(5).trim()) : undefined;
    } else {
      message = JSON.parse(text);
    }
  }
  return { status: res.status, session: res.headers.get("mcp-session-id"), message };
}

function open(): Promise<void> {
  opening ??= openSession().finally(() => {
    opening = undefined;
  });
  return opening;
}

async function openSession(): Promise<void> {
  const r = await post(
    {
      jsonrpc: "2.0",
      id: nextId++,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "intraday-trend-app", version: "1" } },
    },
    false
  );
  if (!r.session) throw new SonbalError("hub_error", "Sonbal did not open a session");
  sessionId = r.session;
  await post({ jsonrpc: "2.0", method: "notifications/initialized" }, true);
}

export interface Envelope {
  ok: boolean;
  data?: unknown;
  page?: { next_offset?: number };
  [k: string]: unknown;
}
export type CallTool = (name: string, args: Record<string, unknown>) => Promise<Envelope>;

// 도구 하나를 불러 봉투의 data를 돌려줍니다. 봉투가 ok:false면 SonbalError.
export async function callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  return (await callToolRaw(name, args)).data;
}

// 봉투 전체(data와 page)를 돌려줍니다. 긴 답은 page.next_offset으로 이어 받습니다.
// 토큰의 분당 호출 한도에 걸리면(rate_limited) 허브가 알려 준 시간만큼 쉬고 다시 보냅니다(최대 3번, 한 번에 15초까지).
export const callToolRaw: CallTool = async (name, args) => {
  for (let wait = 0; ; wait++) {
    try {
      return await callOnce(name, args);
    } catch (e) {
      const retryIn = e instanceof SonbalError ? e.retryInS : undefined;
      // 오래 기다리라는 답(사이트가 이 네트워크를 잠시 막음 등)은 기다리지 않고 바로 실패로 돌립니다.
      if (!(e instanceof SonbalError) || e.cause !== "rate_limited" || wait >= 3 || (retryIn ?? 0) > 20) throw e;
      const s = Math.min(15, retryIn ?? 5);
      await new Promise((r) => setTimeout(r, s * 1000 + Math.random() * 500));
    }
  }
};

async function callOnce(name: string, args: Record<string, unknown>): Promise<Envelope> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!sessionId) await open();
    const r = await post(
      { jsonrpc: "2.0", id: nextId++, method: "tools/call", params: { name, arguments: args } },
      true
    );
    if (r.status === 404) {
      sessionId = undefined; // 허브가 세션을 잊음: 한 번만 다시 엽니다
      opening = undefined;
      continue;
    }
    const m = r.message;
    if (m?.error) throw new SonbalError("rpc_error", `Sonbal ${name}: ${m.error.message ?? "error"}`);
    const result = m?.result;
    const env =
      result?.structuredContent ??
      (typeof result?.content?.[0]?.text === "string" ? JSON.parse(result.content[0].text) : undefined);
    if (!env) throw new SonbalError("bad_answer", `Sonbal ${name}: empty answer`);
    if (env.ok === false) {
      const err = new SonbalError(env.cause ?? "tool_error", `Sonbal ${name}: ${env.error ?? "failed"}`);
      if (typeof env.retry_in_s === "number") err.retryInS = env.retry_in_s;
      throw err;
    }
    return env as Envelope;
  }
  throw new SonbalError("hub_error", "Sonbal session could not be reopened");
}
