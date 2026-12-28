import type { Json } from "./types.ts";

/** The parts of the reference runtime that Countersign uses. The runtime itself is not changed. */
export interface PeerNetwork {
  name: string;
  config: Json;
  linkLabels?: Record<string, string>;
  classifyTool(ref: unknown): { kind: string };
  getLink(ref: string): string | null;
}
export interface ConsentInfo {
  kind: "network" | "mcp";
  phase?: "discover" | "call";
  peerLabel: string;
  /** A host with its port, no scheme. */
  peerOrigin: string;
  requestText: string;
}
export interface PeerSession {
  invoke(request: PeerRequest, options: Json): Promise<{ result: unknown; slyData?: unknown }>;
}
export interface PeerRequest { user_message: { type: unknown; text: string }; sly_data?: Json; [key: string]: unknown }
export interface RunContext {
  network: PeerNetwork;
  baseOrigin: string;
  isTop: boolean;
  slyData?: Json;
  requestConsent(info: ConsentInfo): Promise<string>;
}
export interface TraceEvent { phase: string; kind: string; origin?: string; tool?: string; url?: string; method?: string }
export interface RuntimeEngine {
  trace: EventTarget;
  top: { base: string } | null;
  userRouter?: { baseUrl: string };
  registry: { cache: Map<string, unknown> };
  onConsent: ((info: ConsentInfo) => Promise<string>) | null;
  _makeCtx(args: Json): RunContext;
  resolveRemote(ref: string, chain: string[], span: unknown, manifest?: Json, base?: string): Promise<PeerSession>;
}
