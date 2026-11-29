(function (global) {
  "use strict";

  const Data = global.Cadence.Data;

  function buildMonthlySeries(subscriptions, currency) {
    const active = subscriptions.filter((s) => s.status === "active" || s.status === "trial");
    const now = new Date();
    return Array.from({ length: 6 }, (_, offset) => {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const label = d.toLocaleDateString("en-US", { month: "short" });
      const value = active.reduce((sum, sub) => sum +
        Data.renewalDaysInMonth(sub, d.getFullYear(), d.getMonth()).length *
        Data.convertCurrency(sub.amount, sub.currency, currency), 0);
      return {
        label,
        value,
        isCurrent: offset === 0,
      };
    });
  }

  function renderSpendTrendChart(container, subscriptions, currency) {
    if (!container) return;
    const series = buildMonthlySeries(subscriptions, currency);
    const highestValue = Math.max(...series.map((s) => s.value));
    const maxVal = highestValue > 0 ? highestValue * 1.25 : 1;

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

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map((ratio) => {
        const y = padT + plotH * (1 - ratio);
        const val = maxVal * ratio;
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="3 3" />
          <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="11">${Data.formatMoney(val, currency).replace(/\.00$/, "")}</text>
        `;
      })
      .join("");

    const bars = series
      .map((pt, i) => {
        const x = padL + i * slotW + (slotW - barW) / 2;
        const barH = pt.value > 0 ? Math.max(2, (pt.value / maxVal) * plotH) : 0;
        const y = padT + plotH - barH;
        const fill = pt.isCurrent ? "var(--accent)" : "var(--accent-soft)";
        const stroke = pt.isCurrent ? "var(--accent)" : "var(--accent)";
        return `
          <g class="trend-bar-group" data-label="${pt.label}" data-value="${Data.formatMoney(pt.value, currency)}">
            <title>${pt.label}: ${Data.formatMoney(pt.value, currency)}</title>
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="6"
              fill="${fill}" stroke="${stroke}" stroke-opacity="${pt.isCurrent ? "1" : "0.45"}" stroke-width="1.2"
              style="transition:opacity 0.15s;" />
            <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(padT + 10, y - 7).toFixed(1)}" text-anchor="middle"
              fill="var(--text-secondary)" font-weight="600" font-size="10">${Data.formatMoney(pt.value, currency).replace(/\.00$/, "")}</text>
            <text x="${(x + barW / 2).toFixed(1)}" y="${height - 10}" text-anchor="middle"
              fill="${pt.isCurrent ? "var(--text-primary)" : "var(--text-muted)"}" font-weight="${pt.isCurrent ? "700" : "500"}" font-size="11.5">${pt.label}</text>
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

  function renderCategoryDonut(container, subscriptions, currency, onSelectCategory) {
    if (!container) return;
    const active = subscriptions.filter((s) => s.status === "active" || s.status === "trial");

    const totals = Data.CATEGORIES.map((cat) => {
      const value = active
        .filter((s) => s.category === cat.id)
        .reduce((sum, s) => sum + Data.toMonthlyAmount(s, currency), 0);
      return { id: cat.id, color: cat.color, value };
    })
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);

    const grandTotal = totals.reduce((sum, t) => sum + t.value, 0);

    if (grandTotal <= 0) {
      container.innerHTML = `<div class="empty-state"><p>No active spend to visualize yet.</p></div>`;
      return;
    }

    const size = 180;
    const cx = 90;
    const cy = 90;
    const r = 68;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    const segments = totals
      .map((item) => {
        const pct = item.value / grandTotal;
        const dash = pct * circumference;
        const gap = circumference - dash;
        const seg = `
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${item.color}" stroke-width="22"
            stroke-dasharray="${dash.toFixed(2)} ${gap.toFixed(2)}"
            stroke-dashoffset="${(-offset).toFixed(2)}"
            transform="rotate(-90 ${cx} ${cy})"
            data-cat="${Data.escapeHtml(item.id)}"
            data-val="${Data.formatMoney(item.value, currency)}"
            data-pct="${Math.round(pct * 100)}%"
            style="cursor:pointer;transition:stroke-width 0.15s;" />
        `;
        offset += dash;
        return seg;
      })
      .join("");

    const legend = totals
      .map((item) => {
        const pct = Math.round((item.value / grandTotal) * 100);
        return `
          <div class="legend-item" data-cat="${Data.escapeHtml(item.id)}">
            <div class="legend-left">
              <span class="legend-dot" style="background:${item.color}"></span>
              <span>${Data.escapeHtml(item.id)}</span>
            </div>
            <span class="legend-val">${Data.formatMoney(item.value, currency)} <small style="color:var(--text-muted);font-weight:500;">(${pct}%)</small></span>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="donut-layout">
        <div class="donut-svg-wrap">
          <svg viewBox="0 0 ${size} ${size}" width="180" height="180" role="img" aria-label="Spend by category">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border)" stroke-width="22" />
            ${segments}
          </svg>
          <div class="donut-center">
            <div class="donut-center-val" id="donut-center-val">${Data.formatMoney(grandTotal, currency)}</div>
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
        const item = totals.find((t) => t.id === el.dataset.cat);
        if (item) {
          centerVal.textContent = Data.formatMoney(item.value, currency);
          centerLbl.textContent = `${item.id} (${Math.round((item.value / grandTotal) * 100)}%)`;
        }
      });
      el.addEventListener("mouseleave", () => {
        centerVal.textContent = Data.formatMoney(grandTotal, currency);
        centerLbl.textContent = "Monthly Total";
      });
      el.addEventListener("click", () => {
        if (typeof onSelectCategory === "function") onSelectCategory(el.dataset.cat);
      });
    });
  }

  global.Cadence = global.Cadence || {};
  global.Cadence.Charts = {
    renderSpendTrendChart,
    renderCategoryDonut,
  };
})(window);
