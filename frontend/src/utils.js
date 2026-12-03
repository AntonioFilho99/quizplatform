export const LETRAS = "ABCDEF";

export const fmtData = (iso) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";

export const fmtPct = (n) => `${Number(n ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Cor da barra conforme o aproveitamento. */
export const classePct = (p) => (p >= 80 ? "good" : p < 50 ? "bad" : "mid");
/** Cor do selo conforme o aproveitamento. */
export const classeBadge = (p) => (p >= 80 ? "ok" : p < 50 ? "err" : "warn");
export const corAnel = (p) => (p >= 80 ? "var(--ok)" : p < 50 ? "var(--err)" : "var(--warn)");

export const plural = (n, singular, plural_) => (n === 1 ? singular : plural_);
