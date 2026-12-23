const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const parseHHMM = (str) => {
  const m = String(str || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
};

const formatTime12h = (hhmm) => {
  const mins = parseHHMM(hhmm);
  if (mins === null) return String(hhmm || "");
  const h24 = Math.floor(mins / 60);
  const m = String(mins % 60).padStart(2, "0");
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${m} ${period} IST`;
};

const getNowIST = (refDate = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(refDate);
  const weekday = parts.find((p) => p.type === "weekday")?.value || "Monday";
  const hour = Number(parts.find((p) => p.type === "hour")?.value || 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
  return {
    dayIndex: Math.max(0, DAYS.indexOf(weekday)),
    weekday,
    minutesOfDay: hour * 60 + minute,
  };
};

/**
 * Evaluates whether an outlet is currently open & accepting orders in IST (Asia/Kolkata).
 * Manual closure override (isOpen === false or isAcceptingOrders === false) always wins.
 */
const isOutletOpenNowIST = (outlet, refDate = new Date()) => {
  if (!outlet || outlet.isActive === false) {
    return { open: false, reason: "OUTLET_INACTIVE", message: "Outlet is currently inactive.", nextOpeningLabel: null };
  }
  if (outlet.isOpen === false || outlet.isAcceptingOrders === false) {
    const why = outlet.closureReason ? ` (${outlet.closureReason})` : "";
    return {
      open: false,
      reason: "OUTLET_MANUALLY_CLOSED",
      message: `Outlet is currently closed${why}.`,
      nextOpeningLabel: outlet.openingTime ? `Usually opens at ${formatTime12h(outlet.openingTime)}` : null,
    };
  }
  if (outlet.temporaryClosedUntil && new Date(outlet.temporaryClosedUntil) > refDate) {
    return {
      open: false,
      reason: "OUTLET_TEMP_CLOSED",
      message: `Outlet is temporarily paused${outlet.closureReason ? ` (${outlet.closureReason})` : ""}.`,
      nextOpeningLabel: `Reopens at ${new Date(outlet.temporaryClosedUntil).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST`,
    };
  }
  if (outlet.open24Hours) {
    return { open: true, reason: null, message: "Open 24 hours", nextOpeningLabel: null };
  }

  const now = getNowIST(refDate);
  const dayRule = Array.isArray(outlet.weeklySchedule)
    ? outlet.weeklySchedule.find((d) => d.day === now.weekday)
    : null;

  if (dayRule?.isClosed) {
    return {
      open: false,
      reason: "OUTLET_CLOSED_TODAY",
      message: `Outlet is closed today (${now.weekday}).`,
      nextOpeningLabel: outlet.openingTime ? `Opens tomorrow at ${formatTime12h(outlet.openingTime)}` : null,
    };
  }

  const openStr = dayRule?.open || outlet.openingTime || "10:00";
  const closeStr = dayRule?.close || outlet.closingTime || "23:00";
  const openMins = parseHHMM(openStr);
  const closeMins = parseHHMM(closeStr);

  if (openMins === null || closeMins === null) {
    return { open: true, reason: null, message: "Open", nextOpeningLabel: null };
  }

  // Standard daytime window vs overnight window (e.g. 18:00 -> 02:00)
  const isInside =
    openMins <= closeMins
      ? now.minutesOfDay >= openMins && now.minutesOfDay < closeMins
      : now.minutesOfDay >= openMins || now.minutesOfDay < closeMins;

  if (isInside) {
    return { open: true, reason: null, message: `Open until ${formatTime12h(closeStr)}`, nextOpeningLabel: null };
  }

  const beforeOpening = openMins <= closeMins && now.minutesOfDay < openMins;
  return {
    open: false,
    reason: "OUTSIDE_BUSINESS_HOURS",
    message: `Outlet is currently closed. Hours: ${formatTime12h(openStr)} – ${formatTime12h(closeStr)}.`,
    nextOpeningLabel: `${beforeOpening ? "Opens today" : "Opens tomorrow"} at ${formatTime12h(openStr)}`,
  };
};

module.exports = { DAYS, parseHHMM, formatTime12h, getNowIST, isOutletOpenNowIST };
