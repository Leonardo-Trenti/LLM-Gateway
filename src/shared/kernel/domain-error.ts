/**
 * Base degli errori di dominio. Non conosce HTTP: la traduzione in risposte
 * avviene in un unico exception filter nel livello interface.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
