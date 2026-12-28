/** The registry the runtime hands to a site's actions module. */
export interface Actions { register(definition: ActionDefinition): void }
export interface ActionDefinition {
  name: string; description: string; effect: "read" | "write" | "irreversible";
  availability?: "local-only" | "bridge" | "top-level"; callerOrigins?: string[];
  inputSchema: Record<string, unknown>;
  execute(args: any): unknown;
}
