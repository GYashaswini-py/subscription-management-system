(function (global) {
  "use strict";

  const Data = global.Cadence.Data;
  const Views = global.Cadence.Views;
  const SB = global.Cadence.Supabase;

  const VIEW_META = {
    overview: {
      title: "Overview",
      subtitle: "Real-time recurring spend, renewals, and seat utilization",
    },
    subscriptions: {
      title: "Subscriptions",
      subtitle: "Search, filter, audit seats, and manage billing cycles",
    },
    calendar: {
      title: "Renewal Calendar",
      subtitle: "Track upcoming charge dates across the month",
    },
    billing: {
      title: "Cards & Budgets",
      subtitle: "Payment methods and monthly category spending caps",
    },
    insights: {
      title: "Alerts & Insights",
      subtitle: "Automated trial reminders, seat waste, and savings opportunities",
    },
  };

  let state = {
    displayCurrency: "USD",
    theme: "light",
    monthlyBudgetTotal: 1500,
    categoryBudgets: {},
    paymentMethods: [],
    subscriptions: [],
  };
  const now = new Date();
  const uiState = {
    activeView: "overview",
    search: "",
    statusFilter: "all",
    categoryFilter: "all",
    cycleFilter: "all",
    sortBy: "next-date",
    subLayout: "table",
    calYear: now.getFullYear(),
    calMonth: now.getMonth(),
    drawerSubId: null,
  };

  let confirmCallback = null;
  let authMode = "signin";

  /* ── Auth UI ─────────────────────────────────────────── */

  function showAuthScreen() {
    document.getElementById("auth-screen").classList.add("visible");
    document.querySelector(".app-shell").style.display = "none";
  }

  function hideAuthScreen() {
    document.getElementById("auth-screen").classList.remove("visible");
    document.querySelector(".app-shell").style.display = "";
  }

  function setAuthMode(mode) {
    authMode = mode;
    var title = document.getElementById("auth-title");
    var submitBtn = document.getElementById("auth-submit-btn");
    var toggleText = document.getElementById("auth-toggle-text");
    var toggleBtn = document.getElementById("auth-toggle-btn");
    if (mode === "signup") {
      title.textContent = "Create your account";
      submitBtn.textContent = "Sign Up";
      toggleText.textContent = "Already have an account?";
      toggleBtn.textContent = "Sign In";
    } else {
      title.textContent = "Sign in to your account";
      submitBtn.textContent = "Sign In";
      toggleText.textContent = "Don't have an account?";
      toggleBtn.textContent = "Sign Up";
    }
    document.getElementById("auth-error").hidden = true;
  }

  function showAuthError(msg) {
    var el = document.getElementById("auth-error");
    el.textContent = msg;
    el.hidden = false;
  }

  function updateUserDisplay(email) {
    var el = document.getElementById("user-email");
    if (el) el.textContent = email || "";
  }

  /* ── Data Loading ────────────────────────────────────── */

  async function loadFromSupabase() {
    var settings = await SB.loadSettings();
    if (!settings) {
      await SB.upsertSettings({
        displayCurrency: "USD",
        theme: "light",
        monthlyBudgetTotal: 1500,
        categoryBudgets: {
          "Cloud & Infra": 450,
          "AI & Productivity": 300,
          "Design & Media": 250,
          "DevTools & Security": 250,
          "Finance & Ops": 180,
          "Entertainment": 100,
        },
      });
      settings = await SB.loadSettings();
    }

    var results = await Promise.all([
      SB.loadSubscriptions(),
      SB.loadPaymentMethods(),
    ]);

    state.displayCurrency = settings.displayCurrency || "USD";
    state.theme = settings.theme || "light";
    state.monthlyBudgetTotal = settings.monthlyBudgetTotal || 1500;
    state.categoryBudgets = settings.categoryBudgets || {};
    state.paymentMethods = results[1];
    state.subscriptions = results[0];
  }

  async function saveSettings() {
    try {
      await SB.upsertSettings({
        displayCurrency: state.displayCurrency,
        theme: state.theme,
        monthlyBudgetTotal: state.monthlyBudgetTotal,
        categoryBudgets: state.categoryBudgets,
      });
    } catch (err) {
      showToast("Error saving settings: " + err.message);
    }
  }

  /* ── UI Helpers (unchanged) ──────────────────────────── */

  function showToast(msg) {
    const container = document.getElementById("toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3000);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const sun = document.getElementById("theme-icon-sun");
    const moon = document.getElementById("theme-icon-moon");
    if (theme === "dark") {
      sun.classList.remove("hidden");
      moon.classList.add("hidden");
    } else {
      sun.classList.add("hidden");
      moon.classList.remove("hidden");
    }
  }

  function updateSidebarStats() {
    const curr = state.displayCurrency || "USD";
    const activeSubs = state.subscriptions.filter((s) => s.status === "active" || s.status === "trial");
    const totalMonthly = activeSubs.reduce((sum, s) => sum + Data.toMonthlyAmount(s, curr), 0);

    const totalBudgetInUSD = Object.values(state.categoryBudgets || {}).reduce((a, b) => a + Number(b || 0), 0);
    const budgetCap = Data.convertCurrency(totalBudgetInUSD || state.monthlyBudgetTotal || 1500, "USD", curr);
    const pct = budgetCap > 0 ? Math.min(100, Math.round((totalMonthly / budgetCap) * 100)) : 0;

    document.getElementById("nav-sub-count").textContent = String(activeSubs.length);
    const insights = Data.computeInsights(state);
    const alertBadge = document.getElementById("nav-alert-count");
    alertBadge.textContent = String(insights.length);
    alertBadge.style.display = insights.length > 0 ? "inline-block" : "none";

    document.getElementById("sidebar-spend-val").textContent = Data.formatMoney(totalMonthly, curr);
    document.getElementById("sidebar-budget-cap").textContent = `/ ${Data.formatMoney(budgetCap, curr)}`;

    const bar = document.getElementById("sidebar-budget-bar");
    bar.style.width = `${pct}%`;
    bar.className = "progress-fill" + (totalMonthly > budgetCap ? " danger" : pct >= 85 ? " warning" : "");

    const diff = budgetCap - totalMonthly;
    document.getElementById("sidebar-budget-note").textContent =
      diff >= 0
        ? `${Data.formatMoney(diff, curr)} remaining this month (${pct}%)`
        : `${Data.formatMoney(Math.abs(diff), curr)} over monthly cap`;
  }

  function navigate(view) {
    if (!VIEW_META[view]) return;
    uiState.activeView = view;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    document.getElementById("page-title").textContent = VIEW_META[view].title;
    document.getElementById("page-subtitle").textContent = VIEW_META[view].subtitle;
    closeMobileSidebar();
    renderCurrentView();
  }

  function renderCurrentView() {
    updateSidebarStats();
    const container = document.getElementById("view-container");
    const handlers = {
      filterByCategory: (cat) => {
        uiState.categoryFilter = cat;
        uiState.statusFilter = "all";
        navigate("subscriptions");
      },
    };

    if (uiState.activeView === "overview") Views.renderOverview(container, state, handlers);
    else if (uiState.activeView === "subscriptions") Views.renderSubscriptions(container, state, uiState);
    else if (uiState.activeView === "calendar") Views.renderCalendar(container, state, uiState);
    else if (uiState.activeView === "billing") Views.renderBilling(container, state);
    else if (uiState.activeView === "insights") Views.renderInsights(container, state);
  }

  /* ── Drawer ──────────────────────────────────────────── */

  function openDrawer(subId) {
    const sub = state.subscriptions.find((s) => s.id === subId);
    if (!sub) return;
    uiState.drawerSubId = subId;

    const curr = state.displayCurrency || "USD";
    const billed = Data.convertCurrency(sub.amount, sub.currency, curr);
    const monthly = Data.toMonthlyAmount(sub, curr);
    const annual = Data.toAnnualAmount(sub, curr);
    const pm = state.paymentMethods.find((p) => p.id === sub.paymentId);
    const history = Data.generateBillingHistory(sub);

    const avatar = document.getElementById("drawer-avatar");
    avatar.style.background = sub.color || "#4f46e5";
    avatar.textContent = Data.getInitials(sub.name);

    document.getElementById("drawer-title").textContent = sub.name;
    document.getElementById("drawer-subtitle").textContent = `${sub.plan} · ${sub.category}`;

    document.getElementById("drawer-body").innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span class="status-pill status-${sub.status}">${sub.status}</span>
        <span style="font-size:12px;color:var(--text-muted);">Auto-renew: <strong>${sub.autoRenew ? "Enabled" : "Off"}</strong></span>
      </div>

      <div class="drawer-stat-grid">
        <div class="drawer-stat">
          <div class="drawer-stat-lbl">Billed Amount</div>
          <div class="drawer-stat-val">${Data.formatMoney(billed, curr)} <small style="font-weight:500;color:var(--text-muted)">${Data.cycleShort(sub.cycle)}</small></div>
        </div>
        <div class="drawer-stat">
          <div class="drawer-stat-lbl">Monthly Equivalent</div>
          <div class="drawer-stat-val">${Data.formatMoney(monthly, curr)}/mo</div>
        </div>
        <div class="drawer-stat">
          <div class="drawer-stat-lbl">Annualized Cost</div>
          <div class="drawer-stat-val">${Data.formatMoney(annual, curr)}/yr</div>
        </div>
        <div class="drawer-stat">
          <div class="drawer-stat-lbl">Next Renewal</div>
          <div class="drawer-stat-val" style="font-size:14px;">${Data.formatDate(sub.nextDate)}</div>
        </div>
      </div>

      <div>
        <h3 class="drawer-section-title">License &amp; Payment</h3>
        <div class="history-list">
          <div class="history-item">
            <span>Seat Utilization</span>
            <strong>${sub.seatsUsed || 1} / ${sub.seatsTotal || 1} seats active</strong>
          </div>
          <div class="history-item">
            <span>Payment Method</span>
            <strong>${pm ? `${pm.label} (•••• ${pm.last4})` : "Unassigned"}</strong>
          </div>
          <div class="history-item">
            <span>Original Currency</span>
            <strong>${Data.formatMoney(sub.amount, sub.currency)} (${sub.currency})</strong>
          </div>
        </div>
      </div>

      <div>
        <h3 class="drawer-section-title">Notes</h3>
        <div class="drawer-stat" style="font-size:13px;color:var(--text-secondary);">
          ${Data.escapeHtml(sub.notes || "No notes added for this subscription.")}
        </div>
      </div>

      <div>
        <h3 class="drawer-section-title">Recent Billing History</h3>
        <div class="history-list">
          ${history
            .map(
              (h) => `
              <div class="history-item">
                <span>${Data.formatDate(h.date)} · <span style="color:var(--text-muted)">${h.status}</span></span>
                <strong>${Data.formatMoney(Data.convertCurrency(h.amount, h.currency, curr), curr)}</strong>
              </div>`
            )
            .join("")}
        </div>
      </div>
    `;

    const pauseLabel = sub.status === "paused" ? "Resume Plan" : "Pause Plan";
    document.getElementById("drawer-footer").innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" type="button" id="drawer-edit-btn">Edit</button>
        <button class="btn btn-secondary btn-sm" type="button" id="drawer-renew-btn">Mark Renewed</button>
        ${sub.status !== "cancelled" ? `<button class="btn btn-secondary btn-sm" type="button" id="drawer-pause-btn">${pauseLabel}</button>` : ""}
      </div>
      <div style="display:flex;gap:8px;">
        ${sub.status !== "cancelled" ? `<button class="btn btn-ghost btn-sm" type="button" id="drawer-cancel-btn" style="color:var(--danger)">Cancel Plan</button>` : ""}
        <button class="btn btn-danger btn-sm" type="button" id="drawer-delete-btn">Delete</button>
      </div>
    `;

    document.getElementById("drawer-edit-btn").onclick = () => {
      closeDrawer();
      openSubModal(sub.id);
    };
    document.getElementById("drawer-renew-btn").onclick = async () => {
      try {
        sub.nextDate = Data.advanceRenewalDate(sub.nextDate, sub.cycle);
        if (sub.status === "trial") sub.status = "active";
        await SB.updateSubscription(sub.id, sub);
        renderCurrentView();
        openDrawer(sub.id);
        showToast(`Advanced ${sub.name} to ${Data.formatDate(sub.nextDate)}`);
      } catch (err) {
        showToast("Error: " + err.message);
      }
    };
    const pauseBtn = document.getElementById("drawer-pause-btn");
    if (pauseBtn) {
      pauseBtn.onclick = async () => {
        await togglePauseSubscription(sub.id);
        openDrawer(sub.id);
      };
    }
    const cancelBtn = document.getElementById("drawer-cancel-btn");
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        openConfirm(`Cancel ${sub.name} (${sub.plan})? Auto-renew will be turned off.`, async () => {
          try {
            sub.status = "cancelled";
            sub.autoRenew = false;
            await SB.updateSubscription(sub.id, sub);
            renderCurrentView();
            openDrawer(sub.id);
            showToast(`${sub.name} marked as cancelled`);
          } catch (err) {
            showToast("Error: " + err.message);
          }
        });
      };
    }
    document.getElementById("drawer-delete-btn").onclick = () => {
      openConfirm(`Permanently delete ${sub.name}? This cannot be undone.`, async () => {
        try {
          await SB.deleteSubscription(sub.id);
          state.subscriptions = state.subscriptions.filter((s) => s.id !== sub.id);
          closeDrawer();
          renderCurrentView();
          showToast(`Deleted ${sub.name}`);
        } catch (err) {
          showToast("Error: " + err.message);
        }
      });
    };

    const overlay = document.getElementById("drawer-overlay");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
  }

  function closeDrawer() {
    uiState.drawerSubId = null;
    const overlay = document.getElementById("drawer-overlay");
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }

  async function togglePauseSubscription(subId) {
    const sub = state.subscriptions.find((s) => s.id === subId);
    if (!sub) return;
    try {
      if (sub.status === "paused") {
        sub.status = "active";
        await SB.updateSubscription(sub.id, sub);
        showToast(`Resumed ${sub.name}`);
      } else if (sub.status === "active" || sub.status === "trial") {
        sub.status = "paused";
        await SB.updateSubscription(sub.id, sub);
        showToast(`Paused ${sub.name}`);
      }
      renderCurrentView();
    } catch (err) {
      showToast("Error: " + err.message);
    }
  }

  /* ── Modals (unchanged) ──────────────────────────────── */

  function populateSubModalSelects() {
    const catSelect = document.getElementById("sub-category");
    catSelect.innerHTML = Data.CATEGORIES.map(
      (c) => `<option value="${Data.escapeHtml(c.id)}">${Data.escapeHtml(c.id)}</option>`
    ).join("");

    const pmSelect = document.getElementById("sub-payment");
    pmSelect.innerHTML =
      `<option value="">Unassigned</option>` +
      state.paymentMethods
        .map((p) => `<option value="${p.id}">${Data.escapeHtml(p.label)} (•••• ${Data.escapeHtml(p.last4)})</option>`)
        .join("");
  }

  function openSubModal(subId) {
    populateSubModalSelects();
    const form = document.getElementById("sub-form");
    form.reset();

    if (subId) {
      const sub = state.subscriptions.find((s) => s.id === subId);
      if (!sub) return;
      document.getElementById("sub-modal-title").textContent = `Edit ${sub.name}`;
      document.getElementById("sub-id").value = sub.id;
      document.getElementById("sub-name").value = sub.name;
      document.getElementById("sub-plan").value = sub.plan;
      document.getElementById("sub-category").value = sub.category;
      document.getElementById("sub-status").value = sub.status;
      document.getElementById("sub-currency").value = sub.currency || "USD";
      document.getElementById("sub-amount").value = sub.amount;
      document.getElementById("sub-cycle").value = sub.cycle;
      document.getElementById("sub-next-date").value = sub.nextDate;
      document.getElementById("sub-payment").value = sub.paymentId || (state.paymentMethods[0] && state.paymentMethods[0].id) || "";
      document.getElementById("sub-seats-used").value = sub.seatsUsed || 1;
      document.getElementById("sub-seats-total").value = sub.seatsTotal || 1;
      document.getElementById("sub-color").value = sub.color || "#4f46e5";
      document.getElementById("sub-autorenew").checked = Boolean(sub.autoRenew);
      document.getElementById("sub-notes").value = sub.notes || "";
    } else {
      document.getElementById("sub-modal-title").textContent = "New Subscription";
      document.getElementById("sub-id").value = "";
      document.getElementById("sub-currency").value = state.displayCurrency || "USD";
      document.getElementById("sub-next-date").value = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      document.getElementById("sub-seats-used").value = 1;
      document.getElementById("sub-seats-total").value = 1;
      document.getElementById("sub-color").value = "#4f46e5";
      document.getElementById("sub-autorenew").checked = true;
    }

    const overlay = document.getElementById("sub-modal-overlay");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    document.getElementById("sub-name").focus();
  }

  function closeSubModal() {
    const overlay = document.getElementById("sub-modal-overlay");
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }

  function openCardModal() {
    document.getElementById("card-form").reset();
    const overlay = document.getElementById("card-modal-overlay");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    document.getElementById("card-label").focus();
  }

  function closeCardModal() {
    const overlay = document.getElementById("card-modal-overlay");
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }

  function openConfirm(message, onConfirm) {
    document.getElementById("confirm-message").textContent = message;
    confirmCallback = onConfirm;
    const overlay = document.getElementById("confirm-modal-overlay");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
  }

  function closeConfirm() {
    confirmCallback = null;
    const overlay = document.getElementById("confirm-modal-overlay");
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }

  /* ── Export CSV (unchanged) ──────────────────────────── */

  function exportCSV() {
    const headers = ["Name", "Plan", "Category", "Status", "Amount", "Currency", "Cycle", "Monthly_USD", "Next_Renewal", "Seats_Used", "Seats_Total", "Auto_Renew"];
    const rows = state.subscriptions.map((s) => [
      s.name,
      s.plan,
      s.category,
      s.status,
      s.amount,
      s.currency,
      s.cycle,
      Data.toMonthlyAmount(s, "USD").toFixed(2),
      s.nextDate,
      s.seatsUsed || 1,
      s.seatsTotal || 1,
      s.autoRenew ? "Yes" : "No",
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cadence-subscriptions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Exported subscriptions CSV");
  }

  /* ── Mobile Sidebar (unchanged) ──────────────────────── */

  function openMobileSidebar() {
    document.getElementById("sidebar").classList.add("open");
    document.getElementById("sidebar-backdrop").classList.add("open");
  }

  function closeMobileSidebar() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-backdrop").classList.remove("open");
  }

  /* ── Event Binding ───────────────────────────────────── */

  function bindEvents() {
    // ── Auth form ──
    document.getElementById("auth-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      var email = document.getElementById("auth-email").value.trim();
      var password = document.getElementById("auth-password").value;
      var btn = document.getElementById("auth-submit-btn");
      var originalText = btn.textContent;

      try {
        btn.disabled = true;
        btn.textContent = authMode === "signup" ? "Creating account…" : "Signing in…";
        document.getElementById("auth-error").hidden = true;

        if (authMode === "signup") {
          var signUpData = await SB.signUp(email, password);
          if (!signUpData.session) {
            showAuthError("Check your email to confirm your account, then sign in.");
            setAuthMode("signin");
          }
        } else {
          await SB.signIn(email, password);
        }
      } catch (err) {
        showAuthError(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });

    document.getElementById("auth-toggle-btn").addEventListener("click", () => {
      setAuthMode(authMode === "signin" ? "signup" : "signin");
    });

    // ── Sign out ──
    document.getElementById("sign-out-btn").addEventListener("click", async () => {
      try {
        await SB.signOut();
      } catch (err) {
        showToast("Error signing out: " + err.message);
      }
    });

    // ── Sidebar navigation ──
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.view));
    });

    document.getElementById("sidebar-open-btn").addEventListener("click", openMobileSidebar);
    document.getElementById("sidebar-close-btn").addEventListener("click", closeMobileSidebar);
    document.getElementById("sidebar-backdrop").addEventListener("click", closeMobileSidebar);

    // ── Topbar controls ──
    const searchInput = document.getElementById("global-search");
    searchInput.addEventListener("input", (e) => {
      uiState.search = e.target.value;
      if (uiState.activeView !== "subscriptions" && uiState.search.trim().length > 0) {
        navigate("subscriptions");
      } else {
        renderCurrentView();
      }
    });

    const currSelect = document.getElementById("currency-select");
    currSelect.value = state.displayCurrency || "USD";
    currSelect.addEventListener("change", async (e) => {
      state.displayCurrency = e.target.value;
      renderCurrentView();
      if (uiState.drawerSubId) openDrawer(uiState.drawerSubId);
      showToast(`Display currency switched to ${state.displayCurrency}`);
      await saveSettings();
    });

    document.getElementById("theme-toggle-btn").addEventListener("click", async () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme(state.theme);
      await saveSettings();
    });

    document.getElementById("add-sub-btn").addEventListener("click", () => openSubModal(null));
    document.getElementById("export-csv-btn").addEventListener("click", exportCSV);

    document.getElementById("reset-demo-btn").addEventListener("click", () => {
      openConfirm("Reset all subscriptions, cards, and budgets back to demo data?", async () => {
        try {
          showToast("Resetting data…");

          // Delete existing data
          await SB.deleteAllSubscriptions();
          await SB.deleteAllPaymentMethods();

          // Insert default payment methods and get new UUIDs
          var defaults = Data.createDefaultData();
          var insertedPms = await SB.insertBulkPaymentMethods(defaults.paymentMethods);

          // Build old-to-new PM ID mapping
          var pmIdMap = {};
          defaults.paymentMethods.forEach(function (oldPm, i) {
            if (insertedPms[i]) pmIdMap[oldPm.id] = insertedPms[i].id;
          });

          // Map subscription payment IDs and insert
          var subsToInsert = defaults.subscriptions.map(function (sub) {
            return {
              name: sub.name,
              plan: sub.plan,
              category: sub.category,
              amount: sub.amount,
              currency: sub.currency,
              cycle: sub.cycle,
              nextDate: sub.nextDate,
              status: sub.status,
              paymentId: pmIdMap[sub.paymentId] || "",
              autoRenew: sub.autoRenew,
              seatsUsed: sub.seatsUsed,
              seatsTotal: sub.seatsTotal,
              color: sub.color,
              notes: sub.notes,
            };
          });
          var insertedSubs = await SB.insertBulkSubscriptions(subsToInsert);

          // Reset settings (preserve theme)
          var preservedTheme = state.theme;
          await SB.upsertSettings({
            displayCurrency: defaults.displayCurrency,
            theme: preservedTheme,
            monthlyBudgetTotal: defaults.monthlyBudgetTotal,
            categoryBudgets: defaults.categoryBudgets,
          });

          // Update local state
          state.displayCurrency = defaults.displayCurrency;
          state.theme = preservedTheme;
          state.monthlyBudgetTotal = defaults.monthlyBudgetTotal;
          state.categoryBudgets = defaults.categoryBudgets;
          state.paymentMethods = insertedPms;
          state.subscriptions = insertedSubs;

          document.getElementById("currency-select").value = state.displayCurrency;
          renderCurrentView();
          showToast("Demo data restored");
        } catch (err) {
          showToast("Error resetting: " + err.message);
        }
      });
    });

    // ── Delegated clicks inside #view-container ──
    const viewContainer = document.getElementById("view-container");
    viewContainer.addEventListener("click", (e) => {
      const actionBtn = e.target.closest("[data-action]");
      if (actionBtn) {
        e.stopPropagation();
        const id = actionBtn.dataset.id;
        if (actionBtn.dataset.action === "edit") openSubModal(id);
        else if (actionBtn.dataset.action === "toggle-pause") togglePauseSubscription(id);
        return;
      }

      const deleteCardBtn = e.target.closest("[data-delete-card]");
      if (deleteCardBtn) {
        const cardId = deleteCardBtn.dataset.deleteCard;
        if (state.paymentMethods.length <= 1) {
          showToast("Keep at least one payment method");
          return;
        }
        openConfirm("Remove this payment method? Linked subscriptions will become unassigned.", async () => {
          try {
            await SB.deletePaymentMethod(cardId);
            state.paymentMethods = state.paymentMethods.filter((p) => p.id !== cardId);
            state.subscriptions.forEach((s) => {
              if (s.paymentId === cardId) s.paymentId = "";
            });
            renderCurrentView();
            showToast("Payment method removed");
          } catch (err) {
            showToast("Error: " + err.message);
          }
        });
        return;
      }

      const navBtn = e.target.closest("[data-nav]");
      if (navBtn) {
        navigate(navBtn.dataset.nav);
        return;
      }

      const statusBtn = e.target.closest("[data-status-filter]");
      if (statusBtn) {
        uiState.statusFilter = statusBtn.dataset.statusFilter;
        renderCurrentView();
        return;
      }

      const layoutBtn = e.target.closest("[data-layout]");
      if (layoutBtn) {
        uiState.subLayout = layoutBtn.dataset.layout;
        renderCurrentView();
        return;
      }

      if (e.target.closest("#clear-filters-btn")) {
        uiState.search = "";
        uiState.statusFilter = "all";
        uiState.categoryFilter = "all";
        uiState.cycleFilter = "all";
        document.getElementById("global-search").value = "";
        renderCurrentView();
        return;
      }

      if (e.target.closest("#cal-prev")) {
        uiState.calMonth -= 1;
        if (uiState.calMonth < 0) {
          uiState.calMonth = 11;
          uiState.calYear -= 1;
        }
        renderCurrentView();
        return;
      }

      if (e.target.closest("#cal-next")) {
        uiState.calMonth += 1;
        if (uiState.calMonth > 11) {
          uiState.calMonth = 0;
          uiState.calYear += 1;
        }
        renderCurrentView();
        return;
      }

      if (e.target.closest("#cal-today")) {
        const t = new Date();
        uiState.calYear = t.getFullYear();
        uiState.calMonth = t.getMonth();
        renderCurrentView();
        return;
      }

      if (e.target.closest("#add-card-btn")) {
        openCardModal();
        return;
      }

      const openSubEl = e.target.closest("[data-open-sub]");
      if (openSubEl) {
        openDrawer(openSubEl.dataset.openSub);
      }
    });

    viewContainer.addEventListener("change", (e) => {
      if (e.target.id === "filter-category") {
        uiState.categoryFilter = e.target.value;
        renderCurrentView();
      } else if (e.target.id === "filter-cycle") {
        uiState.cycleFilter = e.target.value;
        renderCurrentView();
      } else if (e.target.id === "sort-subs") {
        uiState.sortBy = e.target.value;
        renderCurrentView();
      } else if (e.target.dataset.budgetCat) {
        const cat = e.target.dataset.budgetCat;
        const val = Math.max(0, Number(e.target.value) || 0);
        state.categoryBudgets = state.categoryBudgets || {};
        state.categoryBudgets[cat] = val;
        renderCurrentView();
        showToast(`Updated ${cat} budget cap`);
        saveSettings();
      }
    });

    // ── Drawer close ──
    document.getElementById("drawer-close-btn").addEventListener("click", closeDrawer);
    document.getElementById("drawer-overlay").addEventListener("click", (e) => {
      if (e.target.id === "drawer-overlay") closeDrawer();
    });

    // ── Subscription Modal ──
    document.getElementById("sub-modal-close").addEventListener("click", closeSubModal);
    document.getElementById("sub-modal-cancel").addEventListener("click", closeSubModal);
    document.getElementById("sub-modal-overlay").addEventListener("click", (e) => {
      if (e.target.id === "sub-modal-overlay") closeSubModal();
    });

    document.getElementById("sub-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("sub-id").value;
      const used = Math.max(0, Number(document.getElementById("sub-seats-used").value) || 1);
      const total = Math.max(used, Number(document.getElementById("sub-seats-total").value) || 1);

      const payload = {
        name: document.getElementById("sub-name").value.trim(),
        plan: document.getElementById("sub-plan").value.trim(),
        category: document.getElementById("sub-category").value,
        status: document.getElementById("sub-status").value,
        currency: document.getElementById("sub-currency").value,
        amount: Math.max(0, Number(document.getElementById("sub-amount").value) || 0),
        cycle: document.getElementById("sub-cycle").value,
        nextDate: document.getElementById("sub-next-date").value,
        paymentId: document.getElementById("sub-payment").value || "",
        seatsUsed: used,
        seatsTotal: total,
        color: document.getElementById("sub-color").value,
        autoRenew: document.getElementById("sub-autorenew").checked,
        notes: document.getElementById("sub-notes").value.trim(),
      };

      try {
        if (id) {
          var updated = await SB.updateSubscription(id, payload);
          var idx = state.subscriptions.findIndex((s) => s.id === id);
          if (idx >= 0) state.subscriptions[idx] = updated;
          showToast(`Updated ${payload.name}`);
        } else {
          var inserted = await SB.insertSubscription(payload);
          state.subscriptions.unshift(inserted);
          showToast(`Added ${inserted.name}`);
        }
        closeSubModal();
        renderCurrentView();
      } catch (err) {
        showToast("Error: " + err.message);
      }
    });

    // ── Card Modal ──
    document.getElementById("card-modal-close").addEventListener("click", closeCardModal);
    document.getElementById("card-modal-cancel").addEventListener("click", closeCardModal);
    document.getElementById("card-modal-overlay").addEventListener("click", (e) => {
      if (e.target.id === "card-modal-overlay") closeCardModal();
    });
    document.getElementById("card-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      var card = {
        label: document.getElementById("card-label").value.trim(),
        brand: document.getElementById("card-brand").value,
        last4: document.getElementById("card-last4").value.trim(),
        expiry: document.getElementById("card-expiry").value.trim(),
      };
      try {
        var insertedCard = await SB.insertPaymentMethod(card);
        state.paymentMethods.push(insertedCard);
        closeCardModal();
        renderCurrentView();
        showToast(`Added card •••• ${card.last4}`);
      } catch (err) {
        showToast("Error: " + err.message);
      }
    });

    // ── Confirm Modal ──
    document.getElementById("confirm-close").addEventListener("click", closeConfirm);
    document.getElementById("confirm-cancel").addEventListener("click", closeConfirm);
    document.getElementById("confirm-modal-overlay").addEventListener("click", (e) => {
      if (e.target.id === "confirm-modal-overlay") closeConfirm();
    });
    document.getElementById("confirm-ok").addEventListener("click", () => {
      const cb = confirmCallback;
      closeConfirm();
      if (typeof cb === "function") cb();
    });

    // ── Global keyboard shortcuts ──
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDrawer();
        closeSubModal();
        closeCardModal();
        closeConfirm();
        return;
      }
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "/") {
        e.preventDefault();
        searchInput.focus();
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        openSubModal(null);
      }
    });
  }

  /* ── Initialization ──────────────────────────────────── */

  async function init() {
    applyTheme("light");
    bindEvents();

    // Hide app while checking auth
    document.querySelector(".app-shell").style.display = "none";

    SB.onAuthStateChange(async (event, session) => {
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN") {
        if (session) {
          try {
            await loadFromSupabase();
            applyTheme(state.theme);
            document.getElementById("currency-select").value = state.displayCurrency;
            updateUserDisplay(session.user.email);
            hideAuthScreen();
            renderCurrentView();
          } catch (err) {
            console.error("Failed to load data:", err);
            showAuthScreen();
          }
        } else {
          showAuthScreen();
        }
      } else if (event === "SIGNED_OUT") {
        state = {
          displayCurrency: "USD",
          theme: "light",
          monthlyBudgetTotal: 1500,
          categoryBudgets: {},
          paymentMethods: [],
          subscriptions: [],
        };
        applyTheme("light");
        showAuthScreen();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => init().catch(console.error));
})(window);
