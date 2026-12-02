import { createRequestQueue } from './requestQueue';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createRequestQueue', () => {
  it('starts four tasks a second', async () => {
    const run = createRequestQueue();
    const started: number[] = [];
    const tasks = Array.from({ length: 10 }, (_, index) =>
      run(() => {
        started.push(index);
        return Promise.resolve(index);
      }),
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toEqual([0, 1, 2, 3]);
    await vi.advanceTimersByTimeAsync(999);
    expect(started).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(started).toHaveLength(8);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await Promise.all(tasks)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('keeps at most eight open', async () => {
    const run = createRequestQueue({ perWindow: 100 });
    const release: (() => void)[] = [];
    let started = 0;
    const tasks = Array.from({ length: 9 }, () =>
      run(
        () =>
          new Promise<void>((resolve) => {
            started += 1;
            release.push(resolve);
          }),
      ),
    );
    await vi.advanceTimersByTimeAsync(5000);
    expect(started).toBe(8);
    release[0]!();
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toBe(9);
    release.forEach((done) => done());
    await Promise.all(tasks);
  });

  it('keeps going after a task fails', async () => {
    const run = createRequestQueue({ maxOpen: 1 });
    const failed = run(() => Promise.reject(new Error('boom')));
    const next = run(() => Promise.resolve('ok'));
    await expect(failed).rejects.toThrow('boom');
    await vi.advanceTimersByTimeAsync(0);
    await expect(next).resolves.toBe('ok');
  });

  it('also catches a task that throws before returning a promise', async () => {
    const run = createRequestQueue();
    await expect(
      run(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
  });
});
