import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Bot, Send, Trash2, Wrench, X } from "lucide-react";
import type { ChatMessageItem, UserRole } from "../types";
import { apiFetch } from "../utils/api";

interface AgentDrawerProps {
  open: boolean;
  onClose: () => void;
  token: string;
  role: UserRole;
  aiMode: "gemini" | "demo";
  onOpenFullCenter: () => void;
  onActionExecuted?: () => void;
}

const ADMIN_DRAWER_PROMPTS = [
  "Give me today's business summary.",
  "Confirm the latest pending order and generate its GST invoice.",
  "Which products are running out of stock?",
  "Audit billing and unpaid invoices.",
  "Identify my best-selling products.",
];

const CUSTOMER_DRAWER_PROMPTS = [
  "What is the status of my recent orders?",
  "Explain my latest GST invoice details.",
  "Which products are currently in stock?",
];

export function AgentDrawer({
  open,
  onClose,
  token,
  role,
  aiMode,
  onOpenFullCenter,
  onActionExecuted,
}: AgentDrawerProps) {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    apiFetch<{ history: any[] }>("/api/assistant/history", { token })
      .then((hist) => {
        if (!active) return;
        setMessages(
          hist.history.map((h) => ({
            id: h.id,
            role: h.role,
            agent_used: h.agent_used,
            message: h.message,
            tool_calls: JSON.parse(h.tool_calls_json || "[]"),
            created_at: h.created_at,
          }))
        );
      })
      .catch((err: any) => {
        if (active) setError(err?.message ?? "Failed to load chat history.");
      });
    return () => {
      active = false;
    };
  }, [open, token]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, open]);

  if (!open) return null;

  async function sendPrompt(text: string) {
    const clean = text.trim();
    if (!clean || sending) return;
    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { role: "user", agent_used: "User", message: clean }]);
    setSending(true);
    try {
      const res = await apiFetch<{
        reply: string;
        agentUsed: string;
        mode: "gemini" | "demo";
        toolCalls: Array<{ tool: string; agent: string; summary: string }>;
      }>("/api/assistant/chat", {
        method: "POST",
        token,
        body: { message: clean },
      });

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          agent_used: res.agentUsed,
          message: res.reply,
          tool_calls: res.toolCalls,
          mode: res.mode,
        },
      ]);

      if (res.toolCalls && res.toolCalls.length > 0) {
        onActionExecuted?.();
      }
    } catch (err: any) {
      setError(err?.message ?? "Assistant request failed.");
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    await apiFetch("/api/assistant/history", { method: "DELETE", token });
    setMessages([]);
  }

  const quickPrompts = role === "admin" ? ADMIN_DRAWER_PROMPTS : CUSTOMER_DRAWER_PROMPTS;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/60 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <aside
        aria-label="PANTAcel AI Agent"
        className="w-full max-w-lg bg-white dark:bg-[#060B16] text-[#0B1220] dark:text-[#F3F4F6] border-l border-slate-200 dark:border-white/[0.1] shadow-2xl flex flex-col h-full"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-[#0A1324] border border-[#C6A15B]/45 text-[#D8B878] flex items-center justify-center shrink-0">
              <Bot className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-luxury text-lg font-semibold text-[#0B1220] dark:text-white truncate">
                {role === "admin" ? "PANTAcel AI Agent" : "Concierge AI Agent"}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {aiMode === "gemini" ? "Gemini Orchestrator · Live Tool Execution" : "Demo Mode · Rule-Based Orchestrator"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullCenter();
              }}
              title="Open full AI Control Center"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-600 dark:text-[#D8B878] hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
            >
              <span>Control Center</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear conversation"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Agent drawer"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Quick Commands */}
        <div className="px-5 py-2.5 border-b border-slate-100 dark:border-white/[0.06] flex items-center gap-2 overflow-x-auto">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendPrompt(prompt)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-[#B58E43]/15 dark:hover:bg-[#C6A15B]/15 hover:text-[#9E7A34] dark:hover:text-[#D8B878] text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Conversation Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-2.5">
              <div className="h-11 w-11 rounded-xl bg-[#0A1324] border border-[#C6A15B]/35 text-[#D8B878] flex items-center justify-center">
                <Bot className="h-5 w-5" />
              </div>
              <h3 className="font-luxury text-lg font-semibold text-[#0B1220] dark:text-white">
                {role === "admin" ? "Execute operations directly by voice or text" : "Instant order & catalog guidance"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {role === "admin"
                  ? "Ask to confirm pending orders, generate GST invoices, restock low-inventory SKUs, draft customer reminders, or pull revenue analytics."
                  : "Check live stock, trace order fulfillment status, or review your GST invoice breakdown."}
              </p>
            </div>
          )}

          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 text-sm ${
                  m.role === "user"
                    ? "bg-[#0B1220] text-white dark:bg-[#C6A15B] dark:text-[#050912] font-medium"
                    : "bg-slate-100 dark:bg-[#0B1220] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-white/[0.08]"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="flex items-center justify-between gap-3 pb-1.5 mb-2 border-b border-slate-200/80 dark:border-white/[0.07] text-[11px] font-medium text-[#9E7A34] dark:text-[#D8B878]">
                    <span>{m.agent_used}</span>
                    {m.mode && <span className="text-slate-400">{m.mode === "gemini" ? "Gemini Tool Run" : "Demo Mode"}</span>}
                  </div>
                )}

                <div className="whitespace-pre-wrap leading-relaxed text-[13px]">{m.message}</div>

                {m.tool_calls && m.tool_calls.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-white/[0.07] space-y-1">
                    {m.tool_calls.map((tc, tIdx) => (
                      <div key={tIdx} className="flex items-start gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        <Wrench className="h-3 w-3 mt-0.5 shrink-0 text-[#C6A15B]" />
                        <span>
                          {tc.agent} → {tc.tool}: {tc.summary}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-xl bg-slate-100 dark:bg-[#0B1220] border border-slate-200 dark:border-white/[0.08] px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                Executing specialized agent workflow...
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="p-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              role === "admin"
                ? "Command PANTAcel AI (e.g. 'Confirm latest order')..."
                : "Ask about your order, invoice, or catalog..."
            }
            className="flex-1 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#050912] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg luxury-btn-primary disabled:opacity-50 text-xs cursor-pointer whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" /> Send
          </button>
        </form>
      </aside>
    </div>
  );
}
