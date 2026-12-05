import { ValidationError } from '../../../shared/kernel/index.js';

export interface AliasRoute {
  deploymentId: string;
  /** Ordine di fallback: priorità più bassa = provato per primo. */
  priority: number;
}

export interface ModelAliasProps {
  id: string;
  orgId: string;
  alias: string;
  routes: AliasRoute[];
}

const ALIAS_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/;

/** Nome logico di un modello (es. "smart") che il gateway traduce in deployment reali. */
export class ModelAlias {
  private constructor(private props: ModelAliasProps) {}

  static create(props: ModelAliasProps): ModelAlias {
    if (!ALIAS_PATTERN.test(props.alias)) {
      throw new ValidationError('Alias non valido', [
        { path: 'alias', message: 'minuscole, cifre, ".", "_" o "-", massimo 64 caratteri' },
      ]);
    }
    const alias = new ModelAlias({ ...props, routes: [] });
    alias.setRoutes(props.routes);
    return alias;
  }

  static restore(props: ModelAliasProps): ModelAlias {
    return new ModelAlias({ ...props, routes: [...props.routes] });
  }

  get id(): string {
    return this.props.id;
  }
  get orgId(): string {
    return this.props.orgId;
  }
  get alias(): string {
    return this.props.alias;
  }

  /** Le rotte ordinate per priorità. */
  get routes(): readonly AliasRoute[] {
    return [...this.props.routes].sort((a, b) => a.priority - b.priority);
  }

  setRoutes(routes: AliasRoute[]): void {
    if (routes.length === 0) {
      throw new ValidationError('Un alias deve avere almeno una rotta', [
        { path: 'routes', message: 'almeno una' },
      ]);
    }
    const deployments = new Set(routes.map((r) => r.deploymentId));
    const priorities = new Set(routes.map((r) => r.priority));
    if (deployments.size !== routes.length || priorities.size !== routes.length) {
      throw new ValidationError('Deployment e priorità devono essere unici', [
        { path: 'routes', message: 'deployment o priorità duplicati' },
      ]);
    }
    this.props.routes = [...routes];
  }

  toSnapshot(): ModelAliasProps {
    return { ...this.props, routes: this.routes.map((r) => ({ ...r })) };
  }
}
