import type { RawData } from "ws";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export class WritableAsyncIterator<T> implements AsyncIterableIterator<T> {
  private queue: T[] = [];
  private waiting: Array<(result: IteratorResult<T>) => void> = [];

  private closed = false;

  get isClosed() {
    return this.closed;
  }

  write(value: T): boolean {
    if (this.closed) {
      return false;
    }

    const resolver = this.waiting.shift();

    if (resolver) {
      resolver({
        value,
        done: false,
      });

      return true;
    }

    this.queue.push(value);

    return true;
  }

  next(): Promise<IteratorResult<T>> {
    const value = this.queue.shift();

    if (value !== undefined) {
      return Promise.resolve({
        value,
        done: false,
      });
    }

    if (this.closed) {
      return Promise.resolve({
        value: undefined,
        done: true,
      });
    }

    return new Promise((resolve) => {
      this.waiting.push(resolve);
    });
  }

  end(): void {
    if (this.closed) return;

    this.closed = true;

    while (this.waiting.length) {
      this.waiting.shift()?.({
        value: undefined,
        done: true,
      });
    }
  }

  [Symbol.asyncIterator]() {
    return this;
  }
}

export function rawDataToArrayBuffer(data: RawData): ArrayBuffer {
  if (data instanceof ArrayBuffer) {
    return data;
  }

  if (Array.isArray(data)) {
    const buffer = Buffer.concat(data);

    return buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    );
  }

  return data.buffer.slice(
    data.byteOffset,
    data.byteOffset + data.byteLength,
  ) as ArrayBuffer;
}

export async function* tapGenerator<T>(
  stream: AsyncIterable<T>,
  callback: (event: T) => void,
): AsyncIterable<T> {
  for await (const event of stream) {
    callback(event);

    yield event;
  }
}
