/**
 * Keeps the "not formatted" status messages of several documents apart, so
 * that formatting one of them (e.g. during "Save All") doesn't clear the
 * message of another. Independent of the VSCode API: the caller supplies how
 * a message is shown.
 */
export interface Disposable {
  dispose(): unknown;
}

export class RefusalMessages implements Disposable {
  /** Takes down the message of a document that currently has one, by key. */
  private readonly active = new Map<string, () => void>();

  constructor(
    private readonly show: (message: string) => Disposable,
    private readonly durationMs: number
  ) {}

  /**
   * Record the outcome of formatting the document `key`: show `message`, or
   * just clear the document's previous one when it is `undefined`.
   */
  update(key: string, message: string | undefined): void {
    this.active.get(key)?.();
    if (message === undefined) return;
    const shown = this.show(message);
    const clear = (): void => {
      clearTimeout(timer);
      shown.dispose();
      this.active.delete(key);
    };
    const timer = setTimeout(clear, this.durationMs);
    this.active.set(key, clear);
  }

  dispose(): void {
    for (const clear of [...this.active.values()]) clear();
  }
}
