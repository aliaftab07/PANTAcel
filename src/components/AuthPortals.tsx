import React, { useState } from "react";
import { ArrowLeft, ArrowRight, Bot, Building2, Lock, Mail, Moon, ShieldCheck, ShoppingBag, Sun, User, UserPlus } from "lucide-react";
import type { AuthUser } from "../types";
import { apiFetch } from "../utils/api";
import { FounderAboutSection } from "./FounderAboutSection";

interface AuthStatus {
  adminClaimed: boolean;
  envPasscodeActive: boolean;
  businessName: string;
  currency: string;
  gstRate: number;
  aiMode: "gemini" | "demo";
}

interface AuthPortalsProps {
  status: AuthStatus;
  darkMode: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onRefreshStatus: () => void;
}

type PortalView = "landing" | "admin" | "customer_login" | "customer_register";

export function AuthPortals({
  status,
  darkMode,
  onToggleTheme,
  onAuthenticated,
  onRefreshStatus,
}: AuthPortalsProps) {
  const [view, setView] = useState<PortalView>("landing");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [adminName, setAdminName] = useState("Ananya Verma");
  const [adminEmail, setAdminEmail] = useState("aliaftab2676@gmail.com");
  const [adminPassword, setAdminPassword] = useState("");
  const [businessName, setBusinessName] = useState(status.businessName || "Kora Studio Goods");

  const [custName, setCustName] = useState("");
  const [custEmail, setCustEmail] = useState("");
  const [custPassword, setCustPassword] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custAddress, setCustAddress] = useState("");

  async function handleAdminSetup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>("/api/auth/admin/setup", {
        method: "POST",
        body: { name: adminName, email: adminEmail, password: adminPassword, businessName },
      });
      onRefreshStatus();
      onAuthenticated(res.token, res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>("/api/auth/admin/login", {
        method: "POST",
        body: { email: adminEmail, password: adminPassword },
      });
      onAuthenticated(res.token, res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCustomerLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>("/api/auth/customer/login", {
        method: "POST",
        body: { email: custEmail, password: custPassword },
      });
      onAuthenticated(res.token, res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleCustomerRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>("/api/auth/customer/register", {
        method: "POST",
        body: {
          name: custName,
          email: custEmail,
          password: custPassword,
          phone: custPhone,
          address: custAddress,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function prefillDemoCustomer() {
    setCustName("Siddharth Rao");
    setCustEmail("siddharth@studiohub.in");
    setCustPhone("+91 98451 11902");
    setCustAddress("12 Residency Road, Bengaluru 560025");
  }

  return (
    <div className="min-h-screen bg-[#F7F7F9] text-[#0B1220] dark:bg-[#050912] dark:text-[#F3F4F6] flex flex-col">
      {/* Top Bar Contract: 3-zone header */}
      <header className="w-full border-b border-slate-200/80 dark:border-white/[0.07] bg-white/90 dark:bg-[#060B16]/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-6 py-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setView("landing");
            }}
            className="font-luxury text-2xl font-semibold tracking-tight text-[#0B1220] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            PANTAcel
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView("landing");
              }}
              className="hover:text-[#9E7A34] dark:hover:text-[#D8B878] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView("admin");
              }}
              className="hover:text-[#9E7A34] dark:hover:text-[#D8B878] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Admin Portal
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView("customer_login");
              }}
              className="hover:text-[#9E7A34] dark:hover:text-[#D8B878] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Customer Login
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView("customer_register");
              }}
              className="hover:text-[#9E7A34] dark:hover:text-[#D8B878] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView("landing");
                setTimeout(() => {
                  document.getElementById("about-founder")?.scrollIntoView({ behavior: "smooth" });
                }, 40);
              }}
              className="hover:text-[#9E7A34] dark:hover:text-[#D8B878] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              About Founders
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0B1220] text-slate-700 dark:text-[#D8B878] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-6 py-12">
        {view === "landing" && (
          <div className="w-full max-w-6xl space-y-10">
            <div className="grid lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
                <p className="text-xs font-medium tracking-wide text-[#9E7A34] dark:text-[#D8B878]">
                  {status.businessName} · GST {status.gstRate}% · {status.aiMode === "gemini" ? "Gemini AI Orchestrator Ready" : "Rule-Based Demo Mode Active"}
                </p>
                <h1 className="font-luxury text-4xl lg:text-[52px] font-semibold tracking-tight text-[#0B1220] dark:text-white leading-[1.08] [text-wrap:balance]">
                  Bespoke autonomous commerce & operations intelligence
                </h1>
                <p className="text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                  Unify GST billing, real-time inventory governance, concierge customer support, and executive revenue analytics across five coordinated AI agents.
                </p>

                <div className="grid sm:grid-cols-2 gap-4 pt-2">
                  {/* Admin Portal Card */}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setView("admin");
                    }}
                    className="group text-left p-6 rounded-xl bg-[#0A1324] text-white border border-[#C6A15B]/30 hover:border-[#C6A15B] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] transition-all cursor-pointer flex flex-col justify-between gap-5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="h-10 w-10 rounded-lg bg-[#C6A15B]/15 border border-[#C6A15B]/35 flex items-center justify-center text-[#D8B878]">
                        <ShieldCheck className="h-5 w-5" />
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#D8B878] group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold tracking-tight">Administrator Suite</h2>
                      <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
                        {status.adminClaimed || status.envPasscodeActive
                          ? "Sign in to orchestrate inventory, confirm orders, approve AI dispatches, and review financials."
                          : "Complete first-run administrator setup to claim business control."}
                      </p>
                    </div>
                  </button>

                  {/* Customer Portal Card */}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setView("customer_register");
                    }}
                    className="group text-left p-6 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200/80 dark:border-white/[0.08] hover:border-[#B58E43] dark:hover:border-[#C6A15B]/60 shadow-[0_1px_2px_rgba(11,18,32,0.03)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] transition-all cursor-pointer flex flex-col justify-between gap-5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="h-10 w-10 rounded-lg bg-[#B58E43]/10 dark:bg-[#C6A15B]/15 border border-[#B58E43]/25 dark:border-[#C6A15B]/30 flex items-center justify-center text-[#9E7A34] dark:text-[#D8B878]">
                        <ShoppingBag className="h-5 w-5" />
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-[#9E7A34] dark:group-hover:text-[#D8B878] group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-[#0B1220] dark:text-white tracking-tight">Client Boutique</h2>
                      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        Explore the catalog, place the ₹2,500 demo order, download QR GST invoices, and consult support.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Right Column: Five Specialized Agents Architecture */}
              <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200/80 dark:border-white/[0.08] shadow-[0_1px_2px_rgba(11,18,32,0.03)] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3.5 pb-4 border-b border-slate-100 dark:border-white/[0.07]">
                    <div className="h-9 w-9 rounded-lg bg-[#0A1324] dark:bg-[#C6A15B] text-[#D8B878] dark:text-[#050912] flex items-center justify-center">
                      <Bot className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#0B1220] dark:text-white">PANTAcel Multi-Agent Engine</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Shared SQLite ledger · ACID transactions</p>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-white/[0.06] mt-2">
                    {[
                      { num: "01", name: "Smart Billing Agent", desc: "Automated GST invoices, QR references, and duplicate-billing locks" },
                      { num: "02", name: "Smart Inventory Agent", desc: "Atomic stock deductions, velocity ranking, and restock forecasts" },
                      { num: "03", name: "Customer Communication Agent", desc: "Order tracking, concierge FAQ, and approval-gated outreach" },
                      { num: "04", name: "Sales Analytics Agent", desc: "Live revenue, gross margin calculation, and CSV/PDF reporting" },
                      { num: "05", name: "Business Operations Agent", desc: "Daily executive briefings and cross-agent action coordination" },
                    ].map((agent) => (
                      <div key={agent.num} className="py-3.5 flex items-start gap-3.5">
                        <span className="font-mono text-xs font-semibold text-[#9E7A34] dark:text-[#D8B878] pt-0.5">
                          {agent.num}
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-[#0B1220] dark:text-slate-100">{agent.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{agent.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Already have a customer account?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setView("customer_login");
                    }}
                    className="font-semibold text-[#9E7A34] dark:text-[#D8B878] hover:underline cursor-pointer"
                  >
                    Customer Sign In
                  </button>
                </div>
              </div>
            </div>

            <FounderAboutSection id="about-founder" />
          </div>
        )}

        {/* ADMIN LOGIN / FIRST-RUN SETUP */}
        {view === "admin" && (
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200/80 dark:border-white/[0.08] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] p-8">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView("landing");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B1220] dark:text-slate-400 dark:hover:text-white mb-6 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to portals
            </button>

            <div className="flex items-center gap-3.5 mb-6">
              <div className="h-10 w-10 rounded-lg bg-[#0A1324] border border-[#C6A15B]/35 text-[#D8B878] flex items-center justify-center">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#0B1220] dark:text-white">
                  {!status.adminClaimed && !status.envPasscodeActive ? "First-Run Admin Setup" : "Administrator Sign In"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {!status.adminClaimed && !status.envPasscodeActive
                    ? "Claim the sole primary administrator account for this business."
                    : "Restricted to authorized business administrators."}
                </p>
              </div>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            {!status.adminClaimed && !status.envPasscodeActive ? (
              <form onSubmit={handleAdminSetup} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Business Name</label>
                  <div className="relative">
                    <Building2 className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Administrator Full Name</label>
                  <div className="relative">
                    <User className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Admin Email</label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Create Admin Password (min 6 characters)
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Choose a secure password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg luxury-btn-primary disabled:opacity-60 text-sm cursor-pointer"
                >
                  {loading ? "Claiming Admin Workspace..." : "Complete Setup & Enter Dashboard"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Admin Email</label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="email"
                      required={!status.envPasscodeActive}
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="password"
                      required
                      placeholder="Enter administrator password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg luxury-btn-primary disabled:opacity-60 text-sm cursor-pointer"
                >
                  {loading ? "Verifying..." : "Sign In to Admin Dashboard"}
                </button>
              </form>
            )}
          </div>
        )}

        {/* CUSTOMER LOGIN */}
        {view === "customer_login" && (
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200/80 dark:border-white/[0.08] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] p-8">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView("landing");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B1220] dark:text-slate-400 dark:hover:text-white mb-6 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to portals
            </button>

            <div className="flex items-center gap-3.5 mb-6">
              <div className="h-10 w-10 rounded-lg bg-[#B58E43]/15 border border-[#C6A15B]/35 text-[#9E7A34] dark:text-[#D8B878] flex items-center justify-center">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#0B1220] dark:text-white">Customer Sign In</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Access your orders, GST invoices, and store catalog.</p>
              </div>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleCustomerLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  placeholder="Enter your password"
                  value={custPassword}
                  onChange={(e) => setCustPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg luxury-btn-primary disabled:opacity-60 text-sm cursor-pointer"
              >
                {loading ? "Signing In..." : "Sign In to Customer Portal"}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
              New to {status.businessName}?{" "}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView("customer_register");
                }}
                className="font-semibold text-[#9E7A34] dark:text-[#D8B878] hover:underline cursor-pointer"
              >
                Create a Customer Account
              </button>
            </p>
          </div>
        )}

        {/* CUSTOMER REGISTRATION */}
        {view === "customer_register" && (
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200/80 dark:border-white/[0.08] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] p-8">
            <div className="flex items-center justify-between mb-6">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView("landing");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B1220] dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to portals
              </button>
              <button
                type="button"
                onClick={prefillDemoCustomer}
                className="text-xs font-medium text-[#9E7A34] dark:text-[#D8B878] hover:underline cursor-pointer"
              >
                Prefill Demo Customer Info
              </button>
            </div>

            <div className="flex items-center gap-3.5 mb-6">
              <div className="h-10 w-10 rounded-lg bg-[#B58E43]/15 border border-[#C6A15B]/35 text-[#9E7A34] dark:text-[#D8B878] flex items-center justify-center">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-[#0B1220] dark:text-white">Customer Registration</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Create your customer profile to shop & track orders.</p>
              </div>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleCustomerRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="Siddharth Rao"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="siddharth@studiohub.in"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone</label>
                  <input
                    type="text"
                    placeholder="+91 98451..."
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Password (6+ chars)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Choose password"
                    value={custPassword}
                    onChange={(e) => setCustPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Delivery Address</label>
                <input
                  type="text"
                  placeholder="Street, City, PIN"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#050912] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg luxury-btn-primary disabled:opacity-60 text-sm cursor-pointer"
              >
                {loading ? "Creating Account..." : "Register & Enter Store"}
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
              Already registered?{" "}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView("customer_login");
                }}
                className="font-semibold text-[#9E7A34] dark:text-[#D8B878] hover:underline cursor-pointer"
              >
                Customer Sign In
              </button>
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
