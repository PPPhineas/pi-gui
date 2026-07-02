export default function (pi: {
  registerProvider: (
    name: string,
    config: {
      name?: string;
      baseUrl: string;
      apiKey: string;
      api: string;
      models: Array<{
        id: string;
        name: string;
        reasoning: boolean;
        input: string[];
        cost: { input: number; output: number; cacheRead: number; cacheWrite: number };
        contextWindow: number;
        maxTokens: number;
        compat?: Record<string, unknown>;
      }>;
    },
  ) => void;
}) {
  pi.registerProvider("ds4-flash", {
    name: "DS4 Flash",
    baseUrl: "http://192.168.20.248:38080/xinfer/v1",
    apiKey: "$DS4_FLASH_API_KEY",
    api: "openai-completions",
    models: [
      {
        id: "deepseek-v4-flash",
        name: "DeepSeek V4 Flash (院内)",
        reasoning: true,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 1000000,
        maxTokens: 384000,
        compat: {
          requiresReasoningContentOnAssistantMessages: true,
          thinkingFormat: "deepseek",
        },
      },
    ],
  });
}
