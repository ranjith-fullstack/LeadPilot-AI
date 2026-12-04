const Decimal = require("decimal.js");

function D(value) {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  return new Decimal(value);
}

function money(value) {
  return D(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function toNumber(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function planPrice(plan, interval) {
  if (!plan) return money(0);
  return money(interval === "ANNUAL" ? plan.annualPrice : plan.monthlyPrice);
}

function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

// Adds a billing interval in UTC while clamping to valid month-end days.
function addInterval(date, interval) {
  const base = new Date(date.getTime());
  const day = base.getUTCDate();
  if (interval === "ANNUAL") {
    const year = base.getUTCFullYear() + 1;
    const month = base.getUTCMonth();
    base.setUTCDate(1);
    base.setUTCFullYear(year);
    base.setUTCMonth(month);
    base.setUTCDate(Math.min(day, daysInMonth(year, month)));
  } else {
    const year = base.getUTCFullYear();
    const month = base.getUTCMonth();
    base.setUTCDate(1);
    base.setUTCFullYear(year);
    base.setUTCMonth(month + 1);
    base.setUTCDate(Math.min(day, daysInMonth(base.getUTCFullYear(), base.getUTCMonth())));
  }
  return base;
}

function addDays(date, days) {
  return new Date(new Date(date.getTime()).getTime() + Number(days || 0) * 24 * 60 * 60 * 1000);
}

// Billing periods are stored in UTC. The organization timezone is used for
// display only, so date math never depends on the server's local timezone.
function periodKey(subscription) {
  if (subscription?.currentPeriodStart) {
    return `P:${new Date(subscription.currentPeriodStart).toISOString()}`;
  }
  const now = new Date();
  return `M:${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function prorate(amount, periodStart, periodEnd, effectiveDate = new Date()) {
  const start = new Date(periodStart).getTime();
  const end = new Date(periodEnd).getTime();
  const at = new Date(effectiveDate).getTime();
  if (!(end > start)) return money(0);
  const used = Math.min(Math.max(at - start, 0), end - start);
  return money(D(amount).mul(end - used).div(end - start));
}

module.exports = { D, money, toNumber, planPrice, addInterval, addDays, periodKey, prorate };
