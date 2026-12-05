/** Generatore di identificativi (UUID v7 in produzione, sequenziali nei test). */
export interface IdGenerator {
  next(): string;
}
