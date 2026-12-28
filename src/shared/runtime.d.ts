declare module "runtime/index.js" {
  export class TraceBus extends EventTarget { events: Record<string, unknown>[] }
  export class Engine {
    constructor(options: Record<string, unknown>);
    trace: TraceBus; top: { base: string; network: import("../lib/engine.ts").PeerNetwork & { setLink(ref: string, url: string): void } };
    userRouter: { baseUrl: string }; registry: { cache: Map<string, unknown> }; byokKey: string;
    onConsent: never; onActionConfirm: (items: ActionItem[]) => Promise<boolean>;
    onLinkRequired: unknown;
    loadTop(): Promise<unknown>; run(text: string): Promise<string>; resetHistory(): void;
    _makeCtx: never; resolveRemote: never;
  }
  export interface ActionItem { action: string; description: string; origin: string; effect: string; arguments: Record<string, unknown> }
  export function boot(root: string, options: Record<string, unknown>): Promise<{ engine: Engine }>;
}
declare module "runtime/byok.js" {
  export function loadTabByokSetup(): { key: string; router: string; model: string };
}
declare module "*/hocon.js" { export function parseHocon(text: string): unknown }
