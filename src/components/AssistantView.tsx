import React, { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bot,
  Briefcase,
  Check,
  FileText,
  MessageSquare,
  Package,
  Play,
  Send,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import type { AgentApprovalItem, ChatMessageItem, UserRole } from "../types";
import { apiFetch, formatShortDate } from "../utils/api";

interface AssistantViewProps {
  token: string;
  role: UserRole;
  aiMode: "gemini" | "demo";
  onActionExecuted?: () => void;
}

const SPECIALIZED_AGENTS = [
  {
    id: "billing",
    code: "01",
    name: "Smart Billing Agent",
    roleSummary: "Audits GST invoices, flags unpaid receivables, and bills confirmed orders.",
    prompt: "Audit billing summary, list unpaid invoices, and generate an invoice for any un-invoiced active order.",
    icon: FileText,
  },
  {
    id: "inventory",
    code: "02",
    name: "Smart Inventory Agent",
    roleSummary: "Tracks SKU stock levels, detects shortages, and computes restock batches.",
    prompt: "Which products are running out of stock? Show restock recommendations and fast-moving SKUs.",
    icon: Package,
  },
  {
    id: "customer",
    code: "03",
    name: "Customer Communication Agent",
    roleSummary: "Inspects pending orders and drafts approval-gated customer follow-ups.",
    prompt: "Show pending customer orders and draft a polite payment reminder for any unpaid invoice.",
    icon: MessageSquare,
  },
  {
    id: "sales",
    code: "04",
    name: "Sales Analytics Agent",
    roleSummary: "Analyzes today's revenue, gross profit margin, and best-selling catalog SKUs.",
    prompt: "Generate my sales performance report with today's sales, monthly revenue, gross profit, and best-selling products.",
    icon: BarChart3,
  },
  {
    id: "operations",
    code: "05",
    name: "Business Operations Agent",
    roleSummary: "Compiles cross-agent operational alerts and prioritizes executive actions.",
    prompt: "Give me today's comprehensive business summary and suggest operational improvements.",
    icon: Briefcase,
  },
];

const ADMIN_COMMANDS = [
  "Confirm the latest pending order and generate its GST invoice.",
  "Show today's total sales.",
  "Which products are running out of stock?",
  "Draft a polite payment reminder for unpaid invoices.",
  "Show my monthly revenue.",
  "Identify my best-selling products.",
  "Show pending customer orders.",
  "Give me today's business summary.",
];

const CUSTOMER_COMMANDS = [
  "What is the status of my recent orders?",
  "Explain my latest GST invoice details.",
  "Which products are currently in stock?",
  "Do you have desk lamps or USB-C hubs available?",
];

export function AssistantView({ token, role, aiMode, onActionExecuted }: AssistantViewProps) {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [approvals, setApprovals] = useState<AgentApprovalItem[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [runningAgentId, setRunningAgentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function loadHistory() {
    try {
      const hist = await apiFetch<{ history: any[] }>("/api/assistant/history", { token });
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
      if (role === "admin") {
        const appRes = await apiFetch<{ approvals: AgentApprovalItem[] }>("/api/admin/approvals", { token });
        setApprovals(appRes.approvals);
      }
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadHistory();
  }, [token, role]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function sendPrompt(text: string, agentId?: string) {
    const clean = text.trim();
    if (!clean || sending) return;
    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { role: "user", agent_used: "User", message: clean }]);
    setSending(true);
    setRunningAgentId(agentId ?? null);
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
      if (role === "admin") {
        const appRes = await apiFetch<{ approvals: AgentApprovalItem[] }>("/api/admin/approvals", { token });
        setApprovals(appRes.approvals);
      }
      if (res.toolCalls && res.toolCalls.length > 0) {
        onActionExecuted?.();
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSending(false);
      setRunningAgentId(null);
    }
  }

  async function handleClear() {
    await apiFetch("/api/assistant/history", { method: "DELETE", token });
    setMessages([]);
  }

  async function resolveApproval(id: number, decision: "approve" | "reject") {
    await apiFetch(`/api/admin/approvals/${id}/resolve`, {
      method: "POST",
      token,
      body: { decision },
    });
    const appRes = await apiFetch<{ approvals: AgentApprovalItem[] }>("/api/admin/approvals", { token });
    setApprovals(appRes.approvals);
    onActionExecuted?.();
  }

  const quickCommands = role === "admin" ? ADMIN_COMMANDS : CUSTOMER_COMMANDS;

  return (
    <div className="space-y-6">
      {/* 5 Specialized AI Agents Control Deck (Admin) */}
      {role === "admin" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-luxury text-xl font-semibold text-[#0B1220] dark:text-white">
                Specialized AI Agent Fleet
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Dispatch any specialized PANTAcel agent directly or coordinate them below in natural language
              </p>
            </div>
            <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#9E7A34] dark:text-[#D8B878]">
              {aiMode === "gemini" ? "Gemini Tool-Calling Active" : "Demo Rule Engine Active"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
            {SPECIALIZED_AGENTS.map((agent) => {
              const Icon = agent.icon;
              const isRunning = runningAgentId === agent.id && sending;
              return (
                <div
                  key={agent.id}
                  className="rounded-xl luxury-surface p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-8 w-8 rounded-lg bg-[#0A1324] border border-[#C6A15B]/35 text-[#D8B878] flex items-center justify-center shrink-0">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">{agent.code}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#0B1220] dark:text-white leading-snug">
                      {agent.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {agent.roleSummary}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => sendPrompt(agent.prompt, agent.id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#C6A15B]/35 bg-slate-50 dark:bg-[#C6A15B]/10 hover:bg-[#B58E43]/15 dark:hover:bg-[#C6A15B]/20 text-xs font-semibold text-[#0B1220] dark:text-[#E8CC8F] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="h-3 w-3" />
                    <span>{isRunning ? "Running..." : "Run Agent"}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Orchestrator Console + Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            role === "admin" ? "lg:col-span-8" : "lg:col-span-12"
          } rounded-xl luxury-surface flex flex-col h-[68vh] min-h-[500px]`}
        >
          <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.07] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-[#0A1324] border border-[#C6A15B]/35 text-[#D8B878] flex items-center justify-center">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#0B1220] dark:text-white">
                  {role === "admin" ? "PANTAcel Assistant" : "PANTAcel Concierge Support"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {aiMode === "gemini"
                    ? "Gemini AI Orchestrator · Live tool execution against SQLite"
                    : "Demo Mode (Rule-Based Orchestrator) · Live database operations"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          </div>

          {/* Quick Commands Bar */}
          <div className="px-6 py-3 border-b border-slate-100 dark:border-white/[0.06] flex items-center gap-2 overflow-x-auto">
            {quickCommands.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => sendPrompt(cmd)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/[0.05] hover:bg-[#B58E43]/15 dark:hover:bg-[#C6A15B]/15 hover:text-[#9E7A34] dark:hover:text-[#D8B878] text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Chat History */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2">
                <Bot className="h-8 w-8 text-[#9E7A34] dark:text-[#D8B878]" />
                <h3 className="font-luxury text-xl font-semibold text-[#0B1220] dark:text-white">
                  {role === "admin" ? "Ready to coordinate your five AI agents" : "How can we assist with your order today?"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {role === "admin"
                    ? "Run any agent card above or type a natural-language instruction to confirm orders, adjust inventory, generate GST invoices, or audit sales."
                    : "Ask about product availability, order delivery status, or GST invoice calculations."}
                </p>
              </div>
            )}

            {messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                    m.role === "user"
                      ? "bg-[#0B1220] text-white dark:bg-[#C6A15B] dark:text-[#050912] font-medium"
                      : "bg-slate-100 dark:bg-[#080F1D] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-white/[0.08]"
                  }`}
                >
                  {m.role === "assistant" && (
                    <div className="flex items-center justify-between gap-4 pb-2 mb-2 border-b border-slate-200/80 dark:border-white/[0.07] text-[11px] font-medium text-[#9E7A34] dark:text-[#D8B878]">
                      <span>{m.agent_used}</span>
                      {m.mode && <span className="text-slate-400">{m.mode === "gemini" ? "Gemini Tool Run" : "Demo Mode"}</span>}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap leading-relaxed">{m.message}</div>

                  {m.tool_calls && m.tool_calls.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-white/[0.07] space-y-1">
                      {m.tool_calls.map((tc, tIdx) => (
                        <div key={tIdx} className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <Wrench className="h-3 w-3 shrink-0 text-[#C6A15B]" />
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
                <div className="rounded-xl bg-slate-100 dark:bg-[#080F1D] border border-slate-200 dark:border-white/[0.08] px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                  Routing instruction to specialized agent...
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

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="p-4 border-t border-slate-200 dark:border-white/[0.07] flex items-center gap-3"
          >
            <input
              type="text"
              placeholder={
                role === "admin"
                  ? "Ask or command PANTAcel AI (e.g. 'Confirm latest order' or 'Restock Desk Lamp +10')..."
                  : "Ask about your order status, invoice, or products..."
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#050912] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg luxury-btn-primary disabled:opacity-50 text-xs cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" /> Send
            </button>
          </form>
        </div>

        {/* Admin Approvals Queue */}
        {role === "admin" && (
          <div className="lg:col-span-4 rounded-xl luxury-surface p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#0B1220] dark:text-white">Agent Action Approvals</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Approve outbound customer messages and operational actions before execution
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {approvals.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No pending approvals.</p>
              ) : (
                approvals.map((app) => {
                  let parsed: any = {};
                  try {
                    parsed = JSON.parse(app.payload_json);
                  } catch {
                    // ignore
                  }
                  return (
                    <div key={app.id} className="py-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#9E7A34] dark:text-[#D8B878]">{app.agent_name}</span>
                        <span className="text-slate-400">{formatShortDate(app.created_at)}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#0B1220] dark:text-white">{app.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{app.summary}</p>
                      {parsed.draft_message && (
                        <p className="text-xs bg-slate-50 dark:bg-[#050912] border border-slate-200 dark:border-white/[0.08] rounded-lg p-2.5 text-slate-700 dark:text-slate-300">
                          “{parsed.draft_message}”
                        </p>
                      )}

                      {app.status === "pending" ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => resolveApproval(app.id, "approve")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve & Execute
                          </button>
                          <button
                            type="button"
                            onClick={() => resolveApproval(app.id, "reject")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap"
                          >
                            <X className="h-3.5 w-3.5" /> Dismiss
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs font-semibold text-slate-400 uppercase">{app.status}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
