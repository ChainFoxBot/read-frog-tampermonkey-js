import { RequestQueue } from "@/translation/request-queue"

describe("translation request queue", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("retries AI SDK rate-limit errors using Retry-After", async () => {
    vi.useFakeTimers()
    const queue = new RequestQueue({ rate: 100, capacity: 1 })
    const execute = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce({
        statusCode: 429,
        responseHeaders: { "Retry-After": "0.05" },
        isRetryable: true,
      })
      .mockResolvedValueOnce("ok")

    const result = queue.enqueue("request", execute)
    await vi.advanceTimersByTimeAsync(50)

    await expect(result).resolves.toBe("ok")
    expect(execute).toHaveBeenCalledTimes(2)
  })
})
