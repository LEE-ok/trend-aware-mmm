export const comparisonColors = {
  baseline: "var(--chart-baseline)",
  alternative: "var(--chart-alternative)",
  warning: "var(--chart-warning)",
} as const;

export const channelColors: Readonly<Record<string, string>> = {
  mdsp_dm: "#475569",
  mdsp_so: "#2563eb",
  mdsp_vidtr: "#7e22ce",
  mdsp_viddig: "#c2410c",
  mdsp_sem: "#047857",
};
