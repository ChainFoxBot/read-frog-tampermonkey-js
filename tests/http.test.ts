import { gmFetch } from "@/platform/gm-fetch"
import { parseResponseHeaders, request } from "@/platform/http"

describe("GM HTTP adapter", () => {
  it("normalizes response header names", () => {
    expect(parseResponseHeaders("Content-Type: application/json\r\nRetry-After: 5\r\n")).toEqual({
      "content-type": "application/json",
      "retry-after": "5",
    })
  })

  it("bridges fetch requests and responses through GM", async () => {
    const xmlHttpRequest = vi.fn((options: Tampermonkey.Request<unknown>) => {
      const response: Tampermonkey.Response<unknown> = {
        status: 200,
        statusText: "OK",
        responseHeaders: "Content-Type: application/json\r\n",
        responseText: '{"ok":true}',
        finalUrl: "https://api.example.com/v1/chat/completions",
        context: undefined,
        readyState: 4,
        response: undefined,
        responseXML: null,
      }
      options.onload?.call(response, response)
      return { abort: vi.fn() }
    })
    vi.stubGlobal("GM", { xmlHttpRequest })

    const response = await gmFetch("https://api.example.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer test-key" },
      body: '{"model":"test"}',
    })

    expect(await response.json()).toEqual({ ok: true })
    expect(xmlHttpRequest).toHaveBeenCalledWith(expect.objectContaining({
      method: "POST",
      url: "https://api.example.com/v1/chat/completions",
      data: '{"model":"test"}',
    }))
  })

  it("does not expose provider response bodies in HTTP errors", async () => {
    const xmlHttpRequest = vi.fn((options: Tampermonkey.Request<unknown>) => {
      const response = {
        status: 401,
        statusText: "Unauthorized",
        responseHeaders: "Content-Type: application/json\r\n",
        responseText: '{"debug":"sensitive provider diagnostic"}',
        finalUrl: "https://api.example.com/v1/chat/completions",
        context: undefined,
        readyState: 4,
        response: undefined,
        responseXML: null,
      } as Tampermonkey.Response<unknown>
      options.onload?.call(response, response)
      return { abort: vi.fn() }
    })
    vi.stubGlobal("GM", { xmlHttpRequest })

    await expect(request({ url: "https://api.example.com/v1/chat/completions" }))
      .rejects.toThrow("HTTP 401 Unauthorized")
    await expect(request({ url: "https://api.example.com/v1/chat/completions" }))
      .rejects.not.toThrow("sensitive provider diagnostic")
  })

  it("aborts GM requests through AbortSignal", () => {
    const abort = vi.fn()
    const controller = new AbortController()
    vi.stubGlobal("GM", {
      xmlHttpRequest: vi.fn(() => ({ abort })),
    })

    const pending = request({ url: "https://example.com", signal: controller.signal })
    controller.abort()

    expect(abort).toHaveBeenCalledOnce()
    void pending.catch(() => undefined)
  })

  it("aborts GM fetch requests through AbortSignal", () => {
    const abort = vi.fn()
    const controller = new AbortController()
    vi.stubGlobal("GM", {
      xmlHttpRequest: vi.fn(() => ({ abort })),
    })

    const pending = gmFetch("https://example.com", { signal: controller.signal })
    controller.abort()

    expect(abort).toHaveBeenCalledOnce()
    void pending.catch(() => undefined)
  })
})
