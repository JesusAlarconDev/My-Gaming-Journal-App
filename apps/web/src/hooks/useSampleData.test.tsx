import { act, renderHook, waitFor } from '@testing-library/react';
import { services } from '@/services';
import { useSampleData } from './useSampleData';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useSampleData', () => {
  it('assumes changes are kept until the service says they are not', async () => {
    vi.spyOn(services.sandbox, 'getStatus').mockResolvedValueOnce({ persistent: false });
    const { result } = renderHook(() => useSampleData());
    expect(result.current.persistent).toBe(true);
    await waitFor(() => expect(result.current.persistent).toBe(false));
  });

  it('stays persistent when the service says so', async () => {
    const spy = vi.spyOn(services.sandbox, 'getStatus').mockResolvedValueOnce({ persistent: true });
    const { result } = renderHook(() => useSampleData());
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(result.current.persistent).toBe(true);
  });

  it('stays quiet when the status cannot be read', async () => {
    const spy = vi.spyOn(services.sandbox, 'getStatus').mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useSampleData());
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(result.current.persistent).toBe(true);
  });

  it('asks the service again on refresh', async () => {
    const spy = vi
      .spyOn(services.sandbox, 'getStatus')
      .mockResolvedValueOnce({ persistent: true })
      .mockResolvedValueOnce({ persistent: false });
    const { result } = renderHook(() => useSampleData());
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.refresh();
    });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(result.current.persistent).toBe(false);
  });

  it('does not fail when a refresh fails', async () => {
    vi.spyOn(services.sandbox, 'getStatus')
      .mockResolvedValueOnce({ persistent: true })
      .mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useSampleData());
    await waitFor(() => expect(result.current.persistent).toBe(true));
    await act(async () => {
      await expect(result.current.refresh()).resolves.toBeUndefined();
    });
  });

  it('restores the sample data and then asks for the status again', async () => {
    const order: string[] = [];
    vi.spyOn(services.sandbox, 'resetSampleData').mockImplementationOnce(async () => {
      order.push('reset');
    });
    const status = vi.spyOn(services.sandbox, 'getStatus').mockImplementation(async () => {
      order.push('status');
      return { persistent: true };
    });
    const { result } = renderHook(() => useSampleData());
    await waitFor(() => expect(status).toHaveBeenCalledTimes(1));

    await act(async () => {
      await result.current.reset();
    });
    expect(order).toEqual(['status', 'reset', 'status']);
  });

  it('rejects when the service cannot restore the data', async () => {
    vi.spyOn(services.sandbox, 'getStatus').mockResolvedValue({ persistent: true });
    vi.spyOn(services.sandbox, 'resetSampleData').mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useSampleData());
    await waitFor(() => expect(result.current.persistent).toBe(true));
    await act(async () => {
      await expect(result.current.reset()).rejects.toThrow('boom');
    });
  });
});
