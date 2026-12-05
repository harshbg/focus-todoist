/* Types for rules.js, so the app's tests can check the extension's rules. */
export interface ExtensionState { blocking: boolean; until: number | null; title: string; sites: string[]; appUrl: string }
export const RULE_ID: number;
export function isBlocking(state: ExtensionState | null | undefined, now: number): boolean;
export function rulesFor(state: ExtensionState | null | undefined, now: number, blockedUrl: string): Array<{
  id: number; priority: number;
  action: { type: 'redirect'; redirect: { regexSubstitution: string } };
  condition: { regexFilter: string; requestDomains: string[]; resourceTypes: string[] };
}>;
export function onSite(url: string, sites: string[]): boolean;
