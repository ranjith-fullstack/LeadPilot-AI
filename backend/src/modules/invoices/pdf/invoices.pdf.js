const PDFDocument = require("pdfkit");

function fmtMoney(value, currency = "USD") { const amount = Number(value || 0); try { return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount); } catch { return `${currency || "USD"} ${amount.toFixed(2)}`; } }
function fmtDate(value) { if (!value) return "—"; const d = new Date(value); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); }
function ensureSpace(doc, needed = 80) { const bottom = doc.page.height - doc.page.margins.bottom - 40; if (doc.y + needed > bottom) doc.addPage(); }
function heading(doc, title) { ensureSpace(doc, 50); doc.moveDown(0.4); doc.font("Helvetica-Bold").fontSize(13).fillColor("#1f2937").text(title); doc.moveTo(doc.page.margins.left, doc.y + 2).lineTo(doc.page.width - doc.page.margins.right, doc.y + 2).strokeColor("#d1d5db").lineWidth(1).stroke(); doc.moveDown(0.5); doc.font("Helvetica").fontSize(10).fillColor("#111827"); }
function drawTable(doc, headers, rows, widths) {
  const left = doc.page.margins.left; const tableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right; const colWidths = widths || headers.map(() => tableWidth / headers.length);
  const drawRow = (cells, { header = false } = {}) => { const padding = 5; const height = Math.max(22, ...cells.map((c, i) => doc.font(header ? "Helvetica-Bold" : "Helvetica").fontSize(9).heightOfString(String(c ?? ""), { width: colWidths[i] - padding * 2 }) + padding * 2)); ensureSpace(doc, height + 4); let x = left; const y = doc.y; cells.forEach((cell, i) => { doc.rect(x, y, colWidths[i], height).fillAndStroke(header ? "#f3f4f6" : "#ffffff", "#d1d5db"); doc.fillColor("#111827").font(header ? "Helvetica-Bold" : "Helvetica").fontSize(9).text(String(cell ?? ""), x + padding, y + padding, { width: colWidths[i] - padding * 2 }); x += colWidths[i]; }); doc.y = y + height; };
  drawRow(headers, { header: true }); for (const row of rows) drawRow(row); doc.moveDown(0.8);
}
function addHeaderFooter(doc, invoice, org) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) { doc.switchToPage(i); doc.save(); doc.font("Helvetica").fontSize(8).fillColor("#6b7280"); doc.text(`${org?.name || "LeadPilot AI"} · ${invoice.invoiceNumber}`, doc.page.margins.left, 20, { width: doc.page.width - doc.page.margins.left - doc.page.margins.right, lineBreak: false }); doc.moveTo(doc.page.margins.left, 34).lineTo(doc.page.width - doc.page.margins.right, 34).strokeColor("#e5e7eb").lineWidth(0.5).stroke(); const bottom = doc.page.height - 30; doc.moveTo(doc.page.margins.left, bottom - 8).lineTo(doc.page.width - doc.page.margins.right, bottom - 8).strokeColor("#e5e7eb").lineWidth(0.5).stroke(); doc.text(`Page ${i - range.start + 1} of ${range.count}`, doc.page.margins.left, bottom - 2, { width: doc.page.width - doc.page.margins.left - doc.page.margins.right, align: "right", lineBreak: false }); doc.text("Invoice document", doc.page.margins.left, bottom - 2, { lineBreak: false }); doc.restore(); }
}

async function renderInvoicePdf({ invoice, organization }) {
  const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true, info: { Title: invoice.invoiceNumber || "Invoice", Author: organization?.name || "LeadPilot AI" } });
  const chunks = []; doc.on("data", (c) => chunks.push(c));
  doc.rect(0, 0, doc.page.width, 120).fill("#0f766e");
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(28).text("INVOICE", 50, 42);
  doc.font("Helvetica").fontSize(12).fillColor("#ccfbf1").text(invoice.invoiceNumber || "", 50, 78);
  doc.fillColor("#111827").font("Helvetica"); doc.y = 150;
  heading(doc, "Bill To");
  doc.font("Helvetica").fontSize(10).fillColor("#374151").text(invoice.customerName || "[To be confirmed]"); doc.text(invoice.customerCompany || ""); doc.text(invoice.customerEmail || ""); doc.text(invoice.billingAddress || ""); doc.moveDown();
  drawTable(doc, ["Invoice Date", "Due Date", "Status", "Currency"], [[fmtDate(invoice.invoiceDate), fmtDate(invoice.dueDate), invoice.status || "", invoice.currency || "USD"]], [120,120,120,135]);
  heading(doc, "Line Items");
  const items = invoice.items || [];
  if (items.length) drawTable(doc, ["Item","Qty","Unit Price","Discount","Tax","Total"], items.map((it) => [`${it.name}${it.description ? `\n${it.description}` : ""}`, `${Number(it.quantity || 0)} ${it.unit || ""}`.trim(), fmtMoney(it.unitPrice, invoice.currency), `${Number(it.discountPercent || 0)}%`, `${Number(it.taxPercent || 0)}%`, fmtMoney(it.lineTotal, invoice.currency)]), [170,55,75,55,45,95]);
  else doc.font("Helvetica").fontSize(10).fillColor("#6b7280").text("No line items."), doc.moveDown();
  heading(doc, "Totals");
  drawTable(doc, ["Description","Amount"], [["Subtotal", fmtMoney(invoice.subtotal, invoice.currency)],["Discount", fmtMoney(invoice.discountTotal, invoice.currency)],["Tax", fmtMoney(invoice.taxTotal, invoice.currency)],["Grand total", fmtMoney(invoice.grandTotal, invoice.currency)],["Amount paid", fmtMoney(invoice.amountPaid, invoice.currency)],["Outstanding", fmtMoney(invoice.outstandingAmount, invoice.currency)]], [350,145]);
  if (invoice.notes) { heading(doc, "Notes"); doc.font("Helvetica").fontSize(10).fillColor("#374151").text(invoice.notes); doc.moveDown(); }
  if (invoice.paymentTerms) { heading(doc, "Payment Terms"); doc.font("Helvetica").fontSize(10).fillColor("#374151").text(invoice.paymentTerms); doc.moveDown(); }
  addHeaderFooter(doc, invoice, organization);
  doc.end();
  return await new Promise((resolve, reject) => { doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
}
module.exports = { renderInvoicePdf };
