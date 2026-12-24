export type InterestMethod = "Flat" | "Reducing Balance";
export type RepaymentFrequency = "Daily" | "Weekly" | "Fortnightly" | "Monthly" | "Custom";
export type DayAdjustment = "No adjustment" | "Next working day" | "Previous working day";
export type RoundingMethod = "Nearest rupee" | "Round up" | "Round down";

export type RepaymentScheduleRow = {
  number: number;
  date: string;
  principal: number;
  interest: number;
  instalment: number;
  balance: number;
};

export function getDurationUnit(frequency: RepaymentFrequency) {
  if (frequency === "Weekly") return "Weeks";
  if (frequency === "Fortnightly") return "Fortnights";
  if (frequency === "Monthly") return "Months";
  return "Days";
}

export function getInstallmentCount(
  duration: number,
  frequency: RepaymentFrequency,
  customIntervalDays: number,
) {
  if (!Number.isInteger(duration) || duration < 1 || duration > 1200) return 0;
  if (frequency !== "Custom") return duration;
  if (!Number.isInteger(customIntervalDays) || customIntervalDays < 1 || customIntervalDays > 365) return 0;
  return Math.ceil(duration / customIntervalDays);
}

function getPaymentsPerYear(frequency: RepaymentFrequency, customIntervalDays: number) {
  if (frequency === "Custom") {
    return Number.isInteger(customIntervalDays) && customIntervalDays > 0
      ? 365 / customIntervalDays
      : 12;
  }
  return { Daily: 365, Weekly: 52, Fortnightly: 26, Monthly: 12 }[frequency];
}

function parseLocalDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
    ? { date, year, month, day }
    : null;
}

function formatLocalDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function advanceDate(
  value: string,
  frequency: RepaymentFrequency,
  customIntervalDays: number,
  intervalIndex: number,
  adjustment: DayAdjustment,
) {
  const parsed = parseLocalDate(value);
  if (!parsed) return null;
  const { date, year, month, day } = parsed;

  if (frequency === "Monthly") {
    const targetMonth = month - 1 + intervalIndex;
    const targetYear = year + Math.floor(targetMonth / 12);
    const normalizedMonth = targetMonth % 12;
    const lastDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
    date.setFullYear(targetYear, normalizedMonth, Math.min(day, lastDay));
  } else {
    const intervalDays = frequency === "Daily" ? 1
      : frequency === "Weekly" ? 7
        : frequency === "Fortnightly" ? 14
          : customIntervalDays;
    if (!Number.isInteger(intervalDays) || intervalDays < 1) return null;
    date.setDate(date.getDate() + intervalDays * intervalIndex);
  }

  if (adjustment === "Next working day") {
    while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() + 1);
  } else if (adjustment === "Previous working day") {
    while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() - 1);
  }
  return formatLocalDate(date);
}

export function getNextRepaymentDate(
  applicationDate: string,
  frequency: RepaymentFrequency,
  customIntervalDays: number,
) {
  const parsed = parseLocalDate(applicationDate);
  if (!parsed) return "";
  const { date, year, month, day } = parsed;

  if (frequency === "Monthly") {
    const targetMonth = month;
    const targetYear = year + Math.floor(targetMonth / 12);
    const normalizedMonth = targetMonth % 12;
    const lastDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
    date.setFullYear(targetYear, normalizedMonth, Math.min(day, lastDay));
  } else {
    const intervalDays = frequency === "Daily" ? 1
      : frequency === "Weekly" ? 7
        : frequency === "Fortnightly" ? 14
          : customIntervalDays;
    if (!Number.isInteger(intervalDays) || intervalDays < 1) return "";
    date.setDate(date.getDate() + intervalDays);
  }
  return formatLocalDate(date);
}

function roundInstallment(value: number, roundingMethod: RoundingMethod) {
  if (roundingMethod === "Round up") return Math.ceil(value);
  if (roundingMethod === "Round down") return Math.floor(value);
  return Math.round(value);
}

export function calculateApplicationRepayment(input: {
  principal: number;
  annualRate: number;
  numberOfInstalments: number;
  frequency: RepaymentFrequency;
  customIntervalDays: number;
  method: InterestMethod;
  processingFee: number;
  additionalCharges: number;
  firstRepaymentDate: string;
  roundingMethod: RoundingMethod;
  nonWorkingDayAdjustment: DayAdjustment;
}) {
  const {
    principal,
    annualRate,
    numberOfInstalments,
    frequency,
    customIntervalDays,
    method,
    processingFee,
    additionalCharges,
    firstRepaymentDate,
    roundingMethod,
    nonWorkingDayAdjustment,
  } = input;
  const safePrincipal = Number.isFinite(principal) && principal >= 0 ? principal : 0;
  const safeInstallmentCount = Number.isInteger(numberOfInstalments) &&
    numberOfInstalments > 0 &&
    numberOfInstalments <= 1200
    ? numberOfInstalments
    : 0;
  const paymentsPerYear = getPaymentsPerYear(frequency, customIntervalDays);
  const tenureMonths = safeInstallmentCount > 0
    ? safeInstallmentCount * 12 / paymentsPerYear
    : 1;
  const periods = Math.max(1, Math.round(tenureMonths * paymentsPerYear / 12));
  const periodicRate = annualRate / 100 / paymentsPerYear;
  const flatTotalInterest = safePrincipal * (annualRate / 100) * (tenureMonths / 12);
  const baseInstalment = method === "Flat"
    ? (safePrincipal + flatTotalInterest) / periods
    : periodicRate === 0
      ? safePrincipal / periods
      : safePrincipal * periodicRate / (1 - Math.pow(1 + periodicRate, -periods));
  const regularInstalment = roundInstallment(baseInstalment, roundingMethod);
  let balance = safePrincipal;
  let interestPaid = 0;
  const schedule: RepaymentScheduleRow[] = Array.from(
    { length: safeInstallmentCount },
    (_, index) => {
      const date = advanceDate(
        firstRepaymentDate,
        frequency,
        customIntervalDays,
        index,
        nonWorkingDayAdjustment,
      );
      if (!date) return null;
      const lastInstallment = index === safeInstallmentCount - 1;
      const interest = method === "Flat"
        ? lastInstallment
          ? Math.max(0, flatTotalInterest - interestPaid)
          : flatTotalInterest / safeInstallmentCount
        : Math.max(0, balance * periodicRate);
      const instalment = lastInstallment
        ? balance + interest
        : Math.min(regularInstalment, balance + interest);
      const principalPaid = lastInstallment ? balance : Math.max(0, instalment - interest);
      balance = Math.max(0, balance - principalPaid);
      interestPaid += interest;
      return { number: index + 1, date, principal: principalPaid, interest, instalment, balance };
    },
  ).filter((row): row is RepaymentScheduleRow => row !== null);
  const totalInterest = schedule.reduce((total, row) => total + row.interest, 0);
  const totalRepayment = schedule.reduce((total, row) => total + row.instalment, 0);

  return {
    totalInterest,
    totalRepayment,
    instalment: schedule[0]?.instalment ?? baseInstalment,
    netDisbursement: Math.max(0, safePrincipal - processingFee - additionalCharges),
    schedule,
  };
}
