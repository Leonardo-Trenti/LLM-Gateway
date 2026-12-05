import { ValidationError } from '../../../shared/kernel/index.js';

export interface DeploymentProps {
  id: string;
  providerId: string;
  /** Nome del modello presso il provider (es. "gpt-4o-mini", "llama3.2"). */
  providerModel: string;
  /** Prezzi in micro-dollari per milione di token (ADR 0004). */
  inputPriceMicrosPerMtok: bigint;
  outputPriceMicrosPerMtok: bigint;
  contextWindow: number;
  enabled: boolean;
}

/** Un modello specifico presso un provider specifico, con i suoi prezzi. */
export class Deployment {
  private constructor(private props: DeploymentProps) {}

  static create(props: DeploymentProps): Deployment {
    const d = new Deployment({ ...props });
    d.validate();
    return d;
  }

  static restore(props: DeploymentProps): Deployment {
    return new Deployment({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get providerId(): string {
    return this.props.providerId;
  }
  get providerModel(): string {
    return this.props.providerModel;
  }
  get enabled(): boolean {
    return this.props.enabled;
  }

  update(changes: Partial<Omit<DeploymentProps, 'id' | 'providerId'>>): void {
    this.props = { ...this.props, ...changes };
    this.validate();
  }

  /**
   * Costo di una richiesta in micro-dollari, arrotondato per eccesso:
   * meglio sovrastimare di un micro-dollaro che regalare token.
   */
  costMicros(inputTokens: number, outputTokens: number): bigint {
    const total =
      BigInt(inputTokens) * this.props.inputPriceMicrosPerMtok +
      BigInt(outputTokens) * this.props.outputPriceMicrosPerMtok;
    return (total + 999_999n) / 1_000_000n;
  }

  private validate(): void {
    const issues = [];
    if (!this.props.providerModel.trim())
      issues.push({ path: 'provider_model', message: 'obbligatorio' });
    if (this.props.inputPriceMicrosPerMtok < 0n)
      issues.push({ path: 'input_price_micros_per_mtok', message: '>= 0' });
    if (this.props.outputPriceMicrosPerMtok < 0n)
      issues.push({ path: 'output_price_micros_per_mtok', message: '>= 0' });
    if (!Number.isInteger(this.props.contextWindow) || this.props.contextWindow <= 0) {
      issues.push({ path: 'context_window', message: 'intero positivo' });
    }
    if (issues.length > 0) throw new ValidationError('Deployment non valido', issues);
  }

  toSnapshot(): DeploymentProps {
    return { ...this.props };
  }
}
