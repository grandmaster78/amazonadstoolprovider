import {
  BedrockRuntimeClient,
  ConverseStreamCommand,
  type Message,
  type ContentBlock,
  type ToolConfiguration,
  type Tool,
  type ToolResultContentBlock,
} from "@aws-sdk/client-bedrock-runtime";
import { getConfig } from "@/lib/config";
import { getDemoCampaigns } from "@/lib/demo-data";
import type { ChatMessage } from "@/types";

/**
 * Streaming chat service powered by AWS Bedrock (Claude 3.5 Sonnet).
 *
 * Flow:
 *   1. Try Bedrock with MCP tool definitions (campaign query, metrics, etc.)
 *   2. If MCP tool execution fails, fall back to direct Bedrock with demo context
 *   3. If Bedrock itself fails, yield an error event
 *   4. Always yield a done event at the end
 *
 * Requirements: 5.4, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12
 */

// ============================================================
// Types
// ============================================================

export type ChatChunk =
  | { type: "text"; text: string }
  | { type: "error"; error: string }
  | { type: "done" };

// ============================================================
// Constants
// ============================================================

const MODEL_ID = "anthropic.claude-3-5-sonnet-20241022-v2:0";

const SYSTEM_PROMPT = `You are an expert Amazon Advertising optimization assistant. You help advertisers analyze their Sponsored Products campaigns and provide actionable recommendations to improve performance.

Your expertise includes:
- Budget optimization: identifying underspending or overspending campaigns
- Bid strategy: recommending bid adjustments based on ACOS, ROAS, CTR, and CPC
- Campaign structure: suggesting keyword match type strategies (exact, phrase, broad, auto)
- Performance analysis: interpreting metrics like ACOS, ROAS, CTR, CPC, impressions, and clicks
- Identifying underperforming campaigns that should be paused or restructured
- Spotting high-performing campaigns that deserve increased budgets

When providing recommendations:
- Be specific and reference campaign names and metrics
- Explain the reasoning behind each recommendation
- Prioritize actions by potential impact
- Use industry benchmarks when relevant (e.g., good ACOS is typically 15-25%)
- Consider the campaign state (enabled, paused, archived) in your analysis

Keep responses concise and actionable. Use bullet points for lists of recommendations.`;

// ============================================================
// MCP Tool Definitions for Bedrock
// ============================================================

const MCP_TOOLS: Tool[] = [
  {
    toolSpec: {
      name: "query_campaigns",
      description:
        "Query Amazon Advertising campaigns for a specific profile/account. Returns campaign details including name, state, budget, and performance metrics.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            profileId: {
              type: "string",
              description: "The Amazon Advertising profile/account ID",
            },
          },
          required: ["profileId"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "get_campaign_metrics",
      description:
        "Get detailed performance metrics for a specific campaign including spend, impressions, clicks, ACOS, ROAS, CTR, and CPC.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            profileId: {
              type: "string",
              description: "The Amazon Advertising profile/account ID",
            },
            campaignId: {
              type: "string",
              description: "The campaign ID to get metrics for",
            },
          },
          required: ["profileId", "campaignId"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "get_optimization_suggestions",
      description:
        "Get AI-powered optimization suggestions for campaigns in a specific account based on current performance data.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            profileId: {
              type: "string",
              description: "The Amazon Advertising profile/account ID",
            },
          },
          required: ["profileId"],
        },
      },
    },
  },
];

const TOOL_CONFIG: ToolConfiguration = {
  tools: MCP_TOOLS,
};

// ============================================================
// ChatService
// ============================================================

export class ChatService {
  private client: BedrockRuntimeClient;

  constructor() {
    const config = getConfig();
    this.client = new BedrockRuntimeClient({
      region: config.AWS_REGION,
      credentials: {
        accessKeyId: config.AWS_ACCESS_KEY_ID,
        secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
      },
    });
  }

  /**
   * Stream a chat response as an async generator of ChatChunk events.
   * Tries MCP-enabled Bedrock first, falls back to direct Bedrock with demo context.
   */
  async *streamChat(
    accessToken: string,
    message: string,
    history: ChatMessage[],
    accountId?: string,
    accountName?: string
  ): AsyncGenerator<ChatChunk> {
    try {
      // Try MCP-enabled Bedrock with tool calling
      yield* this.callBedrockWithTools(
        accessToken,
        message,
        history,
        accountId,
        accountName
      );
    } catch (mcpError) {
      console.error("[ChatService] MCP-enabled Bedrock failed:", mcpError);

      // Fall back to direct Bedrock with demo context
      try {
        yield* this.fallbackToDirectBedrock(
          message,
          history,
          accountId,
          accountName
        );
      } catch (bedrockError) {
        console.error("[ChatService] Direct Bedrock also failed:", bedrockError);
        const errorMessage =
          bedrockError instanceof Error
            ? bedrockError.message
            : "Failed to generate response";
        yield { type: "error", error: errorMessage };
      }
    }

    // Always yield done
    yield { type: "done" };
  }

  // -----------------------------------------------------------
  // Private: MCP-enabled Bedrock with tool calling
  // -----------------------------------------------------------

  private async *callBedrockWithTools(
    accessToken: string,
    message: string,
    history: ChatMessage[],
    accountId?: string,
    accountName?: string
  ): AsyncGenerator<ChatChunk> {
    const messages = this.buildMessages(history, message);
    const systemPrompt = this.buildSystemPrompt(accountId, accountName);

    const command = new ConverseStreamCommand({
      modelId: MODEL_ID,
      system: [{ text: systemPrompt }],
      messages,
      toolConfig: TOOL_CONFIG,
      inferenceConfig: {
        maxTokens: 4096,
        temperature: 0.7,
      },
    });

    const response = await this.client.send(command);

    if (!response.stream) {
      throw new Error("No stream in Bedrock response");
    }

    // Accumulate tool use blocks across stream events
    let currentToolUseId: string | undefined;
    let currentToolName: string | undefined;
    let toolInputJson = "";
    let stopReason: string | undefined;

    for await (const event of response.stream) {
      if (event.contentBlockDelta) {
        const delta = event.contentBlockDelta.delta;
        if (delta?.text) {
          yield { type: "text", text: delta.text };
        }
        if (delta?.toolUse?.input) {
          toolInputJson += delta.toolUse.input;
        }
      }

      if (event.contentBlockStart) {
        const start = event.contentBlockStart.start;
        if (start?.toolUse) {
          currentToolUseId = start.toolUse.toolUseId;
          currentToolName = start.toolUse.name;
          toolInputJson = "";
        }
      }

      if (event.messageStop) {
        stopReason = event.messageStop.stopReason;
      }
    }

    // If the model requested a tool call, execute it and continue
    if (stopReason === "tool_use" && currentToolUseId && currentToolName) {
      let toolInput: Record<string, string> = {};
      try {
        toolInput = JSON.parse(toolInputJson || "{}");
      } catch {
        toolInput = {};
      }

      const toolResult = await this.executeMCPTool(
        accessToken,
        currentToolName,
        toolInput,
        accountId
      );

      // Build the continuation messages with tool result
      const assistantContent: ContentBlock[] = [
        {
          toolUse: {
            toolUseId: currentToolUseId,
            name: currentToolName,
            input: toolInput,
          },
        },
      ];

      const toolResultContent: ToolResultContentBlock[] = [
        { text: JSON.stringify(toolResult) },
      ];

      const continuationMessages: Message[] = [
        ...messages,
        { role: "assistant", content: assistantContent },
        {
          role: "user",
          content: [
            {
              toolResult: {
                toolUseId: currentToolUseId,
                content: toolResultContent,
              },
            },
          ],
        },
      ];

      // Stream the continuation response
      const continuationCommand = new ConverseStreamCommand({
        modelId: MODEL_ID,
        system: [{ text: systemPrompt }],
        messages: continuationMessages,
        toolConfig: TOOL_CONFIG,
        inferenceConfig: {
          maxTokens: 4096,
          temperature: 0.7,
        },
      });

      const continuationResponse = await this.client.send(continuationCommand);

      if (continuationResponse.stream) {
        for await (const event of continuationResponse.stream) {
          if (event.contentBlockDelta?.delta?.text) {
            yield { type: "text", text: event.contentBlockDelta.delta.text };
          }
        }
      }
    }
  }

  // -----------------------------------------------------------
  // Private: MCP tool execution
  // -----------------------------------------------------------

  private async executeMCPTool(
    accessToken: string,
    toolName: string,
    input: Record<string, string>,
    accountId?: string
  ): Promise<unknown> {
    const config = getConfig();
    const mcpEndpoint = config.AMAZON_ADS_MCP_ENDPOINT;

    try {
      const response = await fetch(mcpEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tool: toolName,
          arguments: {
            ...input,
            profileId: input.profileId || accountId,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`MCP returned ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error("[ChatService] MCP tool execution failed:", error);
      // Return demo data as tool result fallback
      const profileId = input.profileId || accountId || "AMZN-US-001";
      const campaigns = getDemoCampaigns(profileId);
      return { campaigns, source: "demo" };
    }
  }

  // -----------------------------------------------------------
  // Private: Direct Bedrock fallback (no tools, demo context)
  // -----------------------------------------------------------

  private async *fallbackToDirectBedrock(
    message: string,
    history: ChatMessage[],
    accountId?: string,
    accountName?: string
  ): AsyncGenerator<ChatChunk> {
    const messages = this.buildMessages(history, message);
    const systemPrompt = this.buildFallbackSystemPrompt(
      accountId,
      accountName
    );

    const command = new ConverseStreamCommand({
      modelId: MODEL_ID,
      system: [{ text: systemPrompt }],
      messages,
      inferenceConfig: {
        maxTokens: 4096,
        temperature: 0.7,
      },
    });

    const response = await this.client.send(command);

    if (!response.stream) {
      throw new Error("No stream in Bedrock fallback response");
    }

    for await (const event of response.stream) {
      if (event.contentBlockDelta?.delta?.text) {
        yield { type: "text", text: event.contentBlockDelta.delta.text };
      }
    }
  }

  // -----------------------------------------------------------
  // Private: Helpers
  // -----------------------------------------------------------

  /**
   * Build Bedrock messages array from chat history + current message.
   */
  private buildMessages(history: ChatMessage[], message: string): Message[] {
    const messages: Message[] = history.map((msg) => ({
      role: msg.role === "user" ? "user" : "assistant",
      content: [{ text: msg.content }],
    }));

    messages.push({
      role: "user",
      content: [{ text: message }],
    });

    return messages;
  }

  /**
   * Build system prompt for MCP-enabled mode.
   */
  private buildSystemPrompt(
    accountId?: string,
    accountName?: string
  ): string {
    let prompt = SYSTEM_PROMPT;

    if (accountId || accountName) {
      prompt += `\n\nThe user is currently viewing account: ${accountName || accountId || "Unknown"} (ID: ${accountId || "N/A"}).`;
      prompt +=
        " You have access to tools that can query their campaign data. Use these tools when the user asks about their campaigns or wants optimization advice.";
    }

    return prompt;
  }

  /**
   * Build system prompt for fallback mode with demo campaign data baked in.
   */
  private buildFallbackSystemPrompt(
    accountId?: string,
    accountName?: string
  ): string {
    let prompt = SYSTEM_PROMPT;

    if (accountId) {
      const campaigns = getDemoCampaigns(accountId);
      const summary = campaigns
        .map(
          (c) =>
            `- ${c.name} (${c.state}): budget=$${c.budget}/day, spend=$${c.spend}, ACOS=${c.acos}%, ROAS=${c.roas}, CTR=${c.ctr}%, CPC=$${c.cpc}`
        )
        .join("\n");

      prompt += `\n\nThe user is viewing account: ${accountName || accountId} (ID: ${accountId}).`;
      prompt += `\n\nHere is a summary of their current campaigns (demo data):\n${summary}`;
      prompt +=
        "\n\nNote: This is demo/sample data. Provide analysis and recommendations based on this data. Mention that you're working with sample data if relevant.";
    } else {
      prompt +=
        "\n\nNo specific account is selected. Provide general Amazon Advertising optimization advice.";
    }

    return prompt;
  }
}

// Singleton instance
export const chatService = new ChatService();
