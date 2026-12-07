import { csvCell } from "./export-csv.ts";

export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const csv = "\uFEFF" + rows.map(row => row.map(value => csvCell(String(value ?? ""))).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
