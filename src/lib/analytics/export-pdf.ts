import { pdfDesign } from "./report-pdf-design";
import regularFontUrl from "/fonts/Rubik-Regular.ttf?url";
import mediumFontUrl from "/fonts/Rubik-Medium.ttf?url";
import { drawRtlText } from "@/lib/utils/pdf-helpers";
import { saveOrDownloadExportedFile } from "@/lib/utils/save-export-file";
import {
  families,
  grouped,
  historicalShare,
  total,
  type Family,
  type GroupField,
  type Mode,
  type Report,
} from "./report";
import type { PDFPage } from "pdf-lib";

interface Params {
  report: Report;
  mode: Mode;
  byNote: boolean;
  chart: "bar" | "pie";
  paymentChart: "bar" | "pie";
  family: "income" | "expenses";
  more: boolean;
  byChange: boolean;
  privateMode: boolean;
  t: (key: string) => string;
  label: (field: GroupField, key: string, group: Family) => string;
  fmt: (amount: number) => string;
  title: string;
  range: string;
  previous: string | null;
  currency: string;
  calendar: string;
  language: string;
  rtl: boolean;
  end: string;
}
const clean = (s: string) =>
  s
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();
async function fontBytes(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Missing report font");
  return response.arrayBuffer();
}
// Render the immutable snapshot, independent of viewport, expanded rows and hidden tabs.
export async function generateAnalyticsPdf(p: Params) {
  const { report, mode, byNote, privateMode, fmt, rtl } = p;
  if (!report.verified) throw new Error("Unverified report");
  const [{ PDFDocument, rgb }, fontkit, regular, medium] = await Promise.all([
    import("pdf-lib"),
    import("@pdf-lib/fontkit"),
    fontBytes(regularFontUrl),
    fontBytes(mediumFontUrl),
  ]);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit.default);
  const [normal, bold] = await Promise.all([
    doc.embedFont(regular),
    doc.embedFont(medium),
  ]);
  const ink = rgb(0.09, 0.18, 0.18),
    green = rgb(0.067, 0.4, 0.41),
    paper = rgb(0.984, 0.973, 0.94);
  const key = (name: string) => p.t("analytics.report." + name);
  let page: PDFPage = doc.addPage([595, 842]);
  let y = 0,
    charts = 0;
  const generated = new Date().toLocaleString(p.language);
  function write(text: string, value = "", heading = false) {
    const font = heading ? bold : normal,
      size = heading ? 12 : 10;
    const money = clean(value);
    const available =
      505 - (money ? font.widthOfTextAtSize(money, size) + 22 : 0);
    const lines: string[] = [];
    let line = "";
    for (const c of clean(text)) {
      if (font.widthOfTextAtSize(line + c, size) > available) {
        lines.push(line);
        line = "";
      }
      line += c;
    }
    lines.push(line);
    lines.forEach((s, i) => {
      if (y < (heading ? 85 : 54)) {
        if (y !== 0) page = doc.addPage([595, 842]);
        y = 752;
        page.drawRectangle({
          x: 0,
          y: 780,
          width: 595,
          height: 62,
          color: green,
        });
        page.drawRectangle({
          x: 36,
          y: 780,
          width: 65,
          height: 3,
          color: rgb(0.95, 0.75, 0.03),
        });
        page.drawText("TEN10", {
          x: 43,
          y: 801,
          font: bold,
          size: 19,
          color: rgb(1, 1, 1),
        });
        page.drawText(String(doc.getPageCount()), {
          x: 46,
          y: 25,
          font: normal,
          size: 10,
          color: green,
        });
        page.drawText(clean(generated) + "   /   " + p.currency, {
          x: 360,
          y: 25,
          font: normal,
          size: 9,
          color: ink,
        });
        if (rtl) drawRtlText(page, p.title, 550, 803, bold, 14, rgb(1, 1, 1));
        else
          page.drawText(p.title, {
            x: 180,
            y: 803,
            font: bold,
            size: 14,
            color: rgb(1, 1, 1),
          });
      }
      if (heading)
        page.drawRectangle({
          x: 36,
          y: y - 7,
          width: 523,
          height: 23,
          color: paper,
        });
      const color = heading ? green : ink;
      if (rtl && s.endsWith("10%")) {
        const percent = "10%";
        const prefix = s.slice(0, -3);
        drawRtlText(page, prefix, 550, y, font, size, color);
        page.drawText(percent, {
          x: 550 - font.widthOfTextAtSize(prefix + percent, size),
          y,
          font,
          size,
          color,
        });
      } else if (rtl) drawRtlText(page, s, 550, y, font, size, color);
      else {
        // Fontkit selects direction from the first strong character. Separate
        // Hebrew numerals so they cannot reverse an English date or label.
        let x = 45;
        for (const part of s.split(/([\u0590-\u05ff״׳]+)/).filter(Boolean)) {
          page.drawText(part, { x, y, font, size, color });
          x += font.widthOfTextAtSize(part, size);
        }
      }
      if (!i && money)
        page.drawText(money, {
          x: rtl ? 45 : 550 - font.widthOfTextAtSize(money, size),
          y,
          font,
          size,
          color,
        });
      y -= heading ? 29 : 21;
    });
  }
  const { current, previous } = report;
  write(p.calendar + " · " + p.range);
  const main = pdfDesign(page, normal, bold, rtl, fmt, key).hero(
    report,
    mode,
    y + 4,
  );
  y = main.bottom - 19;
  charts += main.charts;
  if (mode === "tithe") {
    if (report.personal.length)
      write(key("personal"), fmt(total(report.personal)));
    if (report.exempt.length) write(key("exempt"), fmt(total(report.exempt)));
  } else {
    write(key("netNote"));
    if (!current.by.income.length || !current.by.expenses.length)
      write(key("incomplete"));
  }
  const groups: readonly Family[] =
    mode === "tithe"
      ? ["donations"]
      : [p.family, ...families.filter((g) => g !== p.family)];
  if (previous && p.previous) {
    write(key("before") + " · " + p.previous, "", true);
    for (const group of groups)
      write(
        key(group),
        previous.by[group].length ? fmt(previous[group]) : key("none"),
      );
  }
  function section(field: GroupField, group: Family, title: string) {
    const list = grouped(current.by[group], undefined, field);
    const name = (k: string, i: number) =>
      privateMode && k ? key("item") + " " + (i + 1) : p.label(field, k, group);
    if (list.length && y < 244) y = 1;
    write(title, fmt(current[group]), true);
    if (!list.length) {
      write(key("none"));
      return;
    }
    const pie =
      field === "payment_method"
        ? p.paymentChart === "pie"
        : p.chart === "pie" && !(p.byChange && previous?.by[group].length);
    if (current[group] > 0) {
      y =
        pdfDesign(page, normal, bold, rtl, fmt, key).distribution(
          list,
          current[group],
          name,
          pie,
          y + 8,
        ) - 10;
      charts++;
    }
    if (
      current[group] <= 0 ||
      list.length > 5 ||
      list.some((g, i) => name(g.key, i).length > 28)
    ) {
      write(key("fullDetails") + " · " + title, "", true);
      list.forEach((g, i) => write(name(g.key, i), fmt(g.amount)));
    }
  }
  for (const group of groups)
    section(
      group === "donations"
        ? byNote
          ? "description"
          : "recipient"
        : "category",
      group,
      key(group),
    );
  if ((mode === "household" || p.more) && current.by.expenses.length)
    section(
      "payment_method",
      "expenses",
      p.t("analytics.paymentMethods.title"),
    );
  write(key("posted"), "", true);
  for (const group of groups)
    write(key(group), fmt(historicalShare(current.by[group]).amount));
  write(key("postedNote"));
  write(key("scope"));
  if (privateMode) write(key("hidden"));
  const saved = await saveOrDownloadExportedFile({
    bytes: await doc.save(),
    defaultFilename: "TEN10-" + mode + "-" + p.end + ".pdf",
    filters: [{ name: "PDF", extensions: ["pdf"] }],
    mimeType: "application/pdf",
  });
  return { saved, charts };
}
