import { useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  Bot,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Truck,
  User,
  Users,
  X,
} from "lucide-react";
import { AdminDashboard } from "./components/AdminDashboard";
import {
  AnalyticsWorkspace,
  CustomersWorkspace,
  InventoryWorkspace,
  NotificationsLogsWorkspace,
  OrdersBillingWorkspace,
  SettingsWorkspace,
} from "./components/AdminWorkspaces";
import { AgentDrawer } from "./components/AgentDrawer";
import { AssistantView } from "./components/AssistantView";
import { AuthPortals } from "./components/AuthPortals";
import { CustomerPortal } from "./components/CustomerPortal";
import { getAdminProfileAvatar } from "./components/FounderAboutSection";
import type { AuthUser, ProductItem } from "./types";
import { apiFetch } from "./utils/api";

interface AuthStatus {
  adminClaimed: boolean;
  envPasscodeActive: boolean;
  businessName: string;
  currency: string;
  gstRate: number;
  aiMode: "gemini" | "demo";
}

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    adminClaimed: false,
    envPasscodeActive: false,
    businessName: "Kora Studio Goods",
    currency: "INR",
    gstRate: 18,
    aiMode: "demo",
  });

  // In-memory session token & user (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [adminTab, setAdminTab] = useState("dashboard");
  const [customerTab, setCustomerTab] = useState("overview");
  const [cart, setCart] = useState<Array<{ product: ProductItem; quantity: number }>>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [agentDrawerOpen, setAgentDrawerOpen] = useState(false);
  const [dataRefreshTick, setDataRefreshTick] = useState(0);

  async function refreshStatus() {
    try {
      const s = await apiFetch<AuthStatus>("/api/auth/status");
      setAuthStatus(s);
    } catch {
      // ignore initial boot error
    }
  }

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    refreshStatus();
  }, []);

  function toggleTheme() {
    setDarkMode((prev) => !prev);
  }

  function handleAuthenticated(nextToken: string, nextUser: AuthUser) {
    setToken(nextToken);
    setUser(nextUser);
    setAdminTab("dashboard");
    setCustomerTab("overview");
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    setCart([]);
    setAgentDrawerOpen(false);
    refreshStatus();
  }

  if (!token || !user) {
    return (
      <AuthPortals
        status={authStatus}
        darkMode={darkMode}
        onToggleTheme={toggleTheme}
        onAuthenticated={handleAuthenticated}
        onRefreshStatus={refreshStatus}
      />
    );
  }

  const adminNav = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "orders", label: "Orders", icon: Truck },
    { id: "invoices", label: "Smart Billing", icon: FileText },
    { id: "inventory", label: "Inventory & SKUs", icon: Package },
    { id: "customers", label: "Customers", icon: Users },
    { id: "analytics", label: "Sales Analytics", icon: BarChart3 },
    { id: "assistant", label: "PANTAcel AI", icon: Bot },
    { id: "notifications", label: "Logs & Alerts", icon: Bell },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const customerNav = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "store", label: "Product Store", icon: ShoppingBag },
    { id: "cart", label: cartCount > 0 ? `Cart (${cartCount})` : "Cart", icon: ShoppingCart },
    { id: "orders", label: "My Orders", icon: Truck },
    { id: "invoices", label: "My Invoices", icon: FileText },
    { id: "support", label: "AI Support", icon: Bot },
    { id: "profile", label: "Profile", icon: User },
  ];

  const navItems = user.role === "admin" ? adminNav : customerNav;
  const activeTab = user.role === "admin" ? adminTab : customerTab;
  const setActiveTab = user.role === "admin" ? setAdminTab : setCustomerTab;
  const activeLabel = navItems.find((n) => n.id === activeTab)?.label ?? "Workspace";
  const isOnFullAssistant = activeTab === "assistant" || activeTab === "support";

  return (
    <div className="min-h-screen bg-[#F7F7F9] text-[#0B1220] dark:bg-[#050912] dark:text-[#F3F4F6] flex">
      {/* Sidebar (Desktop) */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between bg-[#060B16] text-slate-200 border-r border-white/[0.07]">
        <div>
          <div className="px-6 py-6 border-b border-white/[0.07]">
            <p className="font-luxury text-2xl font-semibold tracking-tight text-white">PANTAcel</p>
            <p className="text-xs text-[#C6A15B] mt-1 truncate font-medium">{authStatus.businessName}</p>
          </div>

          <nav className="p-3.5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-[13px] font-medium transition-all duration-150 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-[#C6A15B]/15 text-[#E8CC8F] border border-[#C6A15B]/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)]"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100 border border-transparent"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-[#D8B878]" : "text-slate-400"}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div className="p-4 border-t border-white/[0.07] space-y-3">
          <div className="flex items-center gap-3">
            {user.role === "admin" ? (
              <img
                src={getAdminProfileAvatar(user.email, user.name)}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-lg object-cover object-top border border-[#C6A15B]/40 shrink-0"
              />
            ) : (
              <div className="h-9 w-9 rounded-lg bg-[#C6A15B]/15 border border-[#C6A15B]/35 text-[#D8B878] flex items-center justify-center shrink-0">
                <User className="h-4 w-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user.name}</p>
              <p className="text-[11px] text-slate-400 truncate capitalize">{user.role} Portal</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/[0.1] hover:bg-white/[0.06] text-xs font-medium text-slate-300 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#060B16] text-white p-4 flex flex-col justify-between border-r border-white/[0.08]">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
                <span className="font-luxury text-xl font-semibold">PANTAcel</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)} className="text-slate-400 cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium cursor-pointer ${
                        activeTab === item.id
                          ? "bg-[#C6A15B]/15 text-[#E8CC8F] border border-[#C6A15B]/35"
                          : "text-slate-300"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="space-y-3 pt-4 border-t border-white/[0.08]">
              <div className="flex items-center gap-3">
                {user.role === "admin" ? (
                  <img
                    src={getAdminProfileAvatar(user.email, user.name)}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-lg object-cover object-top border border-[#C6A15B]/40 shrink-0"
                  />
                ) : (
                  <div className="h-9 w-9 rounded-lg bg-[#C6A15B]/15 border border-[#C6A15B]/35 text-[#D8B878] flex items-center justify-center shrink-0">
                    <User className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                  <p className="text-[11px] text-slate-400 truncate capitalize">{user.role} Portal</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/[0.1] text-xs text-slate-300 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>
          <div className="flex-1 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#050912]/90 backdrop-blur border-b border-slate-200/80 dark:border-white/[0.07] px-6 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-white/[0.1] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 capitalize">{user.role}</span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-[#0B1220] dark:text-white truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 dark:text-[#C6A15B]/90 font-medium">
              {authStatus.aiMode === "gemini" ? "Gemini Orchestrator" : "Demo Mode"}
            </span>
            <button
              type="button"
              onClick={() => setAgentDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-[#C6A15B]/40 bg-white dark:bg-[#0B1220] text-[#0B1220] dark:text-[#E8CC8F] hover:bg-slate-100 dark:hover:bg-[#C6A15B]/15 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bot className="h-3.5 w-3.5 text-[#9E7A34] dark:text-[#D8B878]" />
              <span>AI Agent</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0B1220] text-slate-700 dark:text-[#D8B878] hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {user.role === "admin" ? (
            <>
              {adminTab === "dashboard" && (
                <AdminDashboard key={`dash-${dataRefreshTick}`} token={token} darkMode={darkMode} onNavigate={setAdminTab} />
              )}
              {adminTab === "inventory" && <InventoryWorkspace key={`inv-${dataRefreshTick}`} token={token} />}
              {adminTab === "orders" && (
                <OrdersBillingWorkspace key={`ord-${dataRefreshTick}`} token={token} defaultView="orders" />
              )}
              {adminTab === "invoices" && (
                <OrdersBillingWorkspace key={`bill-${dataRefreshTick}`} token={token} defaultView="invoices" />
              )}
              {adminTab === "customers" && <CustomersWorkspace key={`cust-${dataRefreshTick}`} token={token} />}
              {adminTab === "analytics" && (
                <AnalyticsWorkspace key={`ana-${dataRefreshTick}`} token={token} darkMode={darkMode} />
              )}
              {adminTab === "assistant" && (
                <AssistantView
                  token={token}
                  role="admin"
                  aiMode={authStatus.aiMode}
                  onActionExecuted={() => setDataRefreshTick((t) => t + 1)}
                />
              )}
              {adminTab === "notifications" && <NotificationsLogsWorkspace key={`not-${dataRefreshTick}`} token={token} />}
              {adminTab === "settings" && <SettingsWorkspace token={token} onUpdated={refreshStatus} />}
            </>
          ) : (
            <CustomerPortal
              key={`cust-portal-${dataRefreshTick}`}
              token={token}
              user={user}
              activeTab={customerTab}
              aiMode={authStatus.aiMode}
              cart={cart}
              onUpdateCart={setCart}
              onNavigate={setCustomerTab}
            />
          )}
        </main>
      </div>

      {/* Floating Quick-Launch AI Agent Button */}
      {!isOnFullAssistant && !agentDrawerOpen && (
        <button
          type="button"
          onClick={() => setAgentDrawerOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl luxury-btn-accent shadow-2xl text-xs cursor-pointer whitespace-nowrap"
        >
          <Bot className="h-4 w-4" />
          <span>Ask PANTAcel AI</span>
        </button>
      )}

      {/* Always-Available Slide-Over AI Agent Drawer */}
      <AgentDrawer
        open={agentDrawerOpen}
        onClose={() => setAgentDrawerOpen(false)}
        token={token}
        role={user.role}
        aiMode={authStatus.aiMode}
        onOpenFullCenter={() => setActiveTab(user.role === "admin" ? "assistant" : "support")}
        onActionExecuted={() => setDataRefreshTick((t) => t + 1)}
      />
    </div>
  );
}
