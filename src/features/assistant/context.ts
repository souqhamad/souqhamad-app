import type { UIMessage } from "ai";

export function selectAssistantContext(messages: UIMessage[]) {
  const result: UIMessage[] = [];
  let count = 0;
  for (const message of [...messages].reverse()) {
    if (message.role !== "user" && message.role !== "assistant") continue;
    const parts = message.parts.filter(part => part.type === "text");
    if (!parts.length) continue;
    const size = parts.reduce((sum, part) => sum + part.text.length, 0);
    if (result.length >= 40 || (result.length && count + size > 24_000)) break;
    count += size;
    result.unshift({ id: message.id, role: message.role, parts });
  }
  while (result.length && result[0].role !== "user") result.shift();
  return result;
}
