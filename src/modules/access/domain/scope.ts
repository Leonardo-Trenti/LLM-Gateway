export const SCOPES = ['inference', 'admin'] as const;
export type Scope = (typeof SCOPES)[number];
