import { parsePrompts, serializePrompts } from "@/providers/prompt-files"

describe("prompt file format", () => {
  it("exports prompts without internal ids", () => {
    const json = serializePrompts([{
      id: "internal-id",
      name: "My prompt",
      systemPrompt: "System",
      prompt: "{{input}}",
    }])

    expect(JSON.parse(json)).toEqual([{
      name: "My prompt",
      systemPrompt: "System",
      prompt: "{{input}}",
    }])
  })

  it("imports prompts with fresh ids", () => {
    const prompts = parsePrompts(JSON.stringify([{
      id: "foreign-id",
      name: "Imported",
      systemPrompt: "System",
      prompt: "{{input}}",
    }]))

    expect(prompts).toHaveLength(1)
    expect(prompts[0]?.id).not.toBe("foreign-id")
    expect(prompts[0]?.name).toBe("Imported")
  })

  it("accepts legacy prompt files without a system prompt", () => {
    const prompts = parsePrompts(JSON.stringify([{
      name: "Legacy",
      prompt: "{{input}}",
    }]))

    expect(prompts[0]?.systemPrompt).toBe("")
  })

  it("rejects malformed prompt files", () => {
    expect(() => parsePrompts("{}"))
      .toThrow("提示词文件格式无效")
  })
})
