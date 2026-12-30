export function cairoDate(offsetDays = 0): string {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month, day] = formatted.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + offsetDays));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export function formatKickoff(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatDayTitle(yyyymmdd: string): string {
  if (!/^\d{8}$/.test(yyyymmdd)) return "";
  const iso = `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}T12:00:00Z`;
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: "Africa/Cairo",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(iso));
}

export function statusLabel(input: {
  state: string;
  name: string;
  shortDetail: string;
  clock: string;
}): string {
  const name = input.name.toUpperCase();
  const detail = input.shortDetail.toUpperCase();
  if (name.includes("HALFTIME") || detail === "HT") return "بين الشوطين";
  if (name.includes("POSTPONED")) return "مؤجلة";
  if (name.includes("CANCEL")) return "أُلغيت";
  if (name.includes("DELAY") || detail.includes("DELAY")) return "متأخرة";
  if (name.includes("SHOOTOUT") || detail.includes("PEN")) return "ركلات الترجيح";
  if (input.state === "in") return input.clock || "مباشر";
  if (input.state === "post") {
    if (detail.includes("AET") || name.includes("EXTRA")) return "بعد التمديد";
    return "انتهت";
  }
  return "لم تبدأ";
}

const EVENT_LABEL: Record<string, string> = {
  goal: "هدف",
  penalty: "جزاء",
  own: "هدف عكسي",
  yellow: "إنذار",
  red: "طرد",
};

export function eventLabel(kind: string): string {
  return EVENT_LABEL[kind] ?? "حدث";
}
