"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/types";

interface ChatPanelProps {
  accountId: string | null;
  accountName: string | null;
  onCampaignMentions: (names: string[]) => void;
}

const SUGGESTED_PROMPTS = [
  "Which campaigns should I increase budget for?",
  "What's my best performing campaign?",
  "How can I reduce my ACOS?",
  "Which campaigns should I pause?",
];

export default function ChatPanel({ accountId, accountName, onCampaignMentions }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const extractCampaignMentions = useCallback((text: string) => {
    const pattern = /SP\s*-\s*[^,.\n]+/gi;
    const matches = text.match(pattern);
    if (matches?.length) onCampaignMentions(matches.map(m => m.trim()));
  }, [onCampaignMentions]);

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || streaming) return;
    const userMsg: ChatMessage = { role: "user", content: text.trim() };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setStreaming(true);
    setMessages(prev => [...prev, { role: "assistant", content: "" }]);

    try {
      const res = await fetch("/api/ads/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text.trim(), history: messages, accountId, accountName }),
      });
      if (!res.ok || !res.body) throw new Error("Chat request failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullText = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data: ")) continue;
          const payload = trimmed.slice(6);
          if (payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload);
            if (parsed.text) {
              fullText += parsed.text;
              setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: "assistant", content: fullText };
                return updated;
              });
            }
          } catch { /* skip */ }
        }
      }
      if (fullText) extractCampaignMentions(fullText);
    } catch {
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = { role: "assistant", content: "Sorry, I encountered an error. Please try again." };
        return updated;
      });
    } finally {
      setStreaming(false);
    }
  }, [streaming, messages, accountId, accountName, extractCampaignMentions]);

  const chatContent = (
    <div className="flex h-full flex-col bg-[#111]">
      <div className="border-b border-[#2a2a2a] px-4 py-3">
        <h3 className="text-sm font-semibold text-[#e5e5e5]">AI Campaign Advisor</h3>
        {accountName && <p className="text-xs text-[#666]">Analyzing: {accountName}</p>}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {messages.length === 0 && accountId && (
          <div className="flex flex-col gap-2">
            <p className="mb-2 text-xs text-[#666]">Suggested prompts:</p>
            {SUGGESTED_PROMPTS.map(prompt => (
              <button key={prompt} onClick={() => sendMessage(prompt)}
                className="rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-left text-sm text-[#ccc] transition-colors hover:border-[#ff9900]/30 hover:bg-[#1a1a1a]">
                {prompt}
              </button>
            ))}
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`mb-3 ${msg.role === "user" ? "text-right" : "text-left"}`}>
            <div className={`inline-block max-w-[85%] rounded-lg px-3 py-2 text-sm ${
              msg.role === "user"
                ? "bg-[#ff9900]/20 text-[#ff9900]"
                : "bg-[#1a1a1a] text-[#ccc]"
            }`}>
              <div className="whitespace-pre-wrap">{msg.content}</div>
              {msg.role === "assistant" && !msg.content && streaming && (
                <span className="inline-block animate-pulse text-[#ff9900]">▊</span>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-[#2a2a2a] p-3">
        <div className="flex gap-2">
          <input type="text" value={input} onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input); } }}
            placeholder={accountId ? "Ask about your campaigns..." : "Select an account first"}
            disabled={!accountId || streaming}
            className="flex-1 rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-3 py-2 text-sm text-[#e5e5e5] placeholder-[#555] focus:border-[#ff9900]/50 focus:outline-none disabled:opacity-40"
            aria-label="Chat message input" />
          <button onClick={() => sendMessage(input)} disabled={!accountId || !input.trim() || streaming}
            className="rounded-lg bg-[#ff9900] px-4 py-2 text-sm font-medium text-black transition-colors hover:bg-[#e88b00] disabled:opacity-40"
            aria-label="Send message">
            Send
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <div className="hidden h-screen w-80 flex-shrink-0 border-l border-[#2a2a2a] lg:flex lg:flex-col">
        {chatContent}
      </div>

      {/* Mobile */}
      <div className="lg:hidden">
        <button onClick={() => setMobileOpen(!mobileOpen)}
          className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-center gap-2 border-t border-[#2a2a2a] bg-[#111] px-4 py-3 text-sm font-medium text-[#e5e5e5]"
          aria-label="Toggle chat panel">
          💬 AI Advisor
          {messages.length > 0 && <span className="rounded-full bg-[#ff9900] px-1.5 py-0.5 text-xs text-black">{messages.length}</span>}
        </button>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex flex-col">
            <div className="flex-shrink-0 bg-black/60" onClick={() => setMobileOpen(false)} style={{ height: "15%" }} />
            <div className="flex flex-1 flex-col rounded-t-xl border-t border-[#2a2a2a] bg-[#111]">
              <div className="flex justify-center py-2">
                <button onClick={() => setMobileOpen(false)} className="h-1 w-10 rounded-full bg-[#444]" aria-label="Close chat" />
              </div>
              {chatContent}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
