type ChatMessage = { role: "system" | "user" | "assistant"; content: string }

type Provider = { name: string; apiKey: string; baseUrl: string; model: string }

export function getAiProvidersForStreaming(): Provider[] {
  const providers: Provider[] = []
  const primaryKey = process.env.AI_PRIMARY_API_KEY || process.env.OPENAI_API_KEY || process.env.AI_GATEWAY_API_KEY
  const primaryBaseUrl = process.env.AI_PRIMARY_BASE_URL || process.env.OPENAI_BASE_URL || "https://1xai.ir/v1"
  const primaryModel = process.env.AI_PRIMARY_MODEL || process.env.OPENAI_MODEL || "gpt-5-mini"
  if (primaryKey) providers.push({ name: "primary", apiKey: primaryKey, baseUrl: primaryBaseUrl, model: primaryModel })
  const fallbackKey = process.env.AI_FALLBACK_API_KEY
  const fallbackBaseUrl = process.env.AI_FALLBACK_BASE_URL
  const fallbackModel = process.env.AI_FALLBACK_MODEL || "gpt-4o-mini"
  if (fallbackKey && fallbackBaseUrl) providers.push({ name: "fallback", apiKey: fallbackKey, baseUrl: fallbackBaseUrl, model: fallbackModel })
  const groqKey = process.env.GROQ_API_KEY
  const groqModel = process.env.GROQ_MODEL || "openai/gpt-oss-120b"
  if (groqKey) providers.push({ name: "groq", apiKey: groqKey, baseUrl: "https://api.groq.com/openai/v1", model: groqModel })
  return providers
}

const REQUEST_TIMEOUT_MS = 30000
const MAX_ATTEMPTS = 2

function completionOptions(model: string, conservative = false) {
  if (/^gpt-5(?:-|$)/i.test(model)) {
    return conservative
      ? { max_completion_tokens: 800 }
      : { max_completion_tokens: 800, reasoning_effort: "minimal" }
  }
  return { max_tokens: 500 }
}

function extractContent(data: any) {
  const content = data?.choices?.[0]?.message?.content
  if (typeof content === "string" && content.trim()) return content.trim()
  if (Array.isArray(content)) {
    const text = content.map((item: any) => typeof item === "string" ? item : item?.text).filter((x: unknown): x is string => typeof x === "string").join("").trim()
    if (text) return text
  }
  return [data?.choices?.[0]?.text, data?.output_text, data?.output?.[0]?.content?.[0]?.text]
    .find((x: unknown) => typeof x === "string" && x.trim())?.trim() || ""
}

async function nonStreamingFallback(provider: Provider, messages: ChatMessage[], signal: AbortSignal, conservative = false) {
  const response = await fetch(`${provider.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${provider.apiKey}`, accept: "application/json" },
    body: JSON.stringify({ model: provider.model, messages, stream: false, ...completionOptions(provider.model, conservative) }),
    cache: "no-store", signal,
  })
  const raw = await response.text()
  let data: any = null
  try { data = raw ? JSON.parse(raw) : null } catch {}
  if (!response.ok) throw new Error(`${provider.name} non-stream returned ${response.status}${data?.error?.message ? `: ${data.error.message}` : ""}`)
  const content = extractContent(data)
  if (!content) throw new Error(`${provider.name} empty non-stream response${data?.choices?.[0]?.finish_reason ? ` finish_reason=${data.choices[0].finish_reason}` : ""}`)
  return content
}

export async function streamAiResponse(messages: ChatMessage[], onChunk: (text: string) => void) {
  const providers = getAiProvidersForStreaming()
  if (!providers.length) throw new Error("AI_PROVIDER_NOT_CONFIGURED")
  let lastError: unknown = null

  for (const provider of providers) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
      let emitted = false
      try {
        const conservative = attempt > 1
        const response = await fetch(`${provider.baseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${provider.apiKey}`, accept: "text/event-stream" },
          body: JSON.stringify({ model: provider.model, messages, stream: true, ...completionOptions(provider.model, conservative) }),
          cache: "no-store", signal: controller.signal,
        })
        if (!response.ok || !response.body) {
          const raw = await response.text().catch(() => "")
          let data: any = null
          try { data = raw ? JSON.parse(raw) : null } catch {}
          lastError = new Error(`${provider.name} provider returned ${response.status}${data?.error?.message ? `: ${data.error.message}` : ""}`)
          const retryable = [408,409,429].includes(response.status) || response.status >= 500
          if (retryable && attempt < MAX_ATTEMPTS) continue
          break
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = "", fullContent = ""
        const consume = (text: string) => {
          buffer += text
          const lines = buffer.split("\n")
          buffer = lines.pop() || ""
          for (const rawLine of lines) {
            const line = rawLine.trim()
            if (!line.startsWith("data:")) continue
            const payload = line.slice(5).trim()
            if (payload === "[DONE]") continue
            try {
              const data = JSON.parse(payload)
              const delta = data?.choices?.[0]?.delta?.content
              if (typeof delta === "string" && delta) {
                emitted = true; fullContent += delta; onChunk(delta)
              }
            } catch {}
          }
        }
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          consume(decoder.decode(value, { stream: true }))
        }
        consume(decoder.decode())

        if (fullContent.trim()) return { content: fullContent.trim(), model: provider.model, provider: provider.name }

        try {
          const recovered = await nonStreamingFallback(provider, messages, controller.signal, conservative)
          onChunk(recovered)
          return { content: recovered, model: provider.model, provider: provider.name }
        } catch (fallbackError) {
          lastError = fallbackError
          if (attempt < MAX_ATTEMPTS && !emitted) continue
          break
        }
      } catch (error) {
        lastError = error
        if (attempt < MAX_ATTEMPTS && !emitted) continue
        break
      } finally { clearTimeout(timeout) }
    }
  }
  throw lastError || new Error("AI_PROVIDER_FAILED")
}

export async function generateAiResponse(messages: ChatMessage[]) {
  return streamAiResponse(messages, () => {})
}