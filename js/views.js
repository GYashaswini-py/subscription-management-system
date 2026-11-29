(function (global) {
  "use strict";

  const Data = global.Cadence.Data;
  const Charts = global.Cadence.Charts;

  function urgencyBadge(days) {
    if (days < 0) return `<span class="urgency-tag urgent">Overdue</span>`;
    if (days === 0) return `<span class="urgency-tag urgent">Due today</span>`;
    if (days === 1) return `<span class="urgency-tag urgent">Tomorrow</span>`;
    if (days <= 5) return `<span class="urgency-tag soon">In ${days} days</span>`;
    return `<span class="urgency-tag">In ${days} days</span>`;
  }

  function renderOverview(container, state, handlers) {
    const curr = state.displayCurrency || "USD";
    const activeSubs = state.subscriptions.filter((s) => s.status === "active" || s.status === "trial");
    const monthlySpend = activeSubs.reduce((sum, s) => sum + Data.toMonthlyAmount(s, curr), 0);
    const annualSpend = monthlySpend * 12;

    const upcoming7 = activeSubs
      .filter((s) => {
        const d = Data.daysUntil(s.nextDate);
        return d >= 0 && d <= 7;
      })
      .reduce((sum, s) => sum + Data.convertCurrency(s.amount, s.currency, curr), 0);

    const upcoming30List = activeSubs
      .slice()
      .sort((a, b) => Data.daysUntil(a.nextDate) - Data.daysUntil(b.nextDate))
      .slice(0, 6);

    const unusedSeatsSubs = activeSubs.filter((s) => s.seatsTotal > 0 && s.seatsUsed < s.seatsTotal);
    const totalUnusedSeats = unusedSeatsSubs.reduce((sum, s) => sum + (s.seatsTotal - s.seatsUsed), 0);
    const potentialSavings = unusedSeatsSubs.reduce((sum, s) => {
      const ratio = (s.seatsTotal - s.seatsUsed) / s.seatsTotal;
      return sum + Data.toMonthlyAmount(s, curr) * ratio;
    }, 0);

    const trialCount = state.subscriptions.filter((s) => s.status === "trial").length;
    const pausedCount = state.subscriptions.filter((s) => s.status === "paused").length;

    container.innerHTML = `
      <section class="kpi-grid">
        <div class="card kpi-card">
          <div class="kpi-head">
            <span>Monthly Recurring Spend</span>
            <div class="kpi-icon">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
          </div>
          <div class="kpi-value">${Data.formatMoney(monthlySpend, curr)}</div>
          <div class="kpi-meta">
            <span class="delta neutral">${Data.formatMoney(annualSpend, curr)}/yr</span>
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
          <div class="kpi-value">${activeSubs.length}</div>
          <div class="kpi-meta">
            <span class="delta neutral">${trialCount} trial · ${pausedCount} paused</span>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="kpi-head">
            <span>Due Next 7 Days</span>
            <div class="kpi-icon warning">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
          </div>
          <div class="kpi-value">${Data.formatMoney(upcoming7, curr)}</div>
          <div class="kpi-meta">
            <span>Across ${activeSubs.filter((s) => { const d = Data.daysUntil(s.nextDate); return d >= 0 && d <= 7; }).length} scheduled charges</span>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="kpi-head">
            <span>Reclaimable Savings</span>
            <div class="kpi-icon info">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
            </div>
          </div>
          <div class="kpi-value">${Data.formatMoney(potentialSavings, curr)}<small style="font-size:13px;font-weight:500;color:var(--text-muted)">/mo</small></div>
          <div class="kpi-meta">
            <span class="delta down">${totalUnusedSeats} unused seat${totalUnusedSeats === 1 ? "" : "s"}</span>
            <span>across ${unusedSeatsSubs.length} plans</span>
          </div>
        </div>
      </section>

      <section class="analytics-grid">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Upcoming Renewal Forecast</h2>
              <p class="card-subtitle">Estimated scheduled charges over the next 6 months (${curr})</p>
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
            ${upcoming30List.length === 0
              ? `<div class="empty-state"><p>No active renewals scheduled.</p></div>`
              : upcoming30List
                  .map((sub) => {
                    const days = Data.daysUntil(sub.nextDate);
                    const amt = Data.convertCurrency(sub.amount, sub.currency, curr);
                    return `
                      <div class="renewal-row" data-open-sub="${sub.id}">
                        <div class="vendor-cell">
                          <div class="vendor-avatar" style="background:${sub.color || "#4f46e5"}">${Data.getInitials(sub.name)}</div>
                          <div>
                            <div class="vendor-name">${Data.escapeHtml(sub.name)}</div>
                            <div class="vendor-plan">${Data.escapeHtml(sub.plan)} · ${Data.formatDate(sub.nextDate)}</div>
                          </div>
                        </div>
                        <div class="renewal-right">
                          <div class="renewal-amount">${Data.formatMoney(amt, curr)}</div>
                          ${urgencyBadge(days)}
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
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
            ${activeSubs
              .slice()
              .sort((a, b) => Data.toMonthlyAmount(b, curr) - Data.toMonthlyAmount(a, curr))
              .slice(0, 5)
              .map((sub) => {
                const monthly = Data.toMonthlyAmount(sub, curr);
                const pct = sub.seatsTotal > 0 ? Math.round((sub.seatsUsed / sub.seatsTotal) * 100) : 100;
                const fillClass = pct < 60 ? "warning" : "success";
                return `
                  <div class="renewal-row" data-open-sub="${sub.id}">
                    <div style="flex:1;min-width:0;">
                      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                        <span class="vendor-name">${Data.escapeHtml(sub.name)}</span>
                        <span class="renewal-amount">${Data.formatMoney(monthly, curr)}/mo</span>
                      </div>
                      <div class="progress-track">
                        <div class="progress-fill ${fillClass}" style="width:${pct}%"></div>
                      </div>
                      <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">
                        ${sub.seatsUsed || 1} / ${sub.seatsTotal || 1} seats used (${pct}%)
                      </div>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      </section>
    `;

    Charts.renderSpendTrendChart(container.querySelector("#overview-trend-chart"), state.subscriptions, curr);
    Charts.renderCategoryDonut(container.querySelector("#overview-donut-chart"), state.subscriptions, curr, (cat) => {
      handlers.filterByCategory(cat);
    });
  }

  function renderSubscriptions(container, state, uiState) {
    const curr = state.displayCurrency || "USD";
    const query = (uiState.search || "").trim().toLowerCase();

    const filtered = state.subscriptions
      .filter((s) => {
        if (uiState.statusFilter !== "all" && s.status !== uiState.statusFilter) return false;
        if (uiState.categoryFilter !== "all" && s.category !== uiState.categoryFilter) return false;
        if (uiState.cycleFilter !== "all" && s.cycle !== uiState.cycleFilter) return false;
        if (query) {
          const hay = `${s.name} ${s.plan} ${s.category} ${s.notes || ""}`.toLowerCase();
          if (!hay.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (uiState.sortBy === "amount-desc") return Data.toMonthlyAmount(b, curr) - Data.toMonthlyAmount(a, curr);
        if (uiState.sortBy === "amount-asc") return Data.toMonthlyAmount(a, curr) - Data.toMonthlyAmount(b, curr);
        if (uiState.sortBy === "name") return a.name.localeCompare(b.name);
        return Data.daysUntil(a.nextDate) - Data.daysUntil(b.nextDate);
      });

    const counts = {
      all: state.subscriptions.length,
      active: state.subscriptions.filter((s) => s.status === "active").length,
      trial: state.subscriptions.filter((s) => s.status === "trial").length,
      paused: state.subscriptions.filter((s) => s.status === "paused").length,
      cancelled: state.subscriptions.filter((s) => s.status === "cancelled").length,
    };

    const filteredMonthlyTotal = filtered
      .filter((s) => s.status === "active" || s.status === "trial")
      .reduce((sum, s) => sum + Data.toMonthlyAmount(s, curr), 0);

    const paymentMap = Object.fromEntries(state.paymentMethods.map((p) => [p.id, p]));

    const contentHtml =
      filtered.length === 0
        ? `<div class="card empty-state">
            <h3>No subscriptions match your filters</h3>
            <p>Try clearing search keywords or switching status filters.</p>
            <button class="btn btn-secondary" type="button" id="clear-filters-btn">Clear Filters</button>
          </div>`
        : uiState.subLayout === "grid"
        ? `<div class="sub-grid">
            ${filtered
              .map((s) => {
                const amt = Data.convertCurrency(s.amount, s.currency, curr);
                const pm = paymentMap[s.paymentId];
                return `
                  <article class="card sub-card" data-open-sub="${s.id}">
                    <div class="sub-card-top">
                      <div class="vendor-cell">
                        <div class="vendor-avatar" style="background:${s.color || "#4f46e5"}">${Data.getInitials(s.name)}</div>
                        <div>
                          <div class="vendor-name">${Data.escapeHtml(s.name)}</div>
                          <div class="vendor-plan">${Data.escapeHtml(s.plan)}</div>
                        </div>
                      </div>
                      <span class="status-pill status-${s.status}">${s.status}</span>
                    </div>
                    <div class="sub-card-price">${Data.formatMoney(amt, curr)} <span>${Data.cycleShort(s.cycle)}</span></div>
                    <div class="sub-card-meta">
                      <div><span>Next Renewal</span><strong>${Data.formatDate(s.nextDate)}</strong></div>
                      <div><span>Category</span><strong>${Data.escapeHtml(s.category)}</strong></div>
                      <div><span>Payment</span><strong>${pm ? `${pm.brand} •••• ${pm.last4}` : "Unassigned"}</strong></div>
                      <div><span>Seats</span><strong>${s.seatsUsed || 1} / ${s.seatsTotal || 1} used</strong></div>
                    </div>
                  </article>
                `;
              })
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
                  ${filtered
                    .map((s) => {
                      const billed = Data.convertCurrency(s.amount, s.currency, curr);
                      const monthly = Data.toMonthlyAmount(s, curr);
                      const pm = paymentMap[s.paymentId];
                      const days = Data.daysUntil(s.nextDate);
                      return `
                        <tr data-open-sub="${s.id}">
                          <td>
                            <div class="vendor-cell">
                              <div class="vendor-avatar" style="background:${s.color || "#4f46e5"}">${Data.getInitials(s.name)}</div>
                              <div>
                                <div class="vendor-name">${Data.escapeHtml(s.name)}</div>
                                <div class="vendor-plan">${Data.escapeHtml(s.plan)} · ${s.seatsUsed || 1}/${s.seatsTotal || 1} seats</div>
                              </div>
                            </div>
                          </td>
                          <td>${Data.escapeHtml(s.category)}</td>
                          <td>
                            <strong>${Data.formatMoney(billed, curr)}</strong>
                            <span style="color:var(--text-muted);font-size:12px;">${Data.cycleShort(s.cycle)}</span>
                          </td>
                          <td style="font-variant-numeric:tabular-nums;">${Data.formatMoney(monthly, curr)}/mo</td>
                          <td>
                            <div>${Data.formatDate(s.nextDate)}</div>
                            ${s.status === "active" || s.status === "trial" ? urgencyBadge(days) : ""}
                          </td>
                          <td>${pm ? `${pm.brand} •••• ${pm.last4}` : "—"}</td>
                          <td><span class="status-pill status-${s.status}">${s.status}</span></td>
                          <td>
                            <div class="row-actions">
                              <button class="icon-btn sm" type="button" data-action="edit" data-id="${s.id}" title="Edit subscription" aria-label="Edit ${Data.escapeHtml(s.name)}">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                              </button>
                              <button class="icon-btn sm" type="button" data-action="toggle-pause" data-id="${s.id}" title="${s.status === "paused" ? "Resume" : "Pause"}" aria-label="Pause or resume ${Data.escapeHtml(s.name)}">
                                ${s.status === "paused"
                                  ? `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>`
                                  : `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`}
                              </button>
                            </div>
                          </td>
                        </tr>
                      `;
                    })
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
            ${Data.CATEGORIES.map(
              (c) => `<option value="${Data.escapeHtml(c.id)}" ${uiState.categoryFilter === c.id ? "selected" : ""}>${Data.escapeHtml(c.id)}</option>`
            ).join("")}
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
        <span>Showing <strong>${filtered.length}</strong> subscription${filtered.length === 1 ? "" : "s"}</span>
        <span>Active monthly total in view: <strong style="color:var(--text-primary)">${Data.formatMoney(filteredMonthlyTotal, curr)}/mo</strong></span>
      </div>

      ${contentHtml}
    `;
  }

  function renderCalendar(container, state, uiState) {
    const curr = state.displayCurrency || "USD";
    const year = uiState.calYear;
    const month = uiState.calMonth; // 0-indexed

    const firstDay = new Date(year, month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const monthName = firstDay.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const activeSubs = state.subscriptions.filter((s) => s.status === "active" || s.status === "trial");

    // Show actual and projected renewals for each supported billing cycle.
    const eventsByDay = {};
    let monthTotal = 0;

    activeSubs.forEach((s) => {
      Data.renewalDaysInMonth(s, year, month).forEach((day) => {
        (eventsByDay[day] ||= []).push(s);
        monthTotal += Data.convertCurrency(s.amount, s.currency, curr);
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

      const isToday = iso === todayIso;
      const evts = !outside ? eventsByDay[dayNum] || [] : [];

      cells.push(`
        <div class="cal-cell ${outside ? "outside" : ""} ${isToday ? "today" : ""}">
          <div class="cal-day-num">${cellDay}</div>
          ${evts
            .map((s) => {
              const amt = Data.convertCurrency(s.amount, s.currency, curr);
              return `
                <div class="cal-event" style="border-left-color:${s.color || "#4f46e5"}" data-open-sub="${s.id}" title="${Data.escapeHtml(s.name)} — ${Data.formatMoney(amt, curr)}">
                  <span class="cal-event-name">${Data.escapeHtml(s.name)}</span>
                  <span>${Data.formatMoney(amt, curr).replace(/\.00$/, "")}</span>
                </div>
              `;
            })
            .join("")}
        </div>
      `);
    }

    container.innerHTML = `
      <div class="calendar-header">
        <div class="calendar-nav">
          <button class="icon-btn" type="button" id="cal-prev" aria-label="Previous month">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <h2 style="margin:0 8px;font-size:18px;min-width:165px;text-align:center;">${monthName}</h2>
          <button class="icon-btn" type="button" id="cal-next" aria-label="Next month">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
          <button class="btn btn-secondary btn-sm" type="button" id="cal-today">Today</button>
        </div>
        <div style="font-size:13px;color:var(--text-secondary);">
          Scheduled charges this month: <strong style="color:var(--text-primary);font-size:15px;">${Data.formatMoney(monthTotal, curr)}</strong>
        </div>
      </div>

      <p class="calendar-note">Active and trial subscriptions appear on their renewal dates. Future dates are estimates.</p>
      <div class="calendar-grid">
        ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}
        ${cells.join("")}
      </div>
      <section class="calendar-upcoming card">
        <div class="card-header"><div><h2 class="card-title">Active subscriptions</h2><p class="card-subtitle">Your next recorded renewal dates</p></div></div>
        ${activeSubs.length ? `<div class="renewal-list">${activeSubs.slice().sort((a, b) => (a.nextDate || "9999").localeCompare(b.nextDate || "9999")).map(sub => `
          <button type="button" class="calendar-sub-row" data-open-sub="${Data.escapeHtml(sub.id)}">
            <span><strong>${Data.escapeHtml(sub.name)}</strong><small>${Data.escapeHtml(Data.cycleLabel(sub.cycle))} · ${sub.nextDate ? Data.escapeHtml(Data.formatDate(sub.nextDate)) : "No date set"}</small></span>
            <strong>${Data.formatMoney(Data.convertCurrency(sub.amount, sub.currency, curr), curr)}</strong>
          </button>`).join("")}</div>` : `<div class="empty-state"><p>No active subscriptions yet. Add a subscription to see its renewals.</p></div>`}
      </section>
    `;
  }

  function renderBilling(container, state) {
    const curr = state.displayCurrency || "USD";
    const activeSubs = state.subscriptions.filter((s) => s.status === "active" || s.status === "trial");

    const cardsHtml = state.paymentMethods
      .map((pm) => {
        const linked = activeSubs.filter((s) => s.paymentId === pm.id);
        const monthlySum = linked.reduce((sum, s) => sum + Data.toMonthlyAmount(s, curr), 0);
        return `
          <div class="payment-card-item">
            <div style="display:flex;align-items:center;gap:12px;">
              <div class="card-brand-chip">${Data.escapeHtml(pm.brand.toUpperCase())}</div>
              <div>
                <div style="font-weight:700;">${Data.escapeHtml(pm.label)}</div>
                <div style="font-size:12px;color:var(--text-muted);">•••• ${Data.escapeHtml(pm.last4)} · Exp ${Data.escapeHtml(pm.expiry)} · ${linked.length} active plan${linked.length === 1 ? "" : "s"}</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:12px;">
              <div style="text-align:right;">
                <div style="font-weight:700;font-variant-numeric:tabular-nums;">${Data.formatMoney(monthlySum, curr)}</div>
                <div style="font-size:11px;color:var(--text-muted);">per month</div>
              </div>
              <button class="icon-btn sm" type="button" data-delete-card="${pm.id}" title="Remove payment method" aria-label="Remove ${Data.escapeHtml(pm.label)}">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
              </button>
            </div>
          </div>
        `;
      })
      .join("");

    const budgetsHtml = Data.CATEGORIES.map((cat) => {
      const cap = Number((state.categoryBudgets && state.categoryBudgets[cat.id]) || 0);
      const spend = activeSubs
        .filter((s) => s.category === cat.id)
        .reduce((sum, s) => sum + Data.toMonthlyAmount(s, curr), 0);
      const pct = cap > 0 ? Math.min(100, Math.round((spend / cap) * 100)) : 0;
      const barClass = spend > cap ? "danger" : pct >= 85 ? "warning" : "";
      return `
        <div class="budget-item">
          <div class="budget-item-head">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="legend-dot" style="background:${cat.color}"></span>
              <strong>${Data.escapeHtml(cat.id)}</strong>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-variant-numeric:tabular-nums;color:var(--text-secondary);">${Data.formatMoney(spend, curr)} /</span>
              <input class="budget-input" type="number" min="0" step="10" value="${cap}" data-budget-cat="${Data.escapeHtml(cat.id)}" aria-label="${Data.escapeHtml(cat.id)} monthly budget cap" />
            </div>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${barClass}" style="width:${pct}%"></div>
          </div>
        </div>
      `;
    }).join("");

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
              <p class="card-subtitle">Adjust monthly caps (${curr}) to trigger spend alerts</p>
            </div>
          </div>
          <div class="budget-list">${budgetsHtml}</div>
        </div>
      </div>
    `;
  }

  function renderInsights(container, state) {
    const insights = Data.computeInsights(state);

    if (insights.length === 0) {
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
            <article class="card insight-card ${ins.severity}">
              <span class="insight-tag">${Data.escapeHtml(ins.tag)}</span>
              <h3 style="margin:0;font-size:15px;">${Data.escapeHtml(ins.title)}</h3>
              <p style="margin:0;color:var(--text-secondary);font-size:13px;flex:1;">${Data.escapeHtml(ins.description)}</p>
              <div style="padding-top:6px;">
                ${ins.subId
                  ? `<button class="btn btn-secondary btn-sm" type="button" data-open-sub="${ins.subId}">${Data.escapeHtml(ins.actionLabel)}</button>`
                  : `<button class="btn btn-secondary btn-sm" type="button" data-nav="${ins.actionView}">${Data.escapeHtml(ins.actionLabel)}</button>`}
              </div>
            </article>
          `
          )
          .join("")}
      </div>
    `;
  }

  global.Cadence = global.Cadence || {};
  global.Cadence.Views = {
    renderOverview,
    renderSubscriptions,
    renderCalendar,
    renderBilling,
    renderInsights,
  };
})(window);
