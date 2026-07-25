import { parseResponseHeaders } from "@/platform/http"

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException("Aborted", "AbortError")
}

export async function gmFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init)
  if (request.signal.aborted) throw abortError(request.signal)

  const method = request.method.toUpperCase() as "GET" | "POST" | "PUT" | "DELETE" | "HEAD"
  const body = method === "GET" || method === "HEAD" ? undefined : await request.text()
  const headers: Record<string, string> = {}
  request.headers.forEach((value, key) => {
    headers[key] = value
  })

  return await new Promise<Response>((resolve, reject) => {
    let settled = false
    let abortRequest = () => {}
    const abort = () => abortRequest()
    const settle = (callback: () => void) => {
      if (settled) return
      settled = true
      request.signal.removeEventListener("abort", abort)
      callback()
    }

    const handle = GM.xmlHttpRequest({
      method,
      url: request.url,
      headers,
      data: body,
      timeout: 120_000,
      onload(response) {
        settle(() => resolve(new Response(response.responseText, {
          status: response.status,
          statusText: response.statusText,
          headers: parseResponseHeaders(response.responseHeaders ?? ""),
        })))
      },
      onerror(response) {
        settle(() => reject(new TypeError(response.error || "网络请求失败")))
      },
      ontimeout() {
        settle(() => reject(new TypeError("翻译请求超时")))
      },
      onabort() {
        settle(() => reject(abortError(request.signal)))
      },
    })

    abortRequest = () => handle.abort()
    request.signal.addEventListener("abort", abort, { once: true })
  })
}
