const HOSPITAL_TIMEZONE = "Asia/Kolkata";

const getDate = (value) => {
  if (!value) return null;

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(`${value}T00:00:00+05:30`);

    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: HOSPITAL_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);

    const values = {};
    parts.forEach((part) => {
      if (part.type !== "literal") values[part.type] = Number(part.value);
    });

    if (
      values.year !== year ||
      values.month !== month ||
      values.day !== day
    ) return null;

    return date;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const getHospitalDateParts = (value) => {
  const date = getDate(value);
  if (!date) return null;

  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: HOSPITAL_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).formatToParts(date);

  return Object.fromEntries(
    parts.filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );
};

export const getHospitalDateKey = (value) => {
  if (!value) return "";

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return getDate(value) ? value : "";
  }

  const date = getDate(value);
  if (!date) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: HOSPITAL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = {};
  parts.forEach((part) => {
    if (part.type !== "literal") values[part.type] = part.value;
  });

  return `${values.year}-${values.month}-${values.day}`;
};

export const getHospitalTodayKey = () =>
  getHospitalDateKey(new Date());

export const formatHospitalDate = (value) => {
  const date = getDate(value);
  if (!date) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: HOSPITAL_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};
