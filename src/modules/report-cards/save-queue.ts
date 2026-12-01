export class KeyedSerialQueue {
  private readonly pending = new Map<string, Promise<void>>();

  run(key: string, operation: () => Promise<void>): Promise<void> {
    const previous = this.pending.get(key) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(operation);
    this.pending.set(key, current);
    const cleanup = () => {
      if (this.pending.get(key) === current) this.pending.delete(key);
    };
    void current.then(cleanup, cleanup);
    return current;
  }
}
