import { rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { drawRtlText } from "@/lib/utils/pdf-helpers";
import {
  families,
  round,
  type Report,
  type Mode,
  type grouped,
} from "./report";
import { balanceValues, pieSlices, slicePath } from "./visuals";

const teal = rgb(0.067, 0.4, 0.41),
  cream = rgb(0.984, 0.973, 0.94),
  white = rgb(1, 1, 1),
  ink = rgb(0.1, 0.18, 0.19),
  gold = rgb(0.95, 0.75, 0.03);
const color = (hex: string) =>
  rgb(
    ...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
      number,
      number,
      number,
    ]),
  );
const clean = (s: string) =>
  s
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export function pdfDesign(
  page: PDFPage,
  normal: PDFFont,
  bold: PDFFont,
  rtl: boolean,
  fmt: (v: number) => string,
  key: (s: string) => string,
) {
  function text(
    raw: string,
    x: number,
    y: number,
    width: number,
    size = 10,
    fill: RGB = ink,
    font = normal,
    align: "start" | "end" | "center" = "start",
    numeric = false,
  ) {
    const s = clean(raw);
    if (!s) return;
    const pt = Math.min(
      size,
      (size * width) / Math.max(1, font.widthOfTextAtSize(s, size)),
    );
    const w = font.widthOfTextAtSize(s, pt);
    const left =
      align === "center"
        ? x + (width - w) / 2
        : (align === "start") === rtl
          ? x + width - w
          : x;
    if (!numeric && rtl) {
      const suffix = s.endsWith("10%") ? "10%" : "";
      drawRtlText(
        page,
        suffix ? s.slice(0, -3) : s,
        left + w,
        y,
        font,
        pt,
        fill,
      );
      if (suffix)
        page.drawText(suffix, { x: left, y, size: pt, font, color: fill });
    } else page.drawText(s, { x: left, y, size: pt, font, color: fill });
  }
  function hero(report: Report, mode: Mode, top: number) {
    const { opening, closing, current, ledger } = report;
    const tithe = mode === "tithe";
    const value = round(tithe ? closing.total_balance : current.net);
    const title = tithe
      ? value < 0
        ? "credit"
        : value > 0
          ? "due"
          : "settled"
      : "net";
    const x = rtl ? 325 : 36,
      lx = rtl ? 48 : 282;
    const items: [string, number][] = tithe
      ? [
          ["opening", opening.total_balance],
          ...ledger
            .filter(
              (l) => l.rows.length || l.key === "credited" || l.key === "base",
            )
            .map((l) => [l.key, l.amount] as [string, number]),
        ]
      : families.map((f) => [f, current[f]]);
    if (tithe && report.rounding) items.push(["rounding", report.rounding]);
    if (tithe) items.push(["change", report.change]);
    const height = Math.max(186, 72 + items.length * 18);
    const bottom = top - height;
    page.drawRectangle({ x: 36, y: bottom, width: 523, height, color: cream });
    page.drawRectangle({ x, y: bottom, width: 234, height, color: teal });
    text(key(title), x + 15, top - 23, 204, 12, white, bold);
    text(
      fmt(tithe ? Math.abs(value) : value),
      x + 15,
      top - 54,
      204,
      26,
      white,
      bold,
      "start",
      true,
    );
    const values = balanceValues(report, mode);
    const min = values.reduce((a, b) => Math.min(a, b)),
      max = values.reduce((a, b) => Math.max(a, b));
    if (values.length > 1) {
      const point = (i: number) => ({
        x:
          x +
          16 +
          202 * (rtl ? 1 - i / (values.length - 1) : i / (values.length - 1)),
        y:
          bottom +
          52 +
          (height - 125) *
            (max === min ? 0.5 : (values[i] - min) / (max - min)),
      });
      for (let i = 0; i < 3; i++)
        page.drawLine({
          start: { x: x + 16, y: bottom + 52 + (i * (height - 125)) / 2 },
          end: { x: x + 218, y: bottom + 52 + (i * (height - 125)) / 2 },
          color: white,
          opacity: 0.28,
          thickness: 0.6,
          dashArray: [2, 3],
        });
      for (let i = 1; i < values.length; i++)
        page.drawLine({
          start: point(i - 1),
          end: point(i),
          thickness: 1.4,
          color: white,
        });
      page.drawCircle({ ...point(values.length - 1), size: 3, color: gold });
    }
    if (tithe) {
      (["maaser_balance", "chomesh_balance"] as const).forEach((k, i) => {
        const pos = x + 15 + (rtl ? 1 - i : i) * 108;
        text(key(k), pos, bottom + 28, 96, 9, white);
        text(
          fmt(closing[k]),
          pos,
          bottom + 12,
          96,
          12,
          white,
          bold,
          "start",
          true,
        );
      });
    } else text(key("postingDays"), x + 15, bottom + 19, 204, 9, white);
    text(key(tithe ? "bridge" : "flow"), lx, top - 24, 264, 13, ink, bold);
    items.forEach(([k, v], i) => {
      const y = top - 46 - i * 18;
      text(key(k), lx + (rtl ? 97 : 0), y, 166, 9.5);
      text(fmt(v), lx + (rtl ? 0 : 171), y, 93, 10, ink, bold, "end", true);
      page.drawLine({
        start: { x: lx, y: y - 5 },
        end: { x: lx + 264, y: y - 5 },
        color: ink,
        opacity: 0.14,
        thickness: 0.6,
      });
    });
    text(
      key(tithe ? "closing" : "net"),
      lx + (rtl ? 120 : 0),
      bottom + 12,
      144,
      11,
      teal,
      bold,
    );
    text(
      fmt(value),
      lx + (rtl ? 0 : 146),
      bottom + 12,
      118,
      12,
      teal,
      bold,
      "end",
      true,
    );
    return { bottom, charts: values.length > 1 ? 1 : 0 };
  }
  function distribution(
    list: ReturnType<typeof grouped>,
    sum: number,
    name: (k: string, i: number) => string,
    pie: boolean,
    top: number,
  ) {
    const slices = pieSlices(list, sum);
    const height = 150;
    const x = rtl ? 415 : 45;
    const lx = rtl ? 51 : 198;
    if (pie) {
      for (const slice of slices)
        page.drawSvgPath(slicePath(slice.start, slice.end), {
          x,
          y: top,
          scale: 0.68,
          color: color(slice.color),
          borderColor: white,
          borderWidth: 0.7,
        });
      text(key("total"), x + 28, top - 64, 80, 9, teal, normal, "center");
      text(fmt(sum), x + 28, top - 79, 80, 12, ink, bold, "center", true);
    }
    const width = pie ? 344 : 488;
    const left = pie ? lx : 50;
    slices.forEach((s, i) => {
      const y = top - 12 - i * 22;
      const amount =
        fmt(s.amount) + "   " + ((s.amount * 100) / sum).toFixed(1) + "%";
      const label = s.other ? key("remainingGroups") : name(s.key, i);
      const swatch = color(s.color);
      page.drawCircle({
        x: rtl ? left + width : left,
        y: y + 3,
        size: 3,
        color: pie ? swatch : teal,
      });
      text(label, left + (rtl ? 150 : 10), y, width - 162, 10);
      text(
        amount,
        left + (rtl ? 0 : width - 145),
        y,
        145,
        9,
        ink,
        bold,
        "end",
        true,
      );
      if (!pie) {
        const length = (width * s.amount) / sum;
        page.drawRectangle({
          x: left,
          y: y - 7,
          width,
          height: 3,
          color: cream,
        });
        page.drawRectangle({
          x: rtl ? left + width - length : left,
          y: y - 7,
          width: length,
          height: 3,
          color: teal,
        });
      }
    });
    return top - (pie ? height : Math.max(30, 22 * slices.length + 10));
  }
  return { hero, distribution };
}
