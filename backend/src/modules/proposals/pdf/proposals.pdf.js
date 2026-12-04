const PDFDocument = require("pdfkit");

function fmtMoney(value, currency = "USD") {
  const amount = Number(value || 0);
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency || "USD"} ${amount.toFixed(2)}`;
  }
}

function fmtDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function textOrPending(value) {
  const t = String(value || "").trim();
  return t || "[To be confirmed]";
}

async function fetchImage(url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") || "";
    if (!/image\/(png|jpeg|jpg)/i.test(ct)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 0 ? buf : null;
  } catch {
    return null;
  }
}

function ensureSpace(doc, needed = 80) {
  const bottom = doc.page.height - doc.page.margins.bottom - 40;
  if (doc.y + needed > bottom) doc.addPage();
}

function heading(doc, title) {
  ensureSpace(doc, 60);
  doc.moveDown(0.5);
  doc.font("Helvetica-Bold").fontSize(14).fillColor("#1f2937").text(title);
  doc.moveTo(doc.page.margins.left, doc.y + 2).lineTo(doc.page.width - doc.page.margins.right, doc.y + 2).strokeColor("#d1d5db").lineWidth(1).stroke();
  doc.moveDown(0.6);
  doc.font("Helvetica").fontSize(10).fillColor("#111827");
}

function paragraph(doc, value) {
  const text = textOrPending(value);
  ensureSpace(doc, 40);
  doc.font("Helvetica").fontSize(10).fillColor("#374151").text(text, { align: "left", lineGap: 3 });
  doc.moveDown(0.5);
}

function bulletList(doc, items = []) {
  const list = (items || []).map((i) => String(i || "").trim()).filter(Boolean);
  if (!list.length) { paragraph(doc, "[To be confirmed]"); return; }
  for (const item of list) {
    ensureSpace(doc, 24);
    doc.font("Helvetica").fontSize(10).fillColor("#374151").text(`• ${item}`, { indent: 8, lineGap: 2 });
  }
  doc.moveDown(0.4);
}

function drawTable(doc, headers, rows, widths) {
  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const tableWidth = right - left;
  const colWidths = widths || headers.map(() => tableWidth / headers.length);
  const drawRow = (cells, { header = false } = {}) => {
    const padding = 5;
    const height = Math.max(
      22,
      ...cells.map((cell, i) => doc.font(header ? "Helvetica-Bold" : "Helvetica").fontSize(9).heightOfString(String(cell ?? ""), { width: colWidths[i] - padding * 2 }) + padding * 2),
    );
    ensureSpace(doc, height + 4);
    let x = left;
    const y = doc.y;
    cells.forEach((cell, i) => {
      doc.rect(x, y, colWidths[i], height).fillAndStroke(header ? "#f3f4f6" : "#ffffff", "#d1d5db");
      doc.fillColor("#111827").font(header ? "Helvetica-Bold" : "Helvetica").fontSize(9).text(String(cell ?? ""), x + padding, y + padding, { width: colWidths[i] - padding * 2 });
      x += colWidths[i];
    });
    doc.y = y + height;
  };
  drawRow(headers, { header: true });
  for (const row of rows) drawRow(row);
  doc.moveDown(0.8);
}

function addHeaderFooter(doc, proposal, org) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const top = 20;
    const bottom = doc.page.height - 30;
    doc.save();
    doc.font("Helvetica").fontSize(8).fillColor("#6b7280");
    doc.text(`${org?.name || "LeadPilot AI"} · ${proposal.proposalNumber || "Proposal"}`, doc.page.margins.left, top, { width: doc.page.width - doc.page.margins.left - doc.page.margins.right, align: "left", lineBreak: false });
    doc.moveTo(doc.page.margins.left, 34).lineTo(doc.page.width - doc.page.margins.right, 34).strokeColor("#e5e7eb").lineWidth(0.5).stroke();
    doc.moveTo(doc.page.margins.left, bottom - 8).lineTo(doc.page.width - doc.page.margins.right, bottom - 8).strokeColor("#e5e7eb").lineWidth(0.5).stroke();
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, doc.page.margins.left, bottom - 2, { width: doc.page.width - doc.page.margins.left - doc.page.margins.right, align: "right", lineBreak: false });
    doc.text(`Confidential proposal`, doc.page.margins.left, bottom - 2, { width: 200, align: "left", lineBreak: false });
    doc.restore();
  }
}

async function renderProposalPdf({ proposal, organization }) {
  const logo = await fetchImage(organization?.logoUrl);
  const doc = new PDFDocument({ size: "A4", margin: 50, bufferPages: true, info: { Title: proposal.title || "Proposal", Author: organization?.name || "LeadPilot AI" } });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));

  // Cover
  doc.rect(0, 0, doc.page.width, 170).fill("#1e3a8a");
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(28).text(textOrPending(proposal.title), 50, 55, { width: doc.page.width - 100 });
  doc.font("Helvetica").fontSize(12).fillColor("#dbeafe").text(proposal.proposalNumber || "", 50, 120);
  if (logo) {
    try { doc.image(logo, doc.page.width - 140, 45, { fit: [90, 50] }); } catch {}
  }
  doc.fillColor("#111827").font("Helvetica").fontSize(11);
  doc.y = 210;
  doc.font("Helvetica-Bold").fontSize(12).text("Prepared for", 50, doc.y);
  doc.font("Helvetica").fontSize(11).fillColor("#374151");
  doc.text(textOrPending(proposal.customerCompany || proposal.customerName), 50, doc.y + 4);
  if (proposal.customerName) doc.text(proposal.customerName, { continued: false });
  if (proposal.customerEmail) doc.text(proposal.customerEmail);
  if (proposal.customerAddress) doc.text(proposal.customerAddress);
  doc.moveDown(1.5);
  doc.font("Helvetica-Bold").fontSize(12).fillColor("#111827").text("Prepared by");
  doc.font("Helvetica").fontSize(11).fillColor("#374151").text(organization?.name || "LeadPilot AI");
  if (organization?.website) doc.text(organization.website);
  doc.moveDown(1.5);
  doc.font("Helvetica").fontSize(10).fillColor("#374151");
  doc.text(`Issue date: ${fmtDate(proposal.issueDate)}`);
  doc.text(`Valid until: ${fmtDate(proposal.validUntil)}`);
  doc.text(`Currency: ${proposal.currency || "USD"}`);
  doc.text(`Status: ${proposal.status || "DRAFT"}`);

  // Content sections
  doc.addPage();
  doc.y = 50;
  heading(doc, "Customer Information");
  drawTable(doc, ["Field", "Value"], [
    ["Customer", textOrPending(proposal.customerName)],
    ["Company", textOrPending(proposal.customerCompany)],
    ["Email", textOrPending(proposal.customerEmail)],
    ["Phone", textOrPending(proposal.customerPhone)],
    ["Address", textOrPending(proposal.customerAddress)],
  ], [160, doc.page.width - doc.page.margins.left - doc.page.margins.right - 160]);

  const sections = (proposal.sections || []).filter((s) => s.visible !== false).sort((a, b) => (a.position || 0) - (b.position || 0));
  for (const section of sections) {
    heading(doc, section.title || section.key);
    const content = String(section.content || "").trim();
    if (!content) { paragraph(doc, "[To be confirmed]"); continue; }
    const lines = content.split(/\n/).map((l) => l.trim()).filter(Boolean);
    const bullets = lines.filter((l) => /^[-*•]\s+/.test(l));
    if (bullets.length > lines.length * 0.5) {
      bulletList(doc, lines.map((l) => l.replace(/^[-*•]\s+/, "")));
    } else {
      paragraph(doc, content);
    }
  }

  // Pricing table
  heading(doc, "Pricing / Quotation");
  const items = proposal.items || [];
  if (items.length) {
    drawTable(doc,
      ["Item", "Qty", "Unit Price", "Discount", "Tax", "Line Total"],
      items.map((item) => [
        `${item.name}${item.description ? `\n${item.description}` : ""}`,
        `${Number(item.quantity || 0)} ${item.unit || ""}`.trim(),
        fmtMoney(item.unitPrice, proposal.currency),
        `${Number(item.discountPercent || 0)}%`,
        `${Number(item.taxPercent || 0)}%`,
        fmtMoney(item.lineTotal, proposal.currency),
      ]),
      [180, 55, 75, 55, 45, 85],
    );
    const totalsRows = [
      ["Subtotal", fmtMoney(proposal.subtotal, proposal.currency)],
      ["Discount total", fmtMoney(proposal.discountTotal, proposal.currency)],
      ["Tax total", fmtMoney(proposal.taxTotal, proposal.currency)],
      ["Grand total", fmtMoney(proposal.grandTotal, proposal.currency)],
    ];
    drawTable(doc, ["Total", "Amount"], totalsRows, [350, 145]);
  } else {
    paragraph(doc, "No quotation items have been added. [To be confirmed]");
  }

  heading(doc, "Signature");
  paragraph(doc, "By signing below, the customer authorizes the work described in this proposal subject to the terms and conditions above.");
  ensureSpace(doc, 90);
  const y = doc.y;
  doc.font("Helvetica").fontSize(10).fillColor("#374151");
  doc.text("Customer signature: ________________________________", doc.page.margins.left, y);
  doc.text("Name: ________________________________", doc.page.margins.left, y + 25);
  doc.text("Date: ________________________________", doc.page.margins.left, y + 50);
  doc.text("Company representative: ________________________________", 320, y);
  doc.text("Date: ________________________________", 320, y + 50);

  addHeaderFooter(doc, proposal, organization);
  doc.end();
  return await new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

module.exports = { renderProposalPdf };
