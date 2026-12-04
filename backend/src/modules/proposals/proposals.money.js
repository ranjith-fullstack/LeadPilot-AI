const Decimal = require("decimal.js");

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

function D(value) {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  try {
    return new Decimal(value);
  } catch {
    return new Decimal(0);
  }
}

function money(value) {
  return D(value).toDecimalPlaces(2);
}

function calculateItem(input = {}) {
  const quantity = D(input.quantity).gt(0) ? D(input.quantity) : new Decimal(1);
  const unitPrice = money(input.unitPrice);
  const discountPercent = Decimal.min(Decimal.max(D(input.discountPercent), 0), 100);
  const taxPercent = Decimal.min(Decimal.max(D(input.taxPercent), 0), 100);

  const lineSubtotal = money(quantity.mul(unitPrice));
  const lineDiscount = money(lineSubtotal.mul(discountPercent).div(100));
  const taxable = money(lineSubtotal.sub(lineDiscount));
  const lineTax = money(Decimal.max(taxable, 0).mul(taxPercent).div(100));
  const lineTotal = money(Decimal.max(taxable, 0).add(lineTax));

  return {
    quantity: quantity.toDecimalPlaces(2),
    unitPrice,
    discountPercent: discountPercent.toDecimalPlaces(2),
    taxPercent: taxPercent.toDecimalPlaces(2),
    lineSubtotal,
    lineDiscount,
    lineTax,
    lineTotal,
  };
}

function calculateTotals(items = []) {
  let subtotal = new Decimal(0);
  let discountTotal = new Decimal(0);
  let taxTotal = new Decimal(0);
  let grandTotal = new Decimal(0);

  for (const item of items) {
    subtotal = subtotal.add(D(item.lineSubtotal));
    discountTotal = discountTotal.add(D(item.lineDiscount));
    taxTotal = taxTotal.add(D(item.lineTax));
    grandTotal = grandTotal.add(D(item.lineTotal));
  }

  return {
    subtotal: money(subtotal),
    discountTotal: money(discountTotal),
    taxTotal: money(taxTotal),
    grandTotal: money(grandTotal),
  };
}

function toNumber(value) {
  return money(value).toNumber();
}

function toDecimal(value) {
  return money(value);
}

module.exports = { D, money, calculateItem, calculateTotals, toNumber, toDecimal };
