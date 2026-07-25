export function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export async function readTextFile(file: File): Promise<string> {
  if (file.size > 1_000_000) throw new Error("配置文件不能超过 1 MB")
  return await file.text()
}
