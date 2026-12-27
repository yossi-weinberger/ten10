import {
  daySeries,
  round,
  total,
  type Mode,
  type Report,
  type grouped,
} from "./report";

type Group = ReturnType<typeof grouped>[number];
// Identical palette and angular boundaries in the UI and printable chart.
export const sliceColors = [
  "#12696c",
  "#e9aa25",
  "#539ed0",
  "#9172ae",
  "#d47554",
  "#749784",
];
export function pieSlices(groups: Group[], sum: number) {
  if (sum <= 0) return [];
  const positive = groups.filter((g) => g.amount > 0);
  const parts = positive
    .slice(0, 5)
    .map((g) => ({
      key: g.key,
      amount: g.amount,
      rows: g.rows,
      prior: g.prior,
      other: 0,
    }));
  const rest = positive.slice(5);
  if (rest.length) {
    const rows = rest.flatMap((g) => g.rows);
    parts.push({
      key: "",
      amount: total(rows),
      rows,
      prior: rest.flatMap((g) => g.prior),
      other: rest.length,
    });
  }
  let accumulated = 0;
  return parts.map((part, index) => {
    const start = accumulated;
    accumulated += part.amount / sum;
    return {
      ...part,
      start,
      end: index === parts.length - 1 ? 1 : accumulated,
      color: sliceColors[index],
    };
  });
}
// A polygonal arc also renders in pdf-lib, with no browser screenshot or SVG filters.
export function slicePath(start: number, end: number) {
  const count = Math.ceil((end - start) * 160);
  const point = (i: number, r: number) => {
    const angle =
      2 * Math.PI * (start + ((end - start) * i) / count) - Math.PI / 2;
    return (
      round(100 + Math.cos(angle) * r) + "," + round(100 + Math.sin(angle) * r)
    );
  };
  const path = [];
  for (let i = 0; i <= count; i++) path.push(point(i, 96));
  for (let i = count; i >= 0; i--) path.push(point(i, 65));
  return "M" + path.join("L") + "Z";
}
export function balanceValues(report: Report, mode: Mode) {
  const initial = mode === "tithe" ? report.opening.total_balance : 0;
  return [
    initial,
    ...daySeries(report.current.rows, mode, initial).map((p) => p.value),
  ];
}
