/**
 * Module 2: AnalyticsEngine (Deep Module — Business Logic & Math)
 *
 * Encapsulates all financial math, billing cycle normalization, multi-currency
 * conversion, date parsing/projection, budget comparisons, savings metrics,
 * insights generation, and filtering/sorting logic behind a clean public API.
 */

export const CURRENCY_META = Object.freeze({
  USD: { symbol: "$", rateFromUSD: 1 },
  EUR: { symbol: "€", rateFromUSD: 0.92 },
  GBP: { symbol: "£", rateFromUSD: 0.79 },
});

export const CATEGORIES = Object.freeze([
  { id: "Cloud & Infra", color: "#4f46e5" },
  { id: "AI & Productivity", color: "#0ea5e9" },
  { id: "Design & Media", color: "#ec4899" },
  { id: "DevTools & Security", color: "#10b981" },
  { id: "Finance & Ops", color: "#f59e0b" },
  { id: "Entertainment", color: "#8b5cf6" },
]);

const CYCLE_LABELS = Object.freeze({
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Annual",
});

const CYCLE_SHORTS = Object.freeze({
  weekly: "/wk",
  monthly: "/mo",
  quarterly: "/qtr",
  annual: "/yr",
});

function isActiveOrTrial(sub) {
  return Boolean(sub && (sub.status === "active" || sub.status === "trial"));
}

function parseIsoDateParts(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate || "")) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return { y, m, d };
}

export class AnalyticsEngine {
  getCategories() {
    return CATEGORIES;
  }

  getCurrencies() {
    return Object.keys(CURRENCY_META);
  }

  getCurrentYearMonth() {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }

  getTodayIso() {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  getDefaultNextRenewalDate(daysFromNow = 14) {
    const dt = new Date();
    dt.setHours(12, 0, 0, 0);
    dt.setDate(dt.getDate() + daysFromNow);
    return dt.toISOString().slice(0, 10);
  }

  convertCurrency(amount, fromCurrency = "USD", toCurrency = "USD") {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount)) return 0;
    const fromRate = (CURRENCY_META[fromCurrency] || CURRENCY_META.USD).rateFromUSD;
    const toRate = (CURRENCY_META[toCurrency] || CURRENCY_META.USD).rateFromUSD;
    return (numericAmount / fromRate) * toRate;
  }

  formatMoney(amount, currency = "USD") {
    const curr = CURRENCY_META[currency] ? currency : "USD";
    const meta = CURRENCY_META[curr];
    const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    return meta.symbol + num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  toMonthlyAmount(sub, targetCurrency) {
    if (!sub) return 0;
    const destCurrency = targetCurrency || sub.currency || "USD";
    const converted = this.convertCurrency(sub.amount, sub.currency || "USD", destCurrency);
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

  toAnnualAmount(sub, targetCurrency) {
    return this.toMonthlyAmount(sub, targetCurrency) * 12;
  }

  cycleLabel(cycle) {
    return CYCLE_LABELS[cycle] || "Monthly";
  }

  cycleShort(cycle) {
    return CYCLE_SHORTS[cycle] || "/mo";
  }

  daysUntil(isoDate) {
    const parts = parseIsoDateParts(isoDate);
    if (!parts) return 999;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(parts.y, parts.m - 1, parts.d);
    return Math.round((target - today) / 86400000);
  }

  formatDate(isoDate) {
    const parts = parseIsoDateParts(isoDate);
    if (!parts) return "—";
    const dt = new Date(parts.y, parts.m - 1, parts.d);
    return dt.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  advanceRenewalDate(isoDate, cycle) {
    const parts = parseIsoDateParts(isoDate) || parseIsoDateParts(this.getTodayIso());
    const dt = new Date(parts.y, parts.m - 1, parts.d);
    if (cycle === "weekly") dt.setDate(dt.getDate() + 7);
    else if (cycle === "quarterly") dt.setMonth(dt.getMonth() + 3);
    else if (cycle === "annual") dt.setFullYear(dt.getFullYear() + 1);
    else dt.setMonth(dt.getMonth() + 1);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  getInitials(name) {
    const words = String(name || "?").trim().split(/\s+/);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return words[0].slice(0, 2).toUpperCase();
  }

  renewalDaysInMonth(sub, year, month) {
    const parts = parseIsoDateParts(sub?.nextDate);
    if (!parts) return [];
    const { y, m, d: day } = parts;
    const start = Date.UTC(year, month, 1);
    const end = Date.UTC(year, month + 1, 1);
    const base = Date.UTC(y, m - 1, day);

    if (sub.autoRenew === false) {
      return base >= start && base < end ? [day] : [];
    }

    if (sub.cycle === "weekly") {
      const week = 7 * 86400000;
      let date = base + Math.max(0, Math.ceil((start - base) / week)) * week;
      const days = [];
      while (date < end) {
        days.push(new Date(date).getUTCDate());
        date += week;
      }
      return days;
    }

    const interval = { monthly: 1, quarterly: 3, annual: 12 }[sub.cycle];
    if (!interval) {
      return base >= start && base < end ? [day] : [];
    }

    const diff = (year - y) * 12 + month - (m - 1);
    if (diff >= 0 && diff % interval === 0) {
      const lastDayOfTargetMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      return [Math.min(day, lastDayOfTargetMonth)];
    }
    return [];
  }

  generateBillingHistory(sub) {
    const items = [];
    const baseDateStr = parseIsoDateParts(sub?.nextDate) ? sub.nextDate : this.getTodayIso();
    const base = new Date(`${baseDateStr}T12:00:00`);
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

  // ── Primary Analytics Public API ──────────────────────────────────────────

  calculateMonthlySpend(subs = [], currency = "USD") {
    if (!Array.isArray(subs)) return 0;
    return subs
      .filter(isActiveOrTrial)
      .reduce((sum, sub) => sum + this.toMonthlyAmount(sub, currency), 0);
  }

  calculateAnnualSpend(subs = [], currency = "USD") {
    return this.calculateMonthlySpend(subs, currency) * 12;
  }

  getCategoryBreakdown(subs = [], currency = "USD") {
    const active = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    const totals = CATEGORIES.map((cat) => {
      const value = active
        .filter((s) => s.category === cat.id)
        .reduce((sum, s) => sum + this.toMonthlyAmount(s, currency), 0);
      return {
        id: cat.id,
        color: cat.color,
        value,
        formattedValue: this.formatMoney(value, currency),
      };
    })
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);

    const grandTotal = totals.reduce((sum, item) => sum + item.value, 0);
    const categories = totals.map((item) => {
      const ratio = grandTotal > 0 ? item.value / grandTotal : 0;
      return {
        ...item,
        ratio,
        percentage: Math.round(ratio * 100),
      };
    });

    return {
      grandTotal,
      formattedGrandTotal: this.formatMoney(grandTotal, currency),
      categories,
    };
  }

  getUpcomingRenewals(subs = [], days = 7, currency = "USD") {
    const active = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    const dueWithinWindow = active
      .filter((s) => {
        const d = this.daysUntil(s.nextDate);
        return d >= 0 && d <= days;
      })
      .sort((a, b) => this.daysUntil(a.nextDate) - this.daysUntil(b.nextDate));

    const totalDue = dueWithinWindow.reduce(
      (sum, s) => sum + this.convertCurrency(s.amount, s.currency, currency),
      0
    );

    const items = dueWithinWindow.map((sub) => {
      const converted = this.convertCurrency(sub.amount, sub.currency, currency);
      return {
        ...sub,
        daysUntilRenewal: this.daysUntil(sub.nextDate),
        convertedAmount: converted,
        formattedAmount: this.formatMoney(converted, currency),
        formattedDate: this.formatDate(sub.nextDate),
        initials: this.getInitials(sub.name),
      };
    });

    return {
      count: items.length,
      totalDue,
      formattedTotalDue: this.formatMoney(totalDue, currency),
      items,
    };
  }

  getUpcomingSorted(subs = [], limit = 6, currency = "USD") {
    const active = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    return active
      .slice()
      .sort((a, b) => this.daysUntil(a.nextDate) - this.daysUntil(b.nextDate))
      .slice(0, limit)
      .map((sub) => {
        const amt = this.convertCurrency(sub.amount, sub.currency, currency);
        return {
          ...sub,
          daysUntilRenewal: this.daysUntil(sub.nextDate),
          formattedAmount: this.formatMoney(amt, currency),
          formattedDate: this.formatDate(sub.nextDate),
          initials: this.getInitials(sub.name),
        };
      });
  }

  getBudgetStatus(subs = [], budgetConfig = {}, currency = "USD") {
    const active = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    const totalMonthly = this.calculateMonthlySpend(active, currency);

    let categoryBudgets = {};
    let totalBudgetInUSD = 1500;
    if (typeof budgetConfig === "number") {
      totalBudgetInUSD = Math.max(0, budgetConfig);
    } else if (budgetConfig && typeof budgetConfig === "object") {
      categoryBudgets = budgetConfig.categoryBudgets || {};
      const catSum = Object.values(categoryBudgets).reduce((a, b) => a + Number(b || 0), 0);
      totalBudgetInUSD = catSum || Number(budgetConfig.monthlyBudgetTotal) || 1500;
    }

    const budgetCap = this.convertCurrency(totalBudgetInUSD, "USD", currency);
    const pct = budgetCap > 0 ? Math.min(100, Math.round((totalMonthly / budgetCap) * 100)) : 0;
    const diff = budgetCap - totalMonthly;
    const status = totalMonthly > budgetCap ? "danger" : pct >= 85 ? "warning" : "";

    const categories = CATEGORIES.map((cat) => {
      const cap = Number(categoryBudgets[cat.id] || 0);
      const spend = active
        .filter((s) => s.category === cat.id)
        .reduce((sum, s) => sum + this.toMonthlyAmount(s, currency), 0);
      const catPct = cap > 0 ? Math.min(100, Math.round((spend / cap) * 100)) : 0;
      const barClass = spend > cap ? "danger" : catPct >= 85 ? "warning" : "";
      return {
        id: cat.id,
        color: cat.color,
        cap,
        spend,
        formattedSpend: this.formatMoney(spend, currency),
        pct: catPct,
        barClass,
      };
    });

    return {
      totalMonthly,
      formattedTotalMonthly: this.formatMoney(totalMonthly, currency),
      budgetCap,
      formattedBudgetCap: this.formatMoney(budgetCap, currency),
      percentage: pct,
      remaining: diff,
      noteText:
        diff >= 0
          ? `${this.formatMoney(diff, currency)} remaining this month (${pct}%)`
          : `${this.formatMoney(Math.abs(diff), currency)} over monthly cap`,
      status,
      categories,
    };
  }

  calculatePotentialSavings(subs = [], currency = "USD") {
    const active = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    const unusedSeatsSubs = active.filter(
      (s) => Number(s.seatsTotal) > 0 && Number(s.seatsUsed) < Number(s.seatsTotal)
    );
    const unusedSeats = unusedSeatsSubs.reduce(
      (sum, s) => sum + (Number(s.seatsTotal) - Number(s.seatsUsed)),
      0
    );
    const monthlySavings = unusedSeatsSubs.reduce((sum, s) => {
      const ratio = (Number(s.seatsTotal) - Number(s.seatsUsed)) / Number(s.seatsTotal);
      return sum + this.toMonthlyAmount(s, currency) * ratio;
    }, 0);

    return {
      monthlySavings,
      formattedMonthlySavings: this.formatMoney(monthlySavings, currency),
      unusedSeats,
      affectedPlansCount: unusedSeatsSubs.length,
    };
  }

  getOverviewSummary(subs = [], currency = "USD") {
    const allSubs = Array.isArray(subs) ? subs : [];
    const active = allSubs.filter(isActiveOrTrial);
    const monthlySpend = this.calculateMonthlySpend(allSubs, currency);
    const annualSpend = monthlySpend * 12;
    const upcoming7 = this.getUpcomingRenewals(allSubs, 7, currency);
    const savings = this.calculatePotentialSavings(allSubs, currency);

    return {
      activeCount: active.length,
      trialCount: allSubs.filter((s) => s.status === "trial").length,
      pausedCount: allSubs.filter((s) => s.status === "paused").length,
      formattedMonthlySpend: this.formatMoney(monthlySpend, currency),
      formattedAnnualSpend: this.formatMoney(annualSpend, currency),
      upcoming7,
      savings,
      upcomingList: this.getUpcomingSorted(allSubs, 6, currency),
      topPlans: this.getTopPlans(allSubs, 5, currency),
      forecast: this.getSixMonthForecast(allSubs, currency),
      categoryBreakdown: this.getCategoryBreakdown(allSubs, currency),
    };
  }

  getTopPlans(subs = [], limit = 5, currency = "USD") {
    const active = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    return active
      .slice()
      .sort((a, b) => this.toMonthlyAmount(b, currency) - this.toMonthlyAmount(a, currency))
      .slice(0, limit)
      .map((sub) => {
        const monthly = this.toMonthlyAmount(sub, currency);
        const totalSeats = Number(sub.seatsTotal) || 1;
        const usedSeats = Number(sub.seatsUsed) || 1;
        const seatPct = totalSeats > 0 ? Math.round((usedSeats / totalSeats) * 100) : 100;
        return {
          ...sub,
          formattedMonthly: this.formatMoney(monthly, currency),
          seatsUsed: usedSeats,
          seatsTotal: totalSeats,
          seatPct,
          fillClass: seatPct < 60 ? "warning" : "success",
        };
      });
  }

  getSixMonthForecast(subs = [], currency = "USD") {
    const active = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    const now = new Date();
    const series = Array.from({ length: 6 }, (_, offset) => {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const label = d.toLocaleDateString("en-US", { month: "short" });
      const value = active.reduce(
        (sum, sub) =>
          sum +
          this.renewalDaysInMonth(sub, d.getFullYear(), d.getMonth()).length *
            this.convertCurrency(sub.amount, sub.currency, currency),
        0
      );
      return {
        label,
        value,
        formattedValue: this.formatMoney(value, currency),
        compactValue: this.formatMoney(value, currency).replace(/\.00$/, ""),
        isCurrent: offset === 0,
      };
    });

    const highestValue = Math.max(0, ...series.map((s) => s.value));
    const maxVal = highestValue > 0 ? highestValue * 1.25 : 1;
    const axisTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      ratio,
      label: this.formatMoney(maxVal * ratio, currency).replace(/\.00$/, ""),
    }));

    return { series, maxVal, axisTicks };
  }

  getCalendarMonthData(subs = [], year, month, currency = "USD") {
    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const monthName = firstDay.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const todayIso = this.getTodayIso();

    const activeSubs = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    const eventsByDay = {};
    let monthTotal = 0;

    activeSubs.forEach((s) => {
      this.renewalDaysInMonth(s, year, month).forEach((day) => {
        (eventsByDay[day] ||= []).push(s);
        monthTotal += this.convertCurrency(s.amount, s.currency, currency);
      });
    });

    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
    const cells = [];

    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startWeekday + 1;
      let cellDay = dayNum;
      let outside = false;
      let iso = "";

      if (dayNum <= 0) {
        cellDay = prevMonthDays + dayNum;
        outside = true;
      } else if (dayNum > daysInMonth) {
        cellDay = dayNum - daysInMonth;
        outside = true;
      } else {
        const mm = String(month + 1).padStart(2, "0");
        const dd = String(dayNum).padStart(2, "0");
        iso = `${year}-${mm}-${dd}`;
      }

      const evts = !outside ? eventsByDay[dayNum] || [] : [];
      cells.push({
        cellDay,
        outside,
        isToday: iso === todayIso,
        events: evts.map((s) => {
          const amt = this.convertCurrency(s.amount, s.currency, currency);
          const formatted = this.formatMoney(amt, currency);
          return {
            id: s.id,
            name: s.name,
            color: s.color || "#4f46e5",
            formattedAmount: formatted,
            compactAmount: formatted.replace(/\.00$/, ""),
          };
        }),
      });
    }

    const activeSubscriptions = activeSubs
      .slice()
      .sort((a, b) => (a.nextDate || "9999").localeCompare(b.nextDate || "9999"))
      .map((sub) => ({
        id: sub.id,
        name: sub.name,
        cycleLabel: this.cycleLabel(sub.cycle),
        formattedNextDate: sub.nextDate ? this.formatDate(sub.nextDate) : "No date set",
        formattedAmount: this.formatMoney(
          this.convertCurrency(sub.amount, sub.currency, currency),
          currency
        ),
      }));

    return {
      monthName,
      formattedMonthTotal: this.formatMoney(monthTotal, currency),
      cells,
      activeSubscriptions,
    };
  }

  getPaymentMethodSummaries(subs = [], paymentMethods = [], currency = "USD") {
    const active = Array.isArray(subs) ? subs.filter(isActiveOrTrial) : [];
    return (paymentMethods || []).map((pm) => {
      const linked = active.filter((s) => s.paymentId === pm.id);
      const monthlySum = linked.reduce((sum, s) => sum + this.toMonthlyAmount(s, currency), 0);
      return {
        ...pm,
        activeCount: linked.length,
        monthlySum,
        formattedMonthlySum: this.formatMoney(monthlySum, currency),
      };
    });
  }

  getInsights(subs = [], budgetConfig = {}, currency = "USD") {
    const allSubs = Array.isArray(subs) ? subs : [];
    const activeSubs = allSubs.filter(isActiveOrTrial);
    const categoryBudgets = (budgetConfig && budgetConfig.categoryBudgets) || {};
    const insights = [];

    // 1. Trials ending within 7 days
    allSubs
      .filter((s) => s.status === "trial")
      .forEach((s) => {
        const d = this.daysUntil(s.nextDate);
        if (d >= 0 && d <= 7) {
          insights.push({
            id: `trial-${s.id}`,
            subId: s.id,
            severity: "danger",
            tag: "Trial Ending",
            title: `${s.name} trial converts ${d === 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"}`}`,
            description: `Auto-renew is ${s.autoRenew ? "enabled" : "off"} for ${this.formatMoney(
              this.convertCurrency(s.amount, s.currency, currency),
              currency
            )}${this.cycleShort(s.cycle)}. Review usage before ${this.formatDate(s.nextDate)}.`,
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
          const monthly = this.toMonthlyAmount(s, currency);
          const estSavings = monthly * wasteRatio;
          insights.push({
            id: `seats-${s.id}`,
            subId: s.id,
            severity: "warning",
            tag: "Seat Optimization",
            title: `${unused} unused seat${unused > 1 ? "s" : ""} on ${s.name}`,
            description: `Only ${s.seatsUsed} of ${s.seatsTotal} paid seats are assigned. Reclaiming them could save ~${this.formatMoney(
              estSavings,
              currency
            )}/mo.`,
            actionLabel: "Review Seats",
          });
        }
      }
    });

    // 3. Category budget warnings (>= 85% of cap)
    CATEGORIES.forEach((cat) => {
      const cap = Number(categoryBudgets[cat.id] || 0);
      if (cap <= 0) return;
      const spend = activeSubs
        .filter((s) => s.category === cat.id)
        .reduce((sum, s) => sum + this.toMonthlyAmount(s, currency), 0);
      const pct = (spend / cap) * 100;
      if (pct >= 85) {
        insights.push({
          id: `budget-${cat.id}`,
          severity: pct >= 100 ? "danger" : "warning",
          tag: pct >= 100 ? "Over Budget" : "Budget Alert",
          title: `${cat.id} at ${Math.round(pct)}% of monthly cap`,
          description: `Current recurring spend is ${this.formatMoney(
            spend,
            currency
          )}/mo against a ${this.formatMoney(cap, currency)} budget cap.`,
          actionView: "billing",
          actionLabel: "Adjust Budget",
        });
      }
    });

    // 4. Annual billing discount opportunity for high monthly spend
    const monthlyCandidates = activeSubs.filter(
      (s) => s.cycle === "monthly" && this.toMonthlyAmount(s, currency) >= 60
    );
    if (monthlyCandidates.length > 0) {
      const totalMonthly = monthlyCandidates.reduce(
        (sum, s) => sum + this.toMonthlyAmount(s, currency),
        0
      );
      const estAnnualSave = totalMonthly * 12 * 0.16;
      insights.push({
        id: "annual-switch",
        severity: "success",
        tag: "Annual Savings",
        title: `Switch ${monthlyCandidates.length} monthly tools to annual billing`,
        description: `Switching top monthly tools (${monthlyCandidates
          .slice(0, 3)
          .map((s) => s.name)
          .join(", ")}) typically saves 15–20%, or roughly ${this.formatMoney(
          estAnnualSave,
          currency
        )}/yr.`,
        actionView: "subscriptions",
        actionLabel: "View Monthly Plans",
      });
    }

    return insights;
  }

  filterAndSortSubscriptions(subs = [], filters = {}, paymentMethods = [], currency = "USD") {
    const allSubs = Array.isArray(subs) ? subs : [];
    const query = (filters.search || "").trim().toLowerCase();
    const statusFilter = filters.statusFilter || "all";
    const categoryFilter = filters.categoryFilter || "all";
    const cycleFilter = filters.cycleFilter || "all";
    const sortBy = filters.sortBy || "next-date";
    const paymentMap = Object.fromEntries((paymentMethods || []).map((p) => [p.id, p]));

    const filtered = allSubs
      .filter((s) => {
        if (statusFilter !== "all" && s.status !== statusFilter) return false;
        if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
        if (cycleFilter !== "all" && s.cycle !== cycleFilter) return false;
        if (query) {
          const hay = `${s.name} ${s.plan} ${s.category} ${s.notes || ""}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "amount-desc") return this.toMonthlyAmount(b, currency) - this.toMonthlyAmount(a, currency);
        if (sortBy === "amount-asc") return this.toMonthlyAmount(a, currency) - this.toMonthlyAmount(b, currency);
        if (sortBy === "name") return a.name.localeCompare(b.name);
        return this.daysUntil(a.nextDate) - this.daysUntil(b.nextDate);
      });

    const counts = {
      all: allSubs.length,
      active: allSubs.filter((s) => s.status === "active").length,
      trial: allSubs.filter((s) => s.status === "trial").length,
      paused: allSubs.filter((s) => s.status === "paused").length,
      cancelled: allSubs.filter((s) => s.status === "cancelled").length,
    };

    const filteredMonthlyTotal = filtered
      .filter(isActiveOrTrial)
      .reduce((sum, s) => sum + this.toMonthlyAmount(s, currency), 0);

    const items = filtered.map((s) => {
      const billed = this.convertCurrency(s.amount, s.currency, currency);
      const monthly = this.toMonthlyAmount(s, currency);
      const pm = paymentMap[s.paymentId];
      return {
        ...s,
        initials: this.getInitials(s.name),
        formattedBilled: this.formatMoney(billed, currency),
        formattedMonthly: this.formatMoney(monthly, currency),
        cycleShort: this.cycleShort(s.cycle),
        formattedNextDate: this.formatDate(s.nextDate),
        daysUntilRenewal: this.daysUntil(s.nextDate),
        paymentCardLabel: pm ? `${pm.brand} •••• ${pm.last4}` : null,
      };
    });

    return {
      items,
      counts,
      formattedFilteredMonthlyTotal: this.formatMoney(filteredMonthlyTotal, currency),
    };
  }

  getSubscriptionDetail(sub, paymentMethods = [], currency = "USD") {
    if (!sub) return null;
    const billed = this.convertCurrency(sub.amount, sub.currency, currency);
    const monthly = this.toMonthlyAmount(sub, currency);
    const annual = this.toAnnualAmount(sub, currency);
    const pm = (paymentMethods || []).find((p) => p.id === sub.paymentId);
    const history = this.generateBillingHistory(sub).map((h) => ({
      formattedDate: this.formatDate(h.date),
      status: h.status,
      formattedAmount: this.formatMoney(
        this.convertCurrency(h.amount, h.currency, currency),
        currency
      ),
    }));

    return {
      ...sub,
      initials: this.getInitials(sub.name),
      formattedBilled: this.formatMoney(billed, currency),
      cycleShort: this.cycleShort(sub.cycle),
      formattedMonthly: this.formatMoney(monthly, currency),
      formattedAnnual: this.formatMoney(annual, currency),
      formattedNextDate: this.formatDate(sub.nextDate),
      paymentDisplay: pm ? `${pm.label} (•••• ${pm.last4})` : "Unassigned",
      originalMoneyDisplay: `${this.formatMoney(sub.amount, sub.currency)} (${sub.currency})`,
      billingHistory: history,
    };
  }

  getMonthlyUsdMap(subs = []) {
    const map = {};
    (subs || []).forEach((s) => {
      map[s.id] = this.toMonthlyAmount(s, "USD");
    });
    return map;
  }
}
