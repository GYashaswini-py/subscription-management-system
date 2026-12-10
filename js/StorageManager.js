/**
 * Module 1: StorageManager (Deep Module — Persistence & Data Layer)
 *
 * Encapsulates all browser storage mechanics (localStorage reads/writes,
 * JSON parsing/stringification, corrupted/empty fallback, schema normalization,
 * UUID generation, payment-method link integrity, and CSV escaping) behind a
 * clean, minimal public API. No other module accesses localStorage directly.
 */

const DEFAULT_STORAGE_KEY = "cadence_sub_manager_v1";

const VALID_CURRENCIES = new Set(["USD", "EUR", "GBP"]);
const VALID_CYCLES = new Set(["weekly", "monthly", "quarterly", "annual"]);
const VALID_STATUSES = new Set(["active", "trial", "paused", "cancelled"]);
const VALID_CARD_BRANDS = new Set(["Visa", "Mastercard", "Amex"]);
const VALID_THEMES = new Set(["light", "dark"]);

const DEFAULT_CATEGORY_BUDGETS = Object.freeze({
  "Cloud & Infra": 450,
  "AI & Productivity": 300,
  "Design & Media": 250,
  "DevTools & Security": 250,
  "Finance & Ops": 180,
  Entertainment: 100,
});

function generateId(prefix = "id") {
  if (typeof globalThis !== "undefined" && globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isoDaysFromNow(days) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function normalizeDateString(value) {
  const str = String(value ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  return isoDaysFromNow(14);
}

function normalizeColor(value) {
  const str = String(value ?? "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(str) ? str : "#4f46e5";
}

function normalizeSubscription(raw = {}) {
  const amountNum = Number(raw.amount);
  const amount = Number.isFinite(amountNum) && amountNum >= 0 ? amountNum : 0;

  const usedRaw = Number(raw.seatsUsed);
  const seatsUsed = Number.isFinite(usedRaw) && usedRaw >= 0 ? Math.floor(usedRaw) : 1;

  const totalRaw = Number(raw.seatsTotal);
  const seatsTotal = Number.isFinite(totalRaw) && totalRaw >= 1
    ? Math.max(seatsUsed, Math.floor(totalRaw))
    : Math.max(seatsUsed, 1);

  return {
    id: raw.id ? String(raw.id) : generateId("sub"),
    name: String(raw.name ?? "Untitled Subscription").trim() || "Untitled Subscription",
    plan: String(raw.plan ?? "Standard").trim() || "Standard",
    category: String(raw.category ?? "Cloud & Infra").trim() || "Cloud & Infra",
    amount,
    currency: VALID_CURRENCIES.has(raw.currency) ? raw.currency : "USD",
    cycle: VALID_CYCLES.has(raw.cycle) ? raw.cycle : "monthly",
    nextDate: normalizeDateString(raw.nextDate),
    status: VALID_STATUSES.has(raw.status) ? raw.status : "active",
    paymentId: raw.paymentId ? String(raw.paymentId) : "",
    autoRenew: raw.autoRenew === undefined ? true : Boolean(raw.autoRenew),
    seatsUsed,
    seatsTotal,
    color: normalizeColor(raw.color),
    notes: String(raw.notes ?? "").trim(),
  };
}

function normalizePaymentMethod(raw = {}) {
  const digits = String(raw.last4 ?? "").replace(/\D/g, "").slice(-4).padStart(4, "0");
  return {
    id: raw.id ? String(raw.id) : generateId("pm"),
    label: String(raw.label ?? "Payment Card").trim() || "Payment Card",
    brand: VALID_CARD_BRANDS.has(raw.brand) ? raw.brand : "Visa",
    last4: digits,
    expiry: String(raw.expiry ?? "12/29").trim() || "12/29",
  };
}

function normalizeSettings(raw = {}) {
  const totalBudget = Number(raw.monthlyBudgetTotal);
  const incomingBudgets = raw.categoryBudgets && typeof raw.categoryBudgets === "object"
    ? raw.categoryBudgets
    : {};

  const categoryBudgets = {};
  for (const [cat, defaultCap] of Object.entries(DEFAULT_CATEGORY_BUDGETS)) {
    const val = Number(incomingBudgets[cat]);
    categoryBudgets[cat] = Number.isFinite(val) && val >= 0 ? val : defaultCap;
  }
  for (const [cat, rawVal] of Object.entries(incomingBudgets)) {
    if (!(cat in categoryBudgets)) {
      const val = Number(rawVal);
      if (Number.isFinite(val) && val >= 0) {
        categoryBudgets[cat] = val;
      }
    }
  }

  return {
    displayCurrency: VALID_CURRENCIES.has(raw.displayCurrency) ? raw.displayCurrency : "USD",
    theme: VALID_THEMES.has(raw.theme) ? raw.theme : "light",
    monthlyBudgetTotal: Number.isFinite(totalBudget) && totalBudget > 0 ? totalBudget : 1500,
    categoryBudgets,
  };
}

function createDefaultState() {
  return {
    ...normalizeSettings({}),
    paymentMethods: [
      { id: "pm-1", label: "Mercury SaaS Virtual", brand: "Visa", last4: "8819", expiry: "09/29" },
      { id: "pm-2", label: "Brex Corporate Gold", brand: "Mastercard", last4: "4242", expiry: "04/28" },
      { id: "pm-3", label: "Amex Business Platinum", brand: "Amex", last4: "1008", expiry: "11/28" },
    ],
    subscriptions: [
      {
        id: "sub-1",
        name: "Amazon Web Services",
        plan: "Production Cluster",
        category: "Cloud & Infra",
        amount: 284.5,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(2),
        status: "active",
        paymentId: "pm-1",
        autoRenew: true,
        seatsUsed: 6,
        seatsTotal: 6,
        color: "#f97316",
        notes: "Primary prod EKS + RDS spend. Reviewed monthly by infra lead.",
      },
      {
        id: "sub-2",
        name: "Vercel",
        plan: "Pro Team",
        category: "Cloud & Infra",
        amount: 100,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(9),
        status: "active",
        paymentId: "pm-1",
        autoRenew: true,
        seatsUsed: 4,
        seatsTotal: 5,
        color: "#0f172a",
        notes: "5 team seats at $20/mo each. Preview deployments enabled.",
      },
      {
        id: "sub-3",
        name: "Linear",
        plan: "Plus Workspace",
        category: "AI & Productivity",
        amount: 96,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(5),
        status: "active",
        paymentId: "pm-2",
        autoRenew: true,
        seatsUsed: 8,
        seatsTotal: 8,
        color: "#5e6ad2",
        notes: "Issue tracking & sprint roadmap across engineering and design.",
      },
      {
        id: "sub-4",
        name: "Cursor",
        plan: "Business",
        category: "AI & Productivity",
        amount: 160,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(1),
        status: "active",
        paymentId: "pm-2",
        autoRenew: true,
        seatsUsed: 4,
        seatsTotal: 4,
        color: "#0ea5e9",
        notes: "4 engineering seats ($40/seat). High daily utilization.",
      },
      {
        id: "sub-5",
        name: "Figma",
        plan: "Organization",
        category: "Design & Media",
        amount: 180,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(14),
        status: "active",
        paymentId: "pm-2",
        autoRenew: true,
        seatsUsed: 3,
        seatsTotal: 6,
        color: "#ec4899",
        notes: "3 unused editor seats identified during Q4 audit.",
      },
      {
        id: "sub-6",
        name: "Adobe Creative Cloud",
        plan: "All Apps",
        category: "Design & Media",
        amount: 59.99,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(19),
        status: "paused",
        paymentId: "pm-3",
        autoRenew: false,
        seatsUsed: 1,
        seatsTotal: 1,
        color: "#dc2626",
        notes: "Paused during off-season brand sprint.",
      },
      {
        id: "sub-7",
        name: "1Password",
        plan: "Teams Starter",
        category: "DevTools & Security",
        amount: 239.4,
        currency: "USD",
        cycle: "annual",
        nextDate: isoDaysFromNow(24),
        status: "active",
        paymentId: "pm-1",
        autoRenew: true,
        seatsUsed: 9,
        seatsTotal: 10,
        color: "#0284c7",
        notes: "Annual vault & SSO bundle.",
      },
      {
        id: "sub-8",
        name: "GitHub",
        plan: "Team Plan",
        category: "DevTools & Security",
        amount: 84,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(6),
        status: "active",
        paymentId: "pm-1",
        autoRenew: true,
        seatsUsed: 7,
        seatsTotal: 7,
        color: "#334155",
        notes: "Includes Actions minutes & Dependabot alerts.",
      },
      {
        id: "sub-9",
        name: "Datadog",
        plan: "Pro APM Trial",
        category: "DevTools & Security",
        amount: 145,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(3),
        status: "trial",
        paymentId: "pm-1",
        autoRenew: true,
        seatsUsed: 2,
        seatsTotal: 5,
        color: "#7c3aed",
        notes: "Evaluate trace retention before trial converts to paid.",
      },
      {
        id: "sub-10",
        name: "QuickBooks Online",
        plan: "Plus",
        category: "Finance & Ops",
        amount: 270,
        currency: "USD",
        cycle: "quarterly",
        nextDate: isoDaysFromNow(12),
        status: "active",
        paymentId: "pm-3",
        autoRenew: true,
        seatsUsed: 2,
        seatsTotal: 5,
        color: "#16a34a",
        notes: "Quarterly bookkeeping & contractor 1099 filings.",
      },
      {
        id: "sub-11",
        name: "Notion",
        plan: "Plus Workspace",
        category: "AI & Productivity",
        amount: 72,
        currency: "EUR",
        cycle: "monthly",
        nextDate: isoDaysFromNow(16),
        status: "active",
        paymentId: "pm-2",
        autoRenew: true,
        seatsUsed: 6,
        seatsTotal: 8,
        color: "#475569",
        notes: "Company wiki and onboarding docs.",
      },
      {
        id: "sub-12",
        name: "Spotify Family",
        plan: "Office Lounge",
        category: "Entertainment",
        amount: 19.99,
        currency: "USD",
        cycle: "monthly",
        nextDate: isoDaysFromNow(21),
        status: "cancelled",
        paymentId: "pm-3",
        autoRenew: false,
        seatsUsed: 1,
        seatsTotal: 6,
        color: "#22c55e",
        notes: "Cancelled after studio relocation.",
      },
    ],
  };
}

function escapeCsvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function cloneData(value) {
  return JSON.parse(JSON.stringify(value));
}

export class StorageManager {
  /**
   * @param {string} [storageKey]
   */
  constructor(storageKey = DEFAULT_STORAGE_KEY) {
    this._storageKey = storageKey;
    this._state = this._loadState();
  }

  _getStorage() {
    try {
      return typeof globalThis !== "undefined" && globalThis.localStorage
        ? globalThis.localStorage
        : null;
    } catch {
      return null;
    }
  }

  _loadState() {
    const store = this._getStorage();
    if (!store) {
      return createDefaultState();
    }

    try {
      const raw = store.getItem(this._storageKey);
      if (!raw) {
        const defaults = createDefaultState();
        this._persistState(defaults);
        return defaults;
      }

      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== "object" ||
        !Array.isArray(parsed.subscriptions) ||
        !Array.isArray(parsed.paymentMethods)
      ) {
        const defaults = createDefaultState();
        this._persistState(defaults);
        return defaults;
      }

      const paymentMethods = parsed.paymentMethods.length > 0
        ? parsed.paymentMethods.map(normalizePaymentMethod)
        : createDefaultState().paymentMethods;
      const validPaymentIds = new Set(paymentMethods.map((pm) => pm.id));

      const subscriptions = parsed.subscriptions.map((rawSub) => {
        const normalized = normalizeSubscription(rawSub);
        if (normalized.paymentId && !validPaymentIds.has(normalized.paymentId)) {
          normalized.paymentId = "";
        }
        return normalized;
      });

      return {
        ...normalizeSettings(parsed),
        paymentMethods,
        subscriptions,
      };
    } catch {
      const defaults = createDefaultState();
      this._persistState(defaults);
      return defaults;
    }
  }

  _persistState(nextState = this._state) {
    const store = this._getStorage();
    if (!store) return;
    try {
      store.setItem(this._storageKey, JSON.stringify(nextState));
    } catch {
      // Ignore storage quota or private-mode errors gracefully
    }
  }

  getSubscriptions() {
    return cloneData(this._state.subscriptions);
  }

  addSubscription(subData) {
    const validPaymentIds = new Set(this._state.paymentMethods.map((pm) => pm.id));
    const normalized = normalizeSubscription({ ...subData, id: undefined });
    if (normalized.paymentId && !validPaymentIds.has(normalized.paymentId)) {
      normalized.paymentId = "";
    }
    this._state.subscriptions.unshift(normalized);
    this._persistState();
    return cloneData(normalized);
  }

  updateSubscription(id, data) {
    const idx = this._state.subscriptions.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new Error(`Subscription not found: ${id}`);
    }
    const existing = this._state.subscriptions[idx];
    const validPaymentIds = new Set(this._state.paymentMethods.map((pm) => pm.id));
    const normalized = normalizeSubscription({ ...existing, ...data, id });
    if (normalized.paymentId && !validPaymentIds.has(normalized.paymentId)) {
      normalized.paymentId = "";
    }
    this._state.subscriptions[idx] = normalized;
    this._persistState();
    return cloneData(normalized);
  }

  deleteSubscription(id) {
    const initialLen = this._state.subscriptions.length;
    this._state.subscriptions = this._state.subscriptions.filter((s) => s.id !== id);
    if (this._state.subscriptions.length === initialLen) {
      return false;
    }
    this._persistState();
    return true;
  }

  getPaymentMethods() {
    return cloneData(this._state.paymentMethods);
  }

  addPaymentMethod(cardData) {
    const normalized = normalizePaymentMethod({ ...cardData, id: undefined });
    this._state.paymentMethods.push(normalized);
    this._persistState();
    return cloneData(normalized);
  }

  deletePaymentMethod(id) {
    if (this._state.paymentMethods.length <= 1) {
      throw new Error("Keep at least one payment method");
    }
    const initialLen = this._state.paymentMethods.length;
    this._state.paymentMethods = this._state.paymentMethods.filter((pm) => pm.id !== id);
    if (this._state.paymentMethods.length === initialLen) {
      return false;
    }
    this._state.subscriptions.forEach((sub) => {
      if (sub.paymentId === id) {
        sub.paymentId = "";
      }
    });
    this._persistState();
    return true;
  }

  getSettings() {
    return cloneData({
      displayCurrency: this._state.displayCurrency,
      theme: this._state.theme,
      monthlyBudgetTotal: this._state.monthlyBudgetTotal,
      categoryBudgets: this._state.categoryBudgets,
    });
  }

  saveSettings(settings) {
    const merged = normalizeSettings({
      ...this.getSettings(),
      ...(settings || {}),
    });
    this._state.displayCurrency = merged.displayCurrency;
    this._state.theme = merged.theme;
    this._state.monthlyBudgetTotal = merged.monthlyBudgetTotal;
    this._state.categoryBudgets = merged.categoryBudgets;
    this._persistState();
    return cloneData(merged);
  }

  resetToDefaults({ preserveTheme = true } = {}) {
    const currentTheme = this._state.theme;
    this._state = createDefaultState();
    if (preserveTheme) {
      this._state.theme = currentTheme;
    }
    this._persistState();
    return cloneData(this._state);
  }

  /**
   * Generates an RFC-4180 escaped CSV string from stored subscriptions.
   * Accepts an optional map of subscriptionId -> monthly USD amount so
   * financial normalization stays inside AnalyticsEngine.
   *
   * @param {Record<string, number>} [monthlyUsdById]
   * @returns {string}
   */
  exportToCSV(monthlyUsdById = {}) {
    const headers = [
      "Name",
      "Plan",
      "Category",
      "Status",
      "Amount",
      "Currency",
      "Cycle",
      "Monthly_USD",
      "Next_Renewal",
      "Seats_Used",
      "Seats_Total",
      "Auto_Renew",
    ];

    const rows = this._state.subscriptions.map((sub) => {
      const monthlyUsd = Object.prototype.hasOwnProperty.call(monthlyUsdById, sub.id)
        ? Number(monthlyUsdById[sub.id]).toFixed(2)
        : Number(sub.amount).toFixed(2);

      return [
        sub.name,
        sub.plan,
        sub.category,
        sub.status,
        sub.amount,
        sub.currency,
        sub.cycle,
        monthlyUsd,
        sub.nextDate,
        sub.seatsUsed,
        sub.seatsTotal,
        sub.autoRenew ? "Yes" : "No",
      ];
    });

    return [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(","))
      .join("\r\n");
  }
}
