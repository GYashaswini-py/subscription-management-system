(function (global) {
  "use strict";

  const STORAGE_KEY = "cadence_sub_manager_v1";

  const CURRENCY_META = {
    USD: { symbol: "$", rateFromUSD: 1 },
    EUR: { symbol: "€", rateFromUSD: 0.92 },
    GBP: { symbol: "£", rateFromUSD: 0.79 },
  };

  const CATEGORIES = [
    { id: "Cloud & Infra", color: "#4f46e5" },
    { id: "AI & Productivity", color: "#0ea5e9" },
    { id: "Design & Media", color: "#ec4899" },
    { id: "DevTools & Security", color: "#10b981" },
    { id: "Finance & Ops", color: "#f59e0b" },
    { id: "Entertainment", color: "#8b5cf6" },
  ];

  function isoDaysFromNow(days) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function createDefaultData() {
    return {
      displayCurrency: "USD",
      theme: "light",
      monthlyBudgetTotal: 1500,
      categoryBudgets: {
        "Cloud & Infra": 450,
        "AI & Productivity": 300,
        "Design & Media": 250,
        "DevTools & Security": 250,
        "Finance & Ops": 180,
        Entertainment: 100,
      },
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

  function convertCurrency(amount, fromCurrency, toCurrency) {
    const fromRate = (CURRENCY_META[fromCurrency] || CURRENCY_META.USD).rateFromUSD;
    const toRate = (CURRENCY_META[toCurrency] || CURRENCY_META.USD).rateFromUSD;
    const inUSD = Number(amount) / fromRate;
    return inUSD * toRate;
  }

  function formatMoney(amount, currency) {
    const curr = currency || "USD";
    const meta = CURRENCY_META[curr] || CURRENCY_META.USD;
    const num = Number(amount) || 0;
    return meta.symbol + num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function toMonthlyAmount(sub, targetCurrency) {
    const converted = convertCurrency(sub.amount, sub.currency || "USD", targetCurrency || sub.currency || "USD");
    switch (sub.cycle) {
      case "weekly":
        return converted * 4.3333;
      case "quarterly":
        return converted / 3;
      case "annual":
        return converted / 12;
      case "monthly":
      default:
        return converted;
    }
  }

  function toAnnualAmount(sub, targetCurrency) {
    return toMonthlyAmount(sub, targetCurrency) * 12;
  }

  function cycleLabel(cycle) {
    const map = {
      weekly: "Weekly",
      monthly: "Monthly",
      quarterly: "Quarterly",
      annual: "Annual",
    };
    return map[cycle] || "Monthly";
  }

  function cycleShort(cycle) {
    const map = { weekly: "/wk", monthly: "/mo", quarterly: "/qtr", annual: "/yr" };
    return map[cycle] || "/mo";
  }

  function daysUntil(isoDate) {
    if (!isoDate) return 999;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [y, m, d] = isoDate.split("-").map(Number);
    const target = new Date(y, (m || 1) - 1, d || 1);
    return Math.round((target - today) / 86400000);
  }

  function formatDate(isoDate) {
    if (!isoDate) return "—";
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function advanceRenewalDate(isoDate, cycle) {
    const [y, m, d] = (isoDate || isoDaysFromNow(0)).split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    if (cycle === "weekly") dt.setDate(dt.getDate() + 7);
    else if (cycle === "quarterly") dt.setMonth(dt.getMonth() + 3);
    else if (cycle === "annual") dt.setFullYear(dt.getFullYear() + 1);
    else dt.setMonth(dt.getMonth() + 1);
    return dt.toISOString().slice(0, 10);
  }

  function getInitials(name) {
    const words = String(name || "?").trim().split(/\s+/);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return words[0].slice(0, 2).toUpperCase();
  }

  function getCategoryColor(catId) {
    const found = CATEGORIES.find((c) => c.id === catId);
    return found ? found.color : "#64748b";
  }

  function generateBillingHistory(sub) {
    const items = [];
    const base = new Date((sub.nextDate || isoDaysFromNow(0)) + "T12:00:00");
    const stepMonths = sub.cycle === "annual" ? 12 : sub.cycle === "quarterly" ? 3 : 1;
    const count = sub.cycle === "annual" ? 2 : 4;
    for (let i = 1; i <= count; i++) {
      const d = new Date(base);
      if (sub.cycle === "weekly") d.setDate(d.getDate() - 7 * i);
      else d.setMonth(d.getMonth() - stepMonths * i);
      items.push({
        date: d.toISOString().slice(0, 10),
        amount: sub.amount,
        currency: sub.currency || "USD",
        status: sub.status === "trial" && i === 1 ? "Trial Started" : "Paid",
      });
    }
    return items;
  }

  function computeInsights(state) {
    const curr = state.displayCurrency || "USD";
    const insights = [];
    const activeSubs = state.subscriptions.filter((s) => s.status === "active" || s.status === "trial");

    // 1. Trials ending within 7 days
    state.subscriptions
      .filter((s) => s.status === "trial")
      .forEach((s) => {
        const d = daysUntil(s.nextDate);
        if (d >= 0 && d <= 7) {
          insights.push({
            id: "trial-" + s.id,
            subId: s.id,
            severity: "danger",
            tag: "Trial Ending",
            title: `${s.name} trial converts in ${d === 0 ? "today" : d + " day" + (d === 1 ? "" : "s")}`,
            description: `Auto-renew is ${s.autoRenew ? "enabled" : "off"} for ${formatMoney(convertCurrency(s.amount, s.currency, curr), curr)}${cycleShort(s.cycle)}. Review usage before ${formatDate(s.nextDate)}.`,
            actionLabel: "Inspect Trial",
          });
        }
      });

    // 2. Unused seats (> 25% unused and total >= 3)
    activeSubs.forEach((s) => {
      if (s.seatsTotal >= 3 && s.seatsUsed < s.seatsTotal) {
        const unused = s.seatsTotal - s.seatsUsed;
        const wasteRatio = unused / s.seatsTotal;
        if (wasteRatio >= 0.25) {
          const monthly = toMonthlyAmount(s, curr);
          const estSavings = monthly * wasteRatio;
          insights.push({
            id: "seats-" + s.id,
            subId: s.id,
            severity: "warning",
            tag: "Seat Optimization",
            title: `${unused} unused seat${unused > 1 ? "s" : ""} on ${s.name}`,
            description: `Only ${s.seatsUsed} of ${s.seatsTotal} paid seats are assigned. Reclaiming them could save ~${formatMoney(estSavings, curr)}/mo.`,
            actionLabel: "Review Seats",
          });
        }
      }
    });

    // 3. Category budget warnings (>= 85% of cap)
    CATEGORIES.forEach((cat) => {
      const cap = Number((state.categoryBudgets && state.categoryBudgets[cat.id]) || 0);
      if (cap <= 0) return;
      const spend = activeSubs
        .filter((s) => s.category === cat.id)
        .reduce((sum, s) => sum + toMonthlyAmount(s, curr), 0);
      const pct = (spend / cap) * 100;
      if (pct >= 85) {
        insights.push({
          id: "budget-" + cat.id,
          severity: pct >= 100 ? "danger" : "warning",
          tag: pct >= 100 ? "Over Budget" : "Budget Alert",
          title: `${cat.id} at ${Math.round(pct)}% of monthly cap`,
          description: `Current recurring spend is ${formatMoney(spend, curr)}/mo against a ${formatMoney(cap, curr)} budget cap.`,
          actionView: "billing",
          actionLabel: "Adjust Budget",
        });
      }
    });

    // 4. Annual billing discount opportunity for high monthly spend
    const monthlyCandidates = activeSubs.filter(
      (s) => s.cycle === "monthly" && toMonthlyAmount(s, curr) >= 60
    );
    if (monthlyCandidates.length > 0) {
      const totalMonthly = monthlyCandidates.reduce((sum, s) => sum + toMonthlyAmount(s, curr), 0);
      const estAnnualSave = totalMonthly * 12 * 0.16;
      insights.push({
        id: "annual-switch",
        severity: "success",
        tag: "Annual Savings",
        title: `Switch ${monthlyCandidates.length} monthly tools to annual billing`,
        description: `Switching top monthly tools (${monthlyCandidates.slice(0, 3).map((s) => s.name).join(", ")}) typically saves 15–20%, or roughly ${formatMoney(estAnnualSave, curr)}/yr.`,
        actionView: "subscriptions",
        actionLabel: "View Monthly Plans",
      });
    }

    return insights;
  }

  // Estimate renewal dates from the recorded next date, without inventing history.
  function renewalDaysInMonth(sub, year, month) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sub.nextDate || "")) return [];
    const [y, m, day] = sub.nextDate.split("-").map(Number);
    const start = Date.UTC(year, month, 1), end = Date.UTC(year, month + 1, 1);
    const base = Date.UTC(y, m - 1, day), parsed = new Date(base);
    if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== day) return [];
    if (sub.autoRenew === false) return base >= start && base < end ? [day] : [];
    if (sub.cycle === "weekly") {
      const week = 7 * 86400000;
      let date = base + Math.max(0, Math.ceil((start - base) / week)) * week;
      const days = [];
      while (date < end) { days.push(new Date(date).getUTCDate()); date += week; }
      return days;
    }
    const interval = { monthly: 1, quarterly: 3, annual: 12 }[sub.cycle];
    if (!interval) return base >= start && base < end ? [day] : [];
    const diff = (year - y) * 12 + month - (m - 1);
    return diff >= 0 && diff % interval === 0 ? [Math.min(day, new Date(Date.UTC(year, month + 1, 0)).getUTCDate())] : [];
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  global.Cadence = global.Cadence || {};
  global.Cadence.Data = {
    STORAGE_KEY,
    CURRENCY_META,
    CATEGORIES,
    createDefaultData,
    convertCurrency,
    formatMoney,
    toMonthlyAmount,
    toAnnualAmount,
    cycleLabel,
    cycleShort,
    daysUntil,
    formatDate,
    advanceRenewalDate,
    getInitials,
    getCategoryColor,
    generateBillingHistory,
    computeInsights,
    renewalDaysInMonth,
    escapeHtml,
  };
})(window);
