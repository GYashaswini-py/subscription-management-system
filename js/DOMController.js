/**
 * Module 3a: DOMController (Shallow Module — UI & DOM Rendering)
 *
 * Strictly responsible for DOM rendering, form reading, modal/drawer/calendar
 * display updates, theme toggling (light/dark), and UI event wiring.
 * Contains zero localStorage access and zero financial or Date math.
 */

const VIEW_META = Object.freeze({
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
});

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function urgencyBadge(days) {
  if (days < 0) return `<span class="urgency-tag urgent">Overdue</span>`;
  if (days === 0) return `<span class="urgency-tag urgent">Due today</span>`;
  if (days === 1) return `<span class="urgency-tag urgent">Tomorrow</span>`;
  if (days <= 5) return `<span class="urgency-tag soon">In ${days} days</span>`;
  return `<span class="urgency-tag">In ${days} days</span>`;
}

export class DOMController {
  constructor() {
    this._confirmCallback = null;
    this._handlers = {};
    this._categoryOptions = [];
    this._paymentOptions = [];
    this._defaultNewDate = "";
    this._defaultCurrency = "USD";
  }

  bindEvents(handlers) {
    this._handlers = handlers || {};

    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._handlers.onNavigate?.(btn.dataset.view);
      });
    });

    document.getElementById("sidebar-open-btn")?.addEventListener("click", () => this.openMobileSidebar());
    document.getElementById("sidebar-close-btn")?.addEventListener("click", () => this.closeMobileSidebar());
    document.getElementById("sidebar-backdrop")?.addEventListener("click", () => this.closeMobileSidebar());

    const searchInput = document.getElementById("global-search");
    searchInput?.addEventListener("input", (e) => {
      this._handlers.onSearchChange?.(e.target.value);
    });

    document.getElementById("currency-select")?.addEventListener("change", (e) => {
      this._handlers.onCurrencyChange?.(e.target.value);
    });

    document.getElementById("theme-toggle-btn")?.addEventListener("click", () => {
      this._handlers.onThemeToggle?.();
    });

    document.getElementById("add-sub-btn")?.addEventListener("click", () => {
      this._handlers.onRequestSubModal?.(null);
    });

    document.getElementById("export-csv-btn")?.addEventListener("click", () => {
      this._handlers.onExportCsv?.();
    });

    document.getElementById("reset-demo-btn")?.addEventListener("click", () => {
      this.openConfirm("Reset all subscriptions, cards, and budgets back to demo data?", () => {
        this._handlers.onResetDemo?.();
      });
    });

    const viewContainer = document.getElementById("view-container");
    viewContainer?.addEventListener("click", (e) => this._handleViewClick(e));
    viewContainer?.addEventListener("change", (e) => this._handleViewChange(e));

    // Drawer close
    document.getElementById("drawer-close-btn")?.addEventListener("click", () => {
      this.closeDrawer();
      this._handlers.onDrawerClosed?.();
    });
    document.getElementById("drawer-overlay")?.addEventListener("click", (e) => {
      if (e.target.id === "drawer-overlay") {
        this.closeDrawer();
        this._handlers.onDrawerClosed?.();
      }
    });

    // Subscription Modal
    document.getElementById("sub-modal-close")?.addEventListener("click", () => this.closeSubModal());
    document.getElementById("sub-modal-cancel")?.addEventListener("click", () => this.closeSubModal());
    document.getElementById("sub-modal-overlay")?.addEventListener("click", (e) => {
      if (e.target.id === "sub-modal-overlay") this.closeSubModal();
    });
    document.getElementById("sub-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const formData = this._readSubForm();
      this._handlers.onSaveSubscription?.(formData);
    });

    // Card Modal
    document.getElementById("card-modal-close")?.addEventListener("click", () => this.closeCardModal());
    document.getElementById("card-modal-cancel")?.addEventListener("click", () => this.closeCardModal());
    document.getElementById("card-modal-overlay")?.addEventListener("click", (e) => {
      if (e.target.id === "card-modal-overlay") this.closeCardModal();
    });
    document.getElementById("card-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const cardData = {
        label: document.getElementById("card-label").value.trim(),
        brand: document.getElementById("card-brand").value,
        last4: document.getElementById("card-last4").value.trim(),
        expiry: document.getElementById("card-expiry").value.trim(),
      };
      this._handlers.onAddCard?.(cardData);
    });

    // Confirm Modal
    document.getElementById("confirm-close")?.addEventListener("click", () => this.closeConfirm());
    document.getElementById("confirm-cancel")?.addEventListener("click", () => this.closeConfirm());
    document.getElementById("confirm-modal-overlay")?.addEventListener("click", (e) => {
      if (e.target.id === "confirm-modal-overlay") this.closeConfirm();
    });
    document.getElementById("confirm-ok")?.addEventListener("click", () => {
      const cb = this._confirmCallback;
      this.closeConfirm();
      if (typeof cb === "function") cb();
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        this.closeDrawer();
        this.closeSubModal();
        this.closeCardModal();
        this.closeConfirm();
        this._handlers.onDrawerClosed?.();
        return;
      }
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "/") {
        e.preventDefault();
        searchInput?.focus();
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        this._handlers.onRequestSubModal?.(null);
      }
    });
  }

  _handleViewClick(e) {
    const actionBtn = e.target.closest("[data-action]");
    if (actionBtn) {
      e.stopPropagation();
      const id = actionBtn.dataset.id;
      if (actionBtn.dataset.action === "edit") this._handlers.onRequestSubModal?.(id);
      else if (actionBtn.dataset.action === "toggle-pause") this._handlers.onTogglePause?.(id);
      return;
    }

    const deleteCardBtn = e.target.closest("[data-delete-card]");
    if (deleteCardBtn) {
      const cardId = deleteCardBtn.dataset.deleteCard;
      this._handlers.onRequestDeleteCard?.(cardId);
      return;
    }

    const navBtn = e.target.closest("[data-nav]");
    if (navBtn) {
      this._handlers.onNavigate?.(navBtn.dataset.nav);
      return;
    }

    const statusBtn = e.target.closest("[data-status-filter]");
    if (statusBtn) {
      this._handlers.onFilterChange?.({ statusFilter: statusBtn.dataset.statusFilter });
      return;
    }

    const layoutBtn = e.target.closest("[data-layout]");
    if (layoutBtn) {
      this._handlers.onFilterChange?.({ subLayout: layoutBtn.dataset.layout });
      return;
    }

    if (e.target.closest("#clear-filters-btn")) {
      const searchInput = document.getElementById("global-search");
      if (searchInput) searchInput.value = "";
      this._handlers.onClearFilters?.();
      return;
    }

    if (e.target.closest("#cal-prev")) {
      this._handlers.onCalendarStep?.(-1);
      return;
    }

    if (e.target.closest("#cal-next")) {
      this._handlers.onCalendarStep?.(1);
      return;
    }

    if (e.target.closest("#cal-today")) {
      this._handlers.onCalendarToday?.();
      return;
    }

    if (e.target.closest("#add-card-btn")) {
      this.openCardModal();
      return;
    }

    const openSubEl = e.target.closest("[data-open-sub]");
    if (openSubEl) {
      this._handlers.onOpenDrawer?.(openSubEl.dataset.openSub);
    }
  }

  _handleViewChange(e) {
    if (e.target.id === "filter-category") {
      this._handlers.onFilterChange?.({ categoryFilter: e.target.value });
    } else if (e.target.id === "filter-cycle") {
      this._handlers.onFilterChange?.({ cycleFilter: e.target.value });
    } else if (e.target.id === "sort-subs") {
      this._handlers.onFilterChange?.({ sortBy: e.target.value });
    } else if (e.target.dataset.budgetCat) {
      this._handlers.onCategoryBudgetChange?.(e.target.dataset.budgetCat, e.target.value);
    }
  }

  _readSubForm() {
    return {
      id: document.getElementById("sub-id").value || null,
      name: document.getElementById("sub-name").value.trim(),
      plan: document.getElementById("sub-plan").value.trim(),
      category: document.getElementById("sub-category").value,
      status: document.getElementById("sub-status").value,
      currency: document.getElementById("sub-currency").value,
      amount: document.getElementById("sub-amount").value,
      cycle: document.getElementById("sub-cycle").value,
      nextDate: document.getElementById("sub-next-date").value,
      paymentId: document.getElementById("sub-payment").value || "",
      seatsUsed: document.getElementById("sub-seats-used").value,
      seatsTotal: document.getElementById("sub-seats-total").value,
      color: document.getElementById("sub-color").value,
      autoRenew: document.getElementById("sub-autorenew").checked,
      notes: document.getElementById("sub-notes").value.trim(),
    };
  }

  applyTheme(theme) {
    const resolvedTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolvedTheme);
    const sun = document.getElementById("theme-icon-sun");
    const moon = document.getElementById("theme-icon-moon");
    if (resolvedTheme === "dark") {
      sun?.classList.remove("hidden");
      moon?.classList.add("hidden");
    } else {
      sun?.classList.add("hidden");
      moon?.classList.remove("hidden");
    }
  }

  setCurrencySelect(currency) {
    const select = document.getElementById("currency-select");
    if (select) select.value = currency || "USD";
  }

  setActiveNavigation(view) {
    const meta = VIEW_META[view];
    if (!meta) return;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    const titleEl = document.getElementById("page-title");
    const subEl = document.getElementById("page-subtitle");
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.subtitle;
    this.closeMobileSidebar();
  }

  updateSidebar(sidebarData) {
    const { activeCount, insightCount, budgetStatus } = sidebarData;
    document.getElementById("nav-sub-count").textContent = String(activeCount);

    const alertBadge = document.getElementById("nav-alert-count");
    alertBadge.textContent = String(insightCount);
    alertBadge.style.display = insightCount > 0 ? "inline-block" : "none";

    document.getElementById("sidebar-spend-val").textContent = budgetStatus.formattedTotalMonthly;
    document.getElementById("sidebar-budget-cap").textContent = `/ ${budgetStatus.formattedBudgetCap}`;

    const bar = document.getElementById("sidebar-budget-bar");
    bar.style.width = `${budgetStatus.percentage}%`;
    bar.className = "progress-fill" + (budgetStatus.status ? ` ${budgetStatus.status}` : "");

    document.getElementById("sidebar-budget-note").textContent = budgetStatus.noteText;
  }

  renderView(activeView, viewModel) {
    const container = document.getElementById("view-container");
    if (!container) return;

    if (activeView === "overview") {
      this._renderOverview(container, viewModel);
    } else if (activeView === "subscriptions") {
      this._renderSubscriptions(container, viewModel);
    } else if (activeView === "calendar") {
      this._renderCalendar(container, viewModel);
    } else if (activeView === "billing") {
      this._renderBilling(container, viewModel);
    } else if (activeView === "insights") {
      this._renderInsights(container, viewModel);
    }
  }

  _renderOverview(container, model) {
    const { currency, summary } = model;

    container.innerHTML = `
      <section class="kpi-grid">
        <div class="card kpi-card">
          <div class="kpi-head">
            <span>Monthly Recurring Spend</span>
            <div class="kpi-icon">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
          </div>
          <div class="kpi-value">${escapeHtml(summary.formattedMonthlySpend)}</div>
          <div class="kpi-meta">
            <span class="delta neutral">${escapeHtml(summary.formattedAnnualSpend)}/yr</span>
            <span>projected annualized</span>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="kpi-head">
            <span>Active Subscriptions</span>
            <div class="kpi-icon success">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
            </div>
          </div>
          <div class="kpi-value">${summary.activeCount}</div>
          <div class="kpi-meta">
            <span class="delta neutral">${summary.trialCount} trial · ${summary.pausedCount} paused</span>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="kpi-head">
            <span>Due Next 7 Days</span>
            <div class="kpi-icon warning">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
          </div>
          <div class="kpi-value">${escapeHtml(summary.upcoming7.formattedTotalDue)}</div>
          <div class="kpi-meta">
            <span>Across ${summary.upcoming7.count} scheduled charges</span>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="kpi-head">
            <span>Reclaimable Savings</span>
            <div class="kpi-icon info">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
            </div>
          </div>
          <div class="kpi-value">${escapeHtml(summary.savings.formattedMonthlySavings)}<small style="font-size:13px;font-weight:500;color:var(--text-muted)">/mo</small></div>
          <div class="kpi-meta">
            <span class="delta down">${summary.savings.unusedSeats} unused seat${summary.savings.unusedSeats === 1 ? "" : "s"}</span>
            <span>across ${summary.savings.affectedPlansCount} plans</span>
          </div>
        </div>
      </section>

      <section class="analytics-grid">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Upcoming Renewal Forecast</h2>
              <p class="card-subtitle">Estimated scheduled charges over the next 6 months (${escapeHtml(currency)})</p>
            </div>
          </div>
          <div id="overview-trend-chart"></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Spend by Category</h2>
              <p class="card-subtitle">Click a category to filter subscriptions</p>
            </div>
          </div>
          <div id="overview-donut-chart"></div>
        </div>
      </section>

      <section class="overview-bottom-grid">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Upcoming Renewals</h2>
              <p class="card-subtitle">Next scheduled charges sorted by due date</p>
            </div>
            <button class="btn btn-ghost btn-sm" type="button" data-nav="calendar">Open Calendar</button>
          </div>
          <div class="renewal-list">
            ${
              summary.upcomingList.length === 0
                ? `<div class="empty-state"><p>No active renewals scheduled.</p></div>`
                : summary.upcomingList
                    .map(
                      (sub) => `
                      <div class="renewal-row" data-open-sub="${escapeHtml(sub.id)}">
                        <div class="vendor-cell">
                          <div class="vendor-avatar" style="background:${escapeHtml(sub.color)}">${escapeHtml(sub.initials)}</div>
                          <div>
                            <div class="vendor-name">${escapeHtml(sub.name)}</div>
                            <div class="vendor-plan">${escapeHtml(sub.plan)} · ${escapeHtml(sub.formattedDate)}</div>
                          </div>
                        </div>
                        <div class="renewal-right">
                          <div class="renewal-amount">${escapeHtml(sub.formattedAmount)}</div>
                          ${urgencyBadge(sub.daysUntilRenewal)}
                        </div>
                      </div>`
                    )
                    .join("")
            }
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Seat Utilization &amp; Top Plans</h2>
              <p class="card-subtitle">Highest monthly commitments &amp; license efficiency</p>
            </div>
            <button class="btn btn-ghost btn-sm" type="button" data-nav="subscriptions">Manage All</button>
          </div>
          <div class="renewal-list">
            ${summary.topPlans
              .map(
                (sub) => `
                <div class="renewal-row" data-open-sub="${escapeHtml(sub.id)}">
                  <div style="flex:1;min-width:0;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                      <span class="vendor-name">${escapeHtml(sub.name)}</span>
                      <span class="renewal-amount">${escapeHtml(sub.formattedMonthly)}/mo</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill ${escapeHtml(sub.fillClass)}" style="width:${sub.seatPct}%"></div>
                    </div>
                    <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">
                      ${sub.seatsUsed} / ${sub.seatsTotal} seats used (${sub.seatPct}%)
                    </div>
                  </div>
                </div>`
              )
              .join("")}
          </div>
        </div>
      </section>
    `;

    this._renderSpendTrendChart(container.querySelector("#overview-trend-chart"), summary.forecast);
    this._renderCategoryDonut(
      container.querySelector("#overview-donut-chart"),
      summary.categoryBreakdown,
      (cat) => this._handlers.onFilterByCategory?.(cat)
    );
  }

  _renderSpendTrendChart(container, forecast) {
    if (!container) return;
    const { series, maxVal, axisTicks } = forecast;
    const width = 560;
    const height = 220;
    const padL = 54;
    const padR = 16;
    const padT = 16;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const slotW = plotW / series.length;
    const barW = Math.min(42, slotW * 0.56);

    const gridLines = axisTicks
      .map((tick) => {
        const y = padT + plotH * (1 - tick.ratio);
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3" />
          <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="11">${escapeHtml(tick.label)}</text>
        `;
      })
      .join("");

    const bars = series
      .map((pt, i) => {
        const x = padL + i * slotW + (slotW - barW) / 2;
        const barH = pt.value > 0 ? Math.max(2, (pt.value / maxVal) * plotH) : 0;
        const y = padT + plotH - barH;
        const fill = pt.isCurrent ? "var(--accent)" : "var(--accent-soft)";
        return `
          <g class="trend-bar-group" data-label="${escapeHtml(pt.label)}" data-value="${escapeHtml(pt.formattedValue)}">
            <title>${escapeHtml(pt.label)}: ${escapeHtml(pt.formattedValue)}</title>
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="6"
              fill="${fill}" stroke="var(--accent)" stroke-opacity="${pt.isCurrent ? "1" : "0.45"}" stroke-width="1.2"
              style="transition:opacity 0.15s;" />
            <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(padT + 10, y - 7).toFixed(1)}" text-anchor="middle"
              fill="var(--text-secondary)" font-weight="600" font-size="10">${escapeHtml(pt.compactValue)}</text>
            <text x="${(x + barW / 2).toFixed(1)}" y="${height - 10}" text-anchor="middle"
              fill="${pt.isCurrent ? "var(--text-primary)" : "var(--text-muted)"}" font-weight="${pt.isCurrent ? "700" : "500"}" font-size="11.5">${escapeHtml(pt.label)}</text>
          </g>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="chart-wrap">
        <div class="chart-tooltip" id="trend-tooltip"></div>
        <svg viewBox="0 0 ${width} ${height}" width="100%" height="auto" role="img" aria-label="Estimated scheduled subscription charges over the next six months">
          ${gridLines}
          ${bars}
        </svg>
      </div>
    `;

    const tooltip = container.querySelector("#trend-tooltip");
    const wrap = container.querySelector(".chart-wrap");
    container.querySelectorAll(".trend-bar-group").forEach((g) => {
      g.addEventListener("mouseenter", () => {
        const rect = g.querySelector("rect");
        const wrapRect = wrap.getBoundingClientRect();
        const barRect = rect.getBoundingClientRect();
        tooltip.textContent = `${g.dataset.label}: ${g.dataset.value}`;
        tooltip.style.left = `${barRect.left - wrapRect.left + barRect.width / 2}px`;
        tooltip.style.top = `${barRect.top - wrapRect.top}px`;
        tooltip.style.opacity = "1";
      });
      g.addEventListener("mouseleave", () => {
        tooltip.style.opacity = "0";
      });
    });
  }

  _renderCategoryDonut(container, breakdown, onSelectCategory) {
    if (!container) return;
    if (!breakdown.categories.length) {
      container.innerHTML = `<div class="empty-state"><p>No active spend to visualize yet.</p></div>`;
      return;
    }

    const size = 180;
    const cx = 90;
    const cy = 90;
    const r = 68;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    const segments = breakdown.categories
      .map((item) => {
        const dash = item.ratio * circumference;
        const gap = circumference - dash;
        const seg = `
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${escapeHtml(item.color)}" stroke-width="22"
            stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}"
            transform="rotate(-90 ${cx} ${cy})"
            data-cat="${escapeHtml(item.id)}"
            style="cursor:pointer;transition:stroke-width 0.15s;" />
        `;
        offset += dash;
        return seg;
      })
      .join("");

    const legend = breakdown.categories
      .map(
        (item) => `
          <div class="legend-item" data-cat="${escapeHtml(item.id)}">
            <div class="legend-left">
              <span class="legend-dot" style="background:${escapeHtml(item.color)}"></span>
              <span>${escapeHtml(item.id)}</span>
            </div>
            <span class="legend-val">${escapeHtml(item.formattedValue)} <small style="color:var(--text-muted);font-weight:500;">(${item.percentage}%)</small></span>
          </div>`
      )
      .join("");

    container.innerHTML = `
      <div class="donut-layout">
        <div class="donut-svg-wrap">
          <svg viewBox="0 0 ${size} ${size}" width="180" height="180" role="img" aria-label="Spend by category">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border)" stroke-width="22" />
            ${segments}
          </svg>
          <div class="donut-center">
            <div class="donut-center-val" id="donut-center-val">${escapeHtml(breakdown.formattedGrandTotal)}</div>
            <div class="donut-center-lbl" id="donut-center-lbl">Monthly Total</div>
          </div>
        </div>
        <div class="legend-list">${legend}</div>
      </div>
    `;

    const centerVal = container.querySelector("#donut-center-val");
    const centerLbl = container.querySelector("#donut-center-lbl");

    container.querySelectorAll("circle[data-cat], .legend-item[data-cat]").forEach((el) => {
      el.addEventListener("mouseenter", () => {
        const item = breakdown.categories.find((t) => t.id === el.dataset.cat);
        if (item) {
          centerVal.textContent = item.formattedValue;
          centerLbl.textContent = `${item.id} (${item.percentage}%)`;
        }
      });
      el.addEventListener("mouseleave", () => {
        centerVal.textContent = breakdown.formattedGrandTotal;
        centerLbl.textContent = "Monthly Total";
      });
      el.addEventListener("click", () => {
        onSelectCategory?.(el.dataset.cat);
      });
    });
  }

  _renderSubscriptions(container, model) {
    const { uiState, categories, result } = model;
    const { items, counts, formattedFilteredMonthlyTotal } = result;

    const contentHtml =
      items.length === 0
        ? `<div class="card empty-state">
            <h3>No subscriptions match your filters</h3>
            <p>Try clearing search keywords or switching status filters.</p>
            <button class="btn btn-secondary" type="button" id="clear-filters-btn">Clear Filters</button>
          </div>`
        : uiState.subLayout === "grid"
        ? `<div class="sub-grid">
            ${items
              .map(
                (s) => `
                <article class="card sub-card" data-open-sub="${escapeHtml(s.id)}">
                  <div class="sub-card-top">
                    <div class="vendor-cell">
                      <div class="vendor-avatar" style="background:${escapeHtml(s.color)}">${escapeHtml(s.initials)}</div>
                      <div>
                        <div class="vendor-name">${escapeHtml(s.name)}</div>
                        <div class="vendor-plan">${escapeHtml(s.plan)}</div>
                      </div>
                    </div>
                    <span class="status-pill status-${escapeHtml(s.status)}">${escapeHtml(s.status)}</span>
                  </div>
                  <div class="sub-card-price">${escapeHtml(s.formattedBilled)} <span>${escapeHtml(s.cycleShort)}</span></div>
                  <div class="sub-card-meta">
                    <div><span>Next Renewal</span><strong>${escapeHtml(s.formattedNextDate)}</strong></div>
                    <div><span>Category</span><strong>${escapeHtml(s.category)}</strong></div>
                    <div><span>Payment</span><strong>${s.paymentCardLabel ? escapeHtml(s.paymentCardLabel) : "Unassigned"}</strong></div>
                    <div><span>Seats</span><strong>${s.seatsUsed} / ${s.seatsTotal} used</strong></div>
                  </div>
                </article>`
              )
              .join("")}
          </div>`
        : `<div class="card table-card">
            <div class="table-scroll">
              <table class="sub-table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Category</th>
                    <th>Billing</th>
                    <th>Monthly Eq.</th>
                    <th>Next Renewal</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th style="text-align:right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${items
                    .map(
                      (s) => `
                      <tr data-open-sub="${escapeHtml(s.id)}">
                        <td>
                          <div class="vendor-cell">
                            <div class="vendor-avatar" style="background:${escapeHtml(s.color)}">${escapeHtml(s.initials)}</div>
                            <div>
                              <div class="vendor-name">${escapeHtml(s.name)}</div>
                              <div class="vendor-plan">${escapeHtml(s.plan)} · ${s.seatsUsed}/${s.seatsTotal} seats</div>
                            </div>
                          </div>
                        </td>
                        <td>${escapeHtml(s.category)}</td>
                        <td>
                          <strong>${escapeHtml(s.formattedBilled)}</strong>
                          <span style="color:var(--text-muted);font-size:12px;">${escapeHtml(s.cycleShort)}</span>
                        </td>
                        <td style="font-variant-numeric:tabular-nums;">${escapeHtml(s.formattedMonthly)}/mo</td>
                        <td>
                          <div>${escapeHtml(s.formattedNextDate)}</div>
                          ${s.status === "active" || s.status === "trial" ? urgencyBadge(s.daysUntilRenewal) : ""}
                        </td>
                        <td>${s.paymentCardLabel ? escapeHtml(s.paymentCardLabel) : "—"}</td>
                        <td><span class="status-pill status-${escapeHtml(s.status)}">${escapeHtml(s.status)}</span></td>
                        <td>
                          <div class="row-actions">
                            <button class="icon-btn sm" type="button" data-action="edit" data-id="${escapeHtml(s.id)}" title="Edit subscription" aria-label="Edit ${escapeHtml(s.name)}">
                              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                            </button>
                            <button class="icon-btn sm" type="button" data-action="toggle-pause" data-id="${escapeHtml(s.id)}" title="${s.status === "paused" ? "Resume" : "Pause"}" aria-label="Pause or resume ${escapeHtml(s.name)}">
                              ${
                                s.status === "paused"
                                  ? `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>`
                                  : `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`
                              }
                            </button>
                          </div>
                        </td>
                      </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>`;

    container.innerHTML = `
      <div class="filter-bar">
        <div class="filter-pills">
          ${["all", "active", "trial", "paused", "cancelled"]
            .map(
              (st) => `
              <button class="pill-btn ${uiState.statusFilter === st ? "active" : ""}" type="button" data-status-filter="${st}">
                ${st.charAt(0).toUpperCase() + st.slice(1)} (${counts[st]})
              </button>`
            )
            .join("")}
        </div>

        <div class="filter-controls">
          <select id="filter-category" class="select-control" aria-label="Filter by category">
            <option value="all">All Categories</option>
            ${categories
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${
                    uiState.categoryFilter === c.id ? "selected" : ""
                  }>${escapeHtml(c.id)}</option>`
              )
              .join("")}
          </select>

          <select id="filter-cycle" class="select-control" aria-label="Filter by billing cycle">
            <option value="all">All Cycles</option>
            <option value="monthly" ${uiState.cycleFilter === "monthly" ? "selected" : ""}>Monthly</option>
            <option value="quarterly" ${uiState.cycleFilter === "quarterly" ? "selected" : ""}>Quarterly</option>
            <option value="annual" ${uiState.cycleFilter === "annual" ? "selected" : ""}>Annual</option>
            <option value="weekly" ${uiState.cycleFilter === "weekly" ? "selected" : ""}>Weekly</option>
          </select>

          <select id="sort-subs" class="select-control" aria-label="Sort subscriptions">
            <option value="next-date" ${uiState.sortBy === "next-date" ? "selected" : ""}>Sort: Next Renewal</option>
            <option value="amount-desc" ${uiState.sortBy === "amount-desc" ? "selected" : ""}>Sort: Highest Spend</option>
            <option value="amount-asc" ${uiState.sortBy === "amount-asc" ? "selected" : ""}>Sort: Lowest Spend</option>
            <option value="name" ${uiState.sortBy === "name" ? "selected" : ""}>Sort: Name A–Z</option>
          </select>

          <div class="view-toggle" role="group" aria-label="Layout toggle">
            <button type="button" class="${uiState.subLayout === "table" ? "active" : ""}" data-layout="table" title="Table view" aria-label="Table view">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
            </button>
            <button type="button" class="${uiState.subLayout === "grid" ? "active" : ""}" data-layout="grid" title="Card grid view" aria-label="Card grid view">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
            </button>
          </div>
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;font-size:12.5px;color:var(--text-muted);">
        <span>Showing <strong>${items.length}</strong> subscription${items.length === 1 ? "" : "s"}</span>
        <span>Active monthly total in view: <strong style="color:var(--text-primary)">${escapeHtml(formattedFilteredMonthlyTotal)}/mo</strong></span>
      </div>

      ${contentHtml}
    `;
  }

  _renderCalendar(container, model) {
    const { calendar } = model;
    const cellsHtml = calendar.cells
      .map(
        (cell) => `
        <div class="cal-cell ${cell.outside ? "outside" : ""} ${cell.isToday ? "today" : ""}">
          <div class="cal-day-num">${cell.cellDay}</div>
          ${cell.events
            .map(
              (ev) => `
              <div class="cal-event" style="border-left-color:${escapeHtml(ev.color)}" data-open-sub="${escapeHtml(ev.id)}" title="${escapeHtml(ev.name)} — ${escapeHtml(ev.formattedAmount)}">
                <span class="cal-event-name">${escapeHtml(ev.name)}</span>
                <span>${escapeHtml(ev.compactAmount)}</span>
              </div>`
            )
            .join("")}
        </div>`
      )
      .join("");

    container.innerHTML = `
      <div class="calendar-header">
        <div class="calendar-nav">
          <button class="icon-btn" type="button" id="cal-prev" aria-label="Previous month">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <h2 style="margin:0 8px;font-size:18px;min-width:165px;text-align:center;">${escapeHtml(calendar.monthName)}</h2>
          <button class="icon-btn" type="button" id="cal-next" aria-label="Next month">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
          <button class="btn btn-secondary btn-sm" type="button" id="cal-today">Today</button>
        </div>
        <div style="font-size:13px;color:var(--text-secondary);">
          Scheduled charges this month: <strong style="color:var(--text-primary);font-size:15px;">${escapeHtml(calendar.formattedMonthTotal)}</strong>
        </div>
      </div>

      <p class="calendar-note">Active and trial subscriptions appear on their renewal dates. Future dates are estimates.</p>
      <div class="calendar-grid">
        ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}
        ${cellsHtml}
      </div>
      <section class="calendar-upcoming card">
        <div class="card-header"><div><h2 class="card-title">Active subscriptions</h2><p class="card-subtitle">Your next recorded renewal dates</p></div></div>
        ${
          calendar.activeSubscriptions.length
            ? `<div class="renewal-list">${calendar.activeSubscriptions
                .map(
                  (sub) => `
                  <button type="button" class="calendar-sub-row" data-open-sub="${escapeHtml(sub.id)}">
                    <span><strong>${escapeHtml(sub.name)}</strong><small>${escapeHtml(sub.cycleLabel)} · ${escapeHtml(sub.formattedNextDate)}</small></span>
                    <strong>${escapeHtml(sub.formattedAmount)}</strong>
                  </button>`
                )
                .join("")}</div>`
            : `<div class="empty-state"><p>No active subscriptions yet. Add a subscription to see its renewals.</p></div>`
        }
      </section>
    `;
  }

  _renderBilling(container, model) {
    const { currency, paymentSummaries, budgetStatus } = model;

    const cardsHtml = paymentSummaries
      .map(
        (pm) => `
        <div class="payment-card-item">
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="card-brand-chip">${escapeHtml(pm.brand.toUpperCase())}</div>
            <div>
              <div style="font-weight:700;">${escapeHtml(pm.label)}</div>
              <div style="font-size:12px;color:var(--text-muted);">•••• ${escapeHtml(pm.last4)} · Exp ${escapeHtml(pm.expiry)} · ${pm.activeCount} active plan${pm.activeCount === 1 ? "" : "s"}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="text-align:right;">
              <div style="font-weight:700;font-variant-numeric:tabular-nums;">${escapeHtml(pm.formattedMonthlySum)}</div>
              <div style="font-size:11px;color:var(--text-muted);">per month</div>
            </div>
            <button class="icon-btn sm" type="button" data-delete-card="${escapeHtml(pm.id)}" title="Remove payment method" aria-label="Remove ${escapeHtml(pm.label)}">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
            </button>
          </div>
        </div>`
      )
      .join("");

    const budgetsHtml = budgetStatus.categories
      .map(
        (cat) => `
        <div class="budget-item">
          <div class="budget-item-head">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="legend-dot" style="background:${escapeHtml(cat.color)}"></span>
              <strong>${escapeHtml(cat.id)}</strong>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-variant-numeric:tabular-nums;color:var(--text-secondary);">${escapeHtml(cat.formattedSpend)} /</span>
              <input class="budget-input" type="number" min="0" step="10" value="${cat.cap}" data-budget-cat="${escapeHtml(cat.id)}" aria-label="${escapeHtml(cat.id)} monthly budget cap" />
            </div>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${escapeHtml(cat.barClass)}" style="width:${cat.pct}%"></div>
          </div>
        </div>`
      )
      .join("");

    container.innerHTML = `
      <div class="billing-grid">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Payment Methods</h2>
              <p class="card-subtitle">Cards linked to recurring subscriptions</p>
            </div>
            <button class="btn btn-primary btn-sm" type="button" id="add-card-btn">+ Add Card</button>
          </div>
          <div class="payment-cards-list">${cardsHtml || `<p style="color:var(--text-muted)">No payment methods added.</p>`}</div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Category Monthly Budgets</h2>
              <p class="card-subtitle">Adjust monthly caps (${escapeHtml(currency)}) to trigger spend alerts</p>
            </div>
          </div>
          <div class="budget-list">${budgetsHtml}</div>
        </div>
      </div>
    `;
  }

  _renderInsights(container, model) {
    const { insights } = model;

    if (!insights.length) {
      container.innerHTML = `
        <div class="card empty-state">
          <h3>Everything looks well optimized</h3>
          <p>No expiring trials, over-budget categories, or under-utilized seats detected right now.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="insights-grid">
        ${insights
          .map(
            (ins) => `
            <article class="card insight-card ${escapeHtml(ins.severity)}">
              <span class="insight-tag">${escapeHtml(ins.tag)}</span>
              <h3 style="margin:0;font-size:15px;">${escapeHtml(ins.title)}</h3>
              <p style="margin:0;color:var(--text-secondary);font-size:13px;flex:1;">${escapeHtml(ins.description)}</p>
              <div style="padding-top:6px;">
                ${
                  ins.subId
                    ? `<button class="btn btn-secondary btn-sm" type="button" data-open-sub="${escapeHtml(ins.subId)}">${escapeHtml(ins.actionLabel)}</button>`
                    : `<button class="btn btn-secondary btn-sm" type="button" data-nav="${escapeHtml(ins.actionView)}">${escapeHtml(ins.actionLabel)}</button>`
                }
              </div>
            </article>`
          )
          .join("")}
      </div>
    `;
  }

  openDrawer(detail) {
    if (!detail) return;

    const avatar = document.getElementById("drawer-avatar");
    avatar.style.background = detail.color || "#4f46e5";
    avatar.textContent = detail.initials;

    document.getElementById("drawer-title").textContent = detail.name;
    document.getElementById("drawer-subtitle").textContent = `${detail.plan} · ${detail.category}`;

    document.getElementById("drawer-body").innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span class="status-pill status-${escapeHtml(detail.status)}">${escapeHtml(detail.status)}</span>
        <span style="font-size:12px;color:var(--text-muted);">Auto-renew: <strong>${detail.autoRenew ? "Enabled" : "Off"}</strong></span>
      </div>

      <div class="drawer-stat-grid">
        <div class="drawer-stat">
          <div class="drawer-stat-lbl">Billed Amount</div>
          <div class="drawer-stat-val">${escapeHtml(detail.formattedBilled)} <small style="font-weight:500;color:var(--text-muted)">${escapeHtml(detail.cycleShort)}</small></div>
        </div>
        <div class="drawer-stat">
          <div class="drawer-stat-lbl">Monthly Equivalent</div>
          <div class="drawer-stat-val">${escapeHtml(detail.formattedMonthly)}/mo</div>
        </div>
        <div class="drawer-stat">
          <div class="drawer-stat-lbl">Annualized Cost</div>
          <div class="drawer-stat-val">${escapeHtml(detail.formattedAnnual)}/yr</div>
        </div>
        <div class="drawer-stat">
          <div class="drawer-stat-lbl">Next Renewal</div>
          <div class="drawer-stat-val" style="font-size:14px;">${escapeHtml(detail.formattedNextDate)}</div>
        </div>
      </div>

      <div>
        <h3 class="drawer-section-title">License &amp; Payment</h3>
        <div class="history-list">
          <div class="history-item">
            <span>Seat Utilization</span>
            <strong>${detail.seatsUsed} / ${detail.seatsTotal} seats active</strong>
          </div>
          <div class="history-item">
            <span>Payment Method</span>
            <strong>${escapeHtml(detail.paymentDisplay)}</strong>
          </div>
          <div class="history-item">
            <span>Original Currency</span>
            <strong>${escapeHtml(detail.originalMoneyDisplay)}</strong>
          </div>
        </div>
      </div>

      <div>
        <h3 class="drawer-section-title">Notes</h3>
        <div class="drawer-stat" style="font-size:13px;color:var(--text-secondary);">
          ${escapeHtml(detail.notes || "No notes added for this subscription.")}
        </div>
      </div>

      <div>
        <h3 class="drawer-section-title">Recent Billing History</h3>
        <div class="history-list">
          ${detail.billingHistory
            .map(
              (h) => `
              <div class="history-item">
                <span>${escapeHtml(h.formattedDate)} · <span style="color:var(--text-muted)">${escapeHtml(h.status)}</span></span>
                <strong>${escapeHtml(h.formattedAmount)}</strong>
              </div>`
            )
            .join("")}
        </div>
      </div>
    `;

    const pauseLabel = detail.status === "paused" ? "Resume Plan" : "Pause Plan";
    document.getElementById("drawer-footer").innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" type="button" id="drawer-edit-btn">Edit</button>
        <button class="btn btn-secondary btn-sm" type="button" id="drawer-renew-btn">Mark Renewed</button>
        ${detail.status !== "cancelled" ? `<button class="btn btn-secondary btn-sm" type="button" id="drawer-pause-btn">${pauseLabel}</button>` : ""}
      </div>
      <div style="display:flex;gap:8px;">
        ${detail.status !== "cancelled" ? `<button class="btn btn-ghost btn-sm" type="button" id="drawer-cancel-btn" style="color:var(--danger)">Cancel Plan</button>` : ""}
        <button class="btn btn-danger btn-sm" type="button" id="drawer-delete-btn">Delete</button>
      </div>
    `;

    document.getElementById("drawer-edit-btn").onclick = () => {
      this.closeDrawer();
      this._handlers.onRequestSubModal?.(detail.id);
    };
    document.getElementById("drawer-renew-btn").onclick = () => {
      this._handlers.onMarkRenewed?.(detail.id);
    };
    const pauseBtn = document.getElementById("drawer-pause-btn");
    if (pauseBtn) {
      pauseBtn.onclick = () => {
        this._handlers.onTogglePause?.(detail.id);
      };
    }
    const cancelBtn = document.getElementById("drawer-cancel-btn");
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        this.openConfirm(`Cancel ${detail.name} (${detail.plan})? Auto-renew will be turned off.`, () => {
          this._handlers.onCancelSubscription?.(detail.id);
        });
      };
    }
    document.getElementById("drawer-delete-btn").onclick = () => {
      this.openConfirm(`Permanently delete ${detail.name}? This cannot be undone.`, () => {
        this._handlers.onDeleteSubscription?.(detail.id);
      });
    };

    const overlay = document.getElementById("drawer-overlay");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
  }

  closeDrawer() {
    const overlay = document.getElementById("drawer-overlay");
    if (!overlay) return;
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }

  openSubModal({ subscription = null, categories = [], paymentMethods = [], defaultCurrency = "USD", defaultNextDate = "" }) {
    const catSelect = document.getElementById("sub-category");
    catSelect.innerHTML = categories
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)}</option>`)
      .join("");

    const pmSelect = document.getElementById("sub-payment");
    pmSelect.innerHTML =
      `<option value="">Unassigned</option>` +
      paymentMethods
        .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.label)} (•••• ${escapeHtml(p.last4)})</option>`)
        .join("");

    const form = document.getElementById("sub-form");
    form.reset();

    if (subscription) {
      document.getElementById("sub-modal-title").textContent = `Edit ${subscription.name}`;
      document.getElementById("sub-id").value = subscription.id;
      document.getElementById("sub-name").value = subscription.name;
      document.getElementById("sub-plan").value = subscription.plan;
      document.getElementById("sub-category").value = subscription.category;
      document.getElementById("sub-status").value = subscription.status;
      document.getElementById("sub-currency").value = subscription.currency || "USD";
      document.getElementById("sub-amount").value = subscription.amount;
      document.getElementById("sub-cycle").value = subscription.cycle;
      document.getElementById("sub-next-date").value = subscription.nextDate;
      document.getElementById("sub-payment").value = subscription.paymentId ?? "";
      document.getElementById("sub-seats-used").value = subscription.seatsUsed;
      document.getElementById("sub-seats-total").value = subscription.seatsTotal;
      document.getElementById("sub-color").value = subscription.color || "#4f46e5";
      document.getElementById("sub-autorenew").checked = Boolean(subscription.autoRenew);
      document.getElementById("sub-notes").value = subscription.notes || "";
    } else {
      document.getElementById("sub-modal-title").textContent = "New Subscription";
      document.getElementById("sub-id").value = "";
      document.getElementById("sub-currency").value = defaultCurrency || "USD";
      document.getElementById("sub-next-date").value = defaultNextDate;
      document.getElementById("sub-payment").value = (paymentMethods[0] && paymentMethods[0].id) || "";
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

  closeSubModal() {
    const overlay = document.getElementById("sub-modal-overlay");
    if (!overlay) return;
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }

  openCardModal() {
    document.getElementById("card-form").reset();
    const overlay = document.getElementById("card-modal-overlay");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    document.getElementById("card-label").focus();
  }

  closeCardModal() {
    const overlay = document.getElementById("card-modal-overlay");
    if (!overlay) return;
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }

  openConfirm(message, onConfirm) {
    document.getElementById("confirm-message").textContent = message;
    this._confirmCallback = onConfirm;
    const overlay = document.getElementById("confirm-modal-overlay");
    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
  }

  closeConfirm() {
    this._confirmCallback = null;
    const overlay = document.getElementById("confirm-modal-overlay");
    if (!overlay) return;
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
  }

  openMobileSidebar() {
    document.getElementById("sidebar")?.classList.add("open");
    document.getElementById("sidebar-backdrop")?.classList.add("open");
  }

  closeMobileSidebar() {
    document.getElementById("sidebar")?.classList.remove("open");
    document.getElementById("sidebar-backdrop")?.classList.remove("open");
  }

  showToast(msg) {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3000);
  }

  triggerCsvDownload(csvContent, filename) {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
}
