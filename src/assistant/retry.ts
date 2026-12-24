// A real model client throws this for a rate limit or an overloaded provider (HTTP 429 or 529).
export class RateLimitError extends Error {
  constructor(message = "The model is rate limited.") {
    super(message);
    this.name = "RateLimitError";
  }
}

export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`The model call took longer than ${ms} ms.`);
    this.name = "TimeoutError";
  }
}

export class RetriesExhaustedError extends Error {
  constructor(cause: unknown) {
    super("The model call failed after every retry.", { cause });
    this.name = "RetriesExhaustedError";
  }
}

const TIMEOUT_MS = 10_000;
const RETRIES = 3;
const FIRST_WAIT_MS = 1_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// One call with a timeout: past it, the call is aborted and a TimeoutError is thrown.
async function withTimeout<T>(call: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(ms));
    }, ms);
  });
  try {
    return await Promise.race([call(controller.signal), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Retries only timeouts and rate limits, up to 3 times, waiting 1 s, 2 s, then 4 s. Any other error is thrown
 * straight away. Running out of retries throws RetriesExhaustedError.
 */
export async function callWithRetries<T>(call: (signal: AbortSignal) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await withTimeout(call, TIMEOUT_MS);
    } catch (error) {
      const retryable = error instanceof TimeoutError || error instanceof RateLimitError;
      if (!retryable) throw error;
      if (attempt === RETRIES) throw new RetriesExhaustedError(error);
      await wait(FIRST_WAIT_MS * 2 ** attempt);
    }
  }
}
