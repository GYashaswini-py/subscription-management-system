/**
 * Module 3b: app.js (Application Entry Point & Coordinator)
 *
 * Initializes StorageManager, AnalyticsEngine, and DOMController,
 * and wires user interactions between persistence, business logic, and UI.
 */

import { StorageManager } from "./StorageManager.js";
import { AnalyticsEngine } from "./AnalyticsEngine.js";
import { DOMController } from "./DOMController.js";

const storage = new StorageManager();
const analytics = new AnalyticsEngine();
const dom = new DOMController();

const { year: initialYear, month: initialMonth } = analytics.getCurrentYearMonth();

const uiState = {
  activeView: "overview",
  search: "",
  statusFilter: "all",
  categoryFilter: "all",
  cycleFilter: "all",
  sortBy: "next-date",
  subLayout: "table",
  calYear: initialYear,
  calMonth: initialMonth,
  drawerSubId: null,
};

function renderApp() {
  const subs = storage.getSubscriptions();
  const paymentMethods = storage.getPaymentMethods();
  const settings = storage.getSettings();
  const currency = settings.displayCurrency;

  const insights = analytics.getInsights(subs, settings, currency);
  const budgetStatus = analytics.getBudgetStatus(subs, settings, currency);

  dom.updateSidebar({
    activeCount: analytics.getOverviewSummary(subs, currency).activeCount,
    insightCount: insights.length,
    budgetStatus,
  });

  if (uiState.activeView === "overview") {
    dom.renderView("overview", {
      currency,
      summary: analytics.getOverviewSummary(subs, currency),
    });
  } else if (uiState.activeView === "subscriptions") {
    dom.renderView("subscriptions", {
      uiState: { ...uiState },
      categories: analytics.getCategories(),
      result: analytics.filterAndSortSubscriptions(subs, uiState, paymentMethods, currency),
    });
  } else if (uiState.activeView === "calendar") {
    dom.renderView("calendar", {
      calendar: analytics.getCalendarMonthData(subs, uiState.calYear, uiState.calMonth, currency),
    });
  } else if (uiState.activeView === "billing") {
    dom.renderView("billing", {
      currency,
      paymentSummaries: analytics.getPaymentMethodSummaries(subs, paymentMethods, currency),
      budgetStatus,
    });
  } else if (uiState.activeView === "insights") {
    dom.renderView("insights", { insights });
  }
}

function navigateTo(view) {
  uiState.activeView = view;
  dom.setActiveNavigation(view);
  renderApp();
}

function refreshDrawerIfOpen() {
  if (!uiState.drawerSubId) return;
  const sub = storage.getSubscriptions().find((s) => s.id === uiState.drawerSubId);
  if (!sub) {
    uiState.drawerSubId = null;
    dom.closeDrawer();
    return;
  }
  const settings = storage.getSettings();
  const detail = analytics.getSubscriptionDetail(
    sub,
    storage.getPaymentMethods(),
    settings.displayCurrency
  );
  dom.openDrawer(detail);
}

function init() {
  const settings = storage.getSettings();
  dom.applyTheme(settings.theme);
  dom.setCurrencySelect(settings.displayCurrency);

  dom.bindEvents({
    onNavigate: (view) => navigateTo(view),

    onSearchChange: (search) => {
      uiState.search = search;
      if (uiState.activeView !== "subscriptions" && search.trim().length > 0) {
        navigateTo("subscriptions");
      } else {
        renderApp();
      }
    },

    onFilterChange: (patch) => {
      Object.assign(uiState, patch);
      renderApp();
    },

    onFilterByCategory: (category) => {
      uiState.categoryFilter = category;
      uiState.statusFilter = "all";
      navigateTo("subscriptions");
    },

    onClearFilters: () => {
      uiState.search = "";
      uiState.statusFilter = "all";
      uiState.categoryFilter = "all";
      uiState.cycleFilter = "all";
      renderApp();
    },

    onCalendarStep: (delta) => {
      uiState.calMonth += delta;
      if (uiState.calMonth < 0) {
        uiState.calMonth = 11;
        uiState.calYear -= 1;
      } else if (uiState.calMonth > 11) {
        uiState.calMonth = 0;
        uiState.calYear += 1;
      }
      renderApp();
    },

    onCalendarToday: () => {
      const today = analytics.getCurrentYearMonth();
      uiState.calYear = today.year;
      uiState.calMonth = today.month;
      renderApp();
    },

    onCurrencyChange: (newCurrency) => {
      storage.saveSettings({ displayCurrency: newCurrency });
      renderApp();
      refreshDrawerIfOpen();
      dom.showToast(`Display currency switched to ${newCurrency}`);
    },

    onThemeToggle: () => {
      const current = storage.getSettings().theme;
      const nextTheme = current === "dark" ? "light" : "dark";
      storage.saveSettings({ theme: nextTheme });
      dom.applyTheme(nextTheme);
    },

    onCategoryBudgetChange: (category, rawValue) => {
      const val = Math.max(0, Number(rawValue) || 0);
      const currentSettings = storage.getSettings();
      storage.saveSettings({
        categoryBudgets: {
          ...currentSettings.categoryBudgets,
          [category]: val,
        },
      });
      renderApp();
      dom.showToast(`Updated ${category} budget cap`);
    },

    onOpenDrawer: (subId) => {
      uiState.drawerSubId = subId;
      refreshDrawerIfOpen();
    },

    onDrawerClosed: () => {
      uiState.drawerSubId = null;
    },

    onRequestSubModal: (subId) => {
      const subs = storage.getSubscriptions();
      const subscription = subId ? subs.find((s) => s.id === subId) || null : null;
      const settings = storage.getSettings();
      dom.openSubModal({
        subscription,
        categories: analytics.getCategories(),
        paymentMethods: storage.getPaymentMethods(),
        defaultCurrency: settings.displayCurrency,
        defaultNextDate: analytics.getDefaultNextRenewalDate(14),
      });
    },

    onSaveSubscription: (formData) => {
      try {
        if (formData.id) {
          const updated = storage.updateSubscription(formData.id, formData);
          dom.showToast(`Updated ${updated.name}`);
        } else {
          const added = storage.addSubscription(formData);
          dom.showToast(`Added ${added.name}`);
        }
        dom.closeSubModal();
        renderApp();
        refreshDrawerIfOpen();
      } catch (err) {
        dom.showToast(`Error: ${err.message}`);
      }
    },

    onTogglePause: (subId) => {
      const sub = storage.getSubscriptions().find((s) => s.id === subId);
      if (!sub) return;
      if (sub.status === "paused") {
        storage.updateSubscription(subId, { status: "active" });
        dom.showToast(`Resumed ${sub.name}`);
      } else if (sub.status === "active" || sub.status === "trial") {
        storage.updateSubscription(subId, { status: "paused" });
        dom.showToast(`Paused ${sub.name}`);
      }
      renderApp();
      refreshDrawerIfOpen();
    },

    onMarkRenewed: (subId) => {
      const sub = storage.getSubscriptions().find((s) => s.id === subId);
      if (!sub) return;
      const nextDate = analytics.advanceRenewalDate(sub.nextDate, sub.cycle);
      const nextStatus = sub.status === "trial" ? "active" : sub.status;
      storage.updateSubscription(subId, { nextDate, status: nextStatus });
      renderApp();
      refreshDrawerIfOpen();
      dom.showToast(`Advanced ${sub.name} to ${analytics.formatDate(nextDate)}`);
    },

    onCancelSubscription: (subId) => {
      const sub = storage.getSubscriptions().find((s) => s.id === subId);
      if (!sub) return;
      storage.updateSubscription(subId, { status: "cancelled", autoRenew: false });
      renderApp();
      refreshDrawerIfOpen();
      dom.showToast(`${sub.name} marked as cancelled`);
    },

    onDeleteSubscription: (subId) => {
      const sub = storage.getSubscriptions().find((s) => s.id === subId);
      if (!sub) return;
      storage.deleteSubscription(subId);
      uiState.drawerSubId = null;
      dom.closeDrawer();
      renderApp();
      dom.showToast(`Deleted ${sub.name}`);
    },

    onAddCard: (cardData) => {
      const card = storage.addPaymentMethod(cardData);
      dom.closeCardModal();
      renderApp();
      dom.showToast(`Added card •••• ${card.last4}`);
    },

    onRequestDeleteCard: (cardId) => {
      const cards = storage.getPaymentMethods();
      if (cards.length <= 1) {
        dom.showToast("Keep at least one payment method");
        return;
      }
      dom.openConfirm(
        "Remove this payment method? Linked subscriptions will become unassigned.",
        () => {
          try {
            storage.deletePaymentMethod(cardId);
            renderApp();
            dom.showToast("Payment method removed");
          } catch (err) {
            dom.showToast(err.message);
          }
        }
      );
    },

    onExportCsv: () => {
      const subs = storage.getSubscriptions();
      const monthlyUsdById = analytics.getMonthlyUsdMap(subs);
      const csvContent = storage.exportToCSV(monthlyUsdById);
      const filename = `cadence-subscriptions-${analytics.getTodayIso()}.csv`;
      dom.triggerCsvDownload(csvContent, filename);
      dom.showToast("Exported subscriptions CSV");
    },

    onResetDemo: () => {
      const restored = storage.resetToDefaults({ preserveTheme: true });
      dom.setCurrencySelect(restored.displayCurrency);
      uiState.drawerSubId = null;
      dom.closeDrawer();
      renderApp();
      dom.showToast("Demo data restored");
    },
  });

  renderApp();
}

document.addEventListener("DOMContentLoaded", init);
