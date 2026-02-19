// Chat streaming endpoint — POST /api/ads/chat
// Protected by middleware (no auth check needed here)
// Requirements: 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9

import { NextRequest, NextResponse } from "next/server";
import { sessionService } from "@/lib/session";
import { chatService } from "@/lib/chat-service";

export async function POST(request: NextRequest) {
  const session = await sessionService.getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized — please log in with Amazon first" },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  const { message, history, accountId, accountName } = body as Record<
    string,
    unknown
  >;

  // Validate message
  if (!message || typeof message !== "string" || message.trim().length === 0) {
    return NextResponse.json(
      { error: "Missing required field: message must be a non-empty string" },
      { status: 400 }
    );
  }

  const chatHistory = Array.isArray(history)
    ? history.map((h: { role: string; content: string }) => ({
        role: h.role as "user" | "assistant",
        content: String(h.content),
      }))
    : [];

  // Create a ReadableStream from the async generator
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      try {
        const generator = chatService.streamChat(
          session.accessToken,
          message as string,
          chatHistory,
          accountId as string | undefined,
          accountName as string | undefined
        );

        for await (const chunk of generator) {
          if (chunk.type === "text") {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ text: chunk.text })}\n\n`)
            );
          } else if (chunk.type === "error") {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ error: chunk.error })}\n\n`
              )
            );
          }
          // done type is handled after the loop
        }
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : "Stream error";
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ error: errorMsg })}\n\n`
          )
        );
      }

      // Terminal event
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
