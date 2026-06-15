import { Groq } from "groq-sdk";
import { tavily } from "@tavily/core";
import { marked } from "marked";
import TerminalRenderer from "marked-terminal";

marked.setOptions({
  renderer: new TerminalRenderer() as any,
});

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const tvly = tavily({ apiKey: process.env.TAVILY_API_KEY });

export async function main() {
  const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [];

  messages.push({
    role: "system",
    content: `
          You are a helpful AI assistant. Respond to the user question and use tools if needed to answer the query.
          You have access to following tools:
          1. web_search({query} : {query : string} // Search the latest information and realtime data on the internet.
          `,
  });

  while (true) {
    const input = prompt("User: ");

    if (input === "bye") {
      console.log("Closing...");
      break;
    }

    messages.push({
      role: "user",
      content: input || "",
    });

    while (true) {
      let response = await groq.chat.completions.create({
        model: "openai/gpt-oss-20b",
        messages,
        tools: [
          {
            type: "function",
            function: {
              name: "web_search",
              description:
                "Search the latest information and realtime data on the internet.",
              parameters: {
                type: "object",
                properties: {
                  query: {
                    type: "string",
                    description: "The search query to perform search on.",
                  },
                },
                required: ["query"],
                additionalProperties: false,
              },
              strict: true,
            },
          },
        ],
        tool_choice: "auto",

      });

      const toolCalls = response.choices[0]?.message.tool_calls;

      if (!toolCalls) {
        let reply = response.choices[0]?.message?.content || "";
        messages.push({
          role: "assistant",
          content: reply,
        });
        console.log(marked.parse(`Assistant: ${reply}`));
        break;
      }

      messages.push({
        role: "assistant",
        tool_calls: toolCalls,
      });

      for (const tool of toolCalls) {
        const toolName = tool.function.name;
        const toolArgs = tool.function.arguments;

        if (toolName === "web_search") {
          const toolResult = await webSearch(JSON.parse(toolArgs));

          messages.push({
            role: "tool",
            tool_call_id: tool.id,
            content: toolResult,
          });
        }
      }
    }
  }
}

main();

async function webSearch({ query }: { query: string }) {
  const searchResult = await tvly.search(query);
  return searchResult.results.map((r) => r.content).join("\n\n");
}
