import { scheduleCaptureCleanup } from './scheduleCleanup';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('cleans at once and then every hour, until stopped', async () => {
  const run = vi.fn(async () => 0);
  const log = vi.fn();
  const stop = scheduleCaptureCleanup(run, undefined, log);
  expect(run).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(59 * 60_000);
  expect(run).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(run).toHaveBeenCalledTimes(2);
  stop();
  await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
  expect(run).toHaveBeenCalledTimes(2);
  expect(log).not.toHaveBeenCalled();
});

it('says how many it removed, and goes on after a failure without showing its message', async () => {
  const run = vi
    .fn<() => Promise<number>>()
    .mockRejectedValueOnce(new Error('private address'))
    .mockResolvedValue(2);
  const log = vi.fn();
  const stop = scheduleCaptureCleanup(run, 1000, log);
  await vi.advanceTimersByTimeAsync(1000);
  expect(log.mock.calls).toEqual([
    ['The clean-up of screenshots failed (Error)'],
    ['Removed 2 screenshots nobody uses'],
  ]);
  stop();
});
