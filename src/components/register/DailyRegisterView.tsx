'use client';

import React, { useState, useMemo } from 'react';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Download,
  TrendingUp,
  Droplet,
  Pill,
  Award,
  CircleDollarSign,
  Users,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react';
import { Button, FOCUS_RING, fieldClass } from '@/components/ui/Button';
import { ReactionType, RegisterVisit } from '@/types';
import { getDemographicCohort } from '@/utils/demographics';
import { useSettingsContext } from '@/context/SettingsContext';
import { getFeeStatusMeta, getReactionMeta, REACTIONS } from '@/constants/vocab';
import { formatCurrency, formatDate } from '@/utils/formatters';
import { downloadCsv } from '@/utils/csv';
import { useVisits, VisitRange } from '@/hooks/useVisits';
import { ReferenceError } from '@/components/medicines/ReferenceMessage';
import {
  ActiveIndicator,
  INDICATOR_HOST,
  IndicatorGroup,
  RollingNumber,
  StaggerItem,
} from '@/components/motion';
import { RegisterSkeleton } from './RegisterSkeleton';

type TimeHorizon = 'daily' | 'weekly' | 'monthly' | 'yearly';
type OutcomeFilter = 'all' | 'dues' | ReactionType;

interface DailyRegisterViewProps {
  onOpenVisit?: (patientId: string, visitId: string) => void;
}

/** One period's visits, with the period they belong to. */
interface Report {
  visits: RegisterVisit[];
  horizon: TimeHorizon;
  date: Date;
}

interface EnrichedVisit extends RegisterVisit {
  relation: string;
  parsedDate: Date;
}

const toDateString = (date: Date): string =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

/** The first and last day of the period that holds a date. Weeks start on Monday. */
function getPeriod(horizon: TimeHorizon, date: Date): VisitRange {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const between = (from: Date, to: Date) => ({ from: toDateString(from), to: toDateString(to) });
  if (horizon === 'daily') return between(date, date);
  if (horizon === 'weekly') {
    const monday = day - ((date.getDay() + 6) % 7);
    return between(new Date(year, month, monday), new Date(year, month, monday + 6));
  }
  if (horizon === 'monthly') {
    return between(new Date(year, month, 1), new Date(year, month + 1, 0));
  }
  return between(new Date(year, 0, 1), new Date(year, 11, 31));
}

/** Outcome colours for the breakdown bar. First visits are neutral: no outcome yet. */
const OUTCOME_COLORS: Record<ReactionType, string> = {
  Decline: 'var(--chart-decline)',
  'No Change': 'var(--chart-stable)',
  Improved: 'var(--chart-improved)',
  'First Visit': 'var(--chart-neutral)',
};

/** How a period is named on screen. */
function getPeriodLabel(horizon: TimeHorizon, date: Date): string {
  if (horizon === 'daily') {
    const isToday = date.toDateString() === new Date().toDateString();
    return isToday ? `Today · ${formatDate(date)}` : formatDate(date);
  }
  if (horizon === 'weekly') {
    const daysSinceMonday = (date.getDay() + 6) % 7;
    const monday = new Date(date);
    monday.setDate(date.getDate() - daysSinceMonday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const from = monday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const to = sunday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${from} – ${to}`;
  }
  if (horizon === 'monthly') {
    return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  }
  return `Year ${date.getFullYear()}`;
}

/** The marker behind the chosen filter. */
const FilterMarker: React.FC = () => (
  <ActiveIndicator className="bg-brand-primary" />
);

const COHORTS = [
  { key: 'male', label: 'Men', color: 'var(--chart-1)' },
  { key: 'female', label: 'Women', color: 'var(--chart-2)' },
  { key: 'child', label: 'Children', color: 'var(--chart-3)' },
  { key: 'senior', label: 'Seniors', color: 'var(--chart-4)' },
] as const;

const DONUT_RADIUS = 38;

/** Above this many visits in the period, filtering swaps the rows at once. */
const MAX_ANIMATED_VISITS = 100;

const countOf = (count: number, singular: string) =>
  `${count.toLocaleString('en-US')} ${count === 1 ? singular : `${singular}s`}`;

/** Tallest a column can be, h-53: the h-60 chart, less room for its number. */
const COLUMN_HEIGHT = 212;
const COLUMN_MIN_HEIGHT = 4;

const CHART_TRANSITION =
  'duration-(--motion-chart) ease-enter motion-reduce:transition-none';

const filterPillClass = (isActive: boolean) =>
  `h-9 px-3 rounded-xl text-xs font-semibold tabular-nums press cursor-pointer ${INDICATOR_HOST} ${FOCUS_RING} ${
    isActive
      ? 'text-white'
      : 'text-content-secondary hover:bg-brand-surface hover:text-content-primary'
  }`;

interface KpiCardProps {
  label: string;
  /** A number counts to its new value; anything else is shown as it is. */
  value: string | number;
  format?: (value: number) => string;
  note: string;
  icon: LucideIcon;
  /** The one dark card that leads the row, matching the OPD patient banner. */
  isLead?: boolean;
}

const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  format,
  note,
  icon: Icon,
  isLead = false,
}) => (
  <article
    className={`rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-3 min-w-0 ${
      isLead ? 'bg-brand-primary-dark text-white' : 'bg-white text-content-primary'
    }`}
  >
    <div className="flex items-center justify-between gap-3">
      <span className={`text-sm font-semibold ${isLead ? 'text-white/85' : 'text-content-secondary'}`}>
        {label}
      </span>
      <span
        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
          isLead ? 'bg-white/15 text-white' : 'bg-brand-primary-container text-brand-primary'
        }`}
      >
        <Icon className="w-4.5 h-4.5" />
      </span>
    </div>
    <span
      className={`font-display font-bold tracking-tight break-words ${
        (typeof value === 'number' ? (format?.(value) ?? '') : value).length > 14
          ? 'text-2xl leading-9' : 'text-3xl'
      }`}
    >
      {typeof value === 'number' ? (
        <RollingNumber value={value} format={format} animateOnMount />
      ) : (
        value
      )}
    </span>
    <p className={`text-xs font-medium ${isLead ? 'text-white/85' : 'text-content-secondary'}`}>{note}</p>
  </article>
);

export const DailyRegisterView: React.FC<DailyRegisterViewProps> = ({
  onOpenVisit,
}) => {
  const { clinicConfig } = useSettingsContext();

  // Active Horizon: Daily, Weekly, Monthly, Yearly
  const [timeHorizon, setTimeHorizon] = useState<TimeHorizon>('daily');
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [filterText, setFilterText] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('all');
  const [tokenSortAsc, setTokenSortAsc] = useState<boolean>(true);

  // Only the period on screen is read, however many years are recorded.
  const { visits, error, isLoading, retry } = useVisits(getPeriod(timeHorizon, selectedDate));
  // While another period is read the last one stays, faded, instead of the page
  // going blank. Everything below describes `report`, never the period asked for.
  const [lastReport, setLastReport] = useState<Report | null>(null);
  const isCurrentReport = lastReport?.visits === visits && lastReport.horizon === timeHorizon;
  if (!isLoading && !error && !isCurrentReport) {
    setLastReport({ visits, horizon: timeHorizon, date: selectedDate });
  }
  const report = lastReport ?? { visits, horizon: timeHorizon, date: selectedDate };
  const horizonVisits: EnrichedVisit[] = useMemo(
    () =>
      report.visits.map((v) => {
        const [year, month, day] = v.clinicDate.split('-').map(Number);
        return {
          ...v,
          relation: `${v.relationType} ${v.relativeName}`,
          parsedDate: new Date(year, month - 1, day, 12),
        };
      }),
    [report.visits]
  );

  // Navigate back/forward in time based on selected horizon
  const handleNavigatePeriod = (direction: -1 | 1) => {
    const newDate = new Date(selectedDate);
    if (timeHorizon === 'daily') {
      newDate.setDate(newDate.getDate() + direction);
    } else if (timeHorizon === 'weekly') {
      newDate.setDate(newDate.getDate() + direction * 7);
    } else if (timeHorizon === 'monthly') {
      newDate.setMonth(newDate.getMonth() + direction);
    } else if (timeHorizon === 'yearly') {
      newDate.setFullYear(newDate.getFullYear() + direction);
    }
    setSelectedDate(newDate);
  };

  const handleResetToToday = () => {
    setSelectedDate(new Date());
  };

  const isCurrentPeriod =
    getPeriod(timeHorizon, selectedDate).from === getPeriod(timeHorizon, new Date()).from;

  const periodLabel = getPeriodLabel(timeHorizon, selectedDate);
  const reportLabel = getPeriodLabel(report.horizon, report.date);

  // Dynamic Metrics Aggregations
  const metrics = useMemo(() => {
    const totalPatients = horizonVisits.length;
    const totalFees = horizonVisits.reduce((acc, v) => acc + (v.fee || 0), 0);
    const totalPaid = horizonVisits
      .filter((v) => v.feeStatus === 'Paid')
      .reduce((acc, v) => acc + (v.fee || 0), 0);
    const totalDue = horizonVisits
      .filter((v) => v.feeStatus === 'Due')
      .reduce((acc, v) => acc + (v.fee || 0), 0);

    const improvedCount = horizonVisits.filter((v) => v.reaction === 'Improved').length;
    const stableCount = horizonVisits.filter((v) => v.reaction === 'No Change').length;
    const declineCount = horizonVisits.filter((v) => v.reaction === 'Decline').length;
    const firstVisitCount = horizonVisits.filter((v) => v.reaction === 'First Visit').length;
    // Every reaction count comes from the same registry that renders the labels.
    const reactionCounts = Object.fromEntries(
      REACTIONS.map((reaction) => [
        reaction.value,
        horizonVisits.filter((v) => v.reaction === reaction.value).length,
      ])
    ) as Record<ReactionType, number>;

    const followUps = improvedCount + stableCount + declineCount;
    const improvementRate = followUps > 0 ? Math.round((improvedCount / followUps) * 100) : 0;

    // Demographic Counts
    const maleCount = horizonVisits.filter((v) => getDemographicCohort(v.age, v.gender) === 'Male').length;
    const femaleCount = horizonVisits.filter((v) => getDemographicCohort(v.age, v.gender) === 'Female').length;
    const childCount = horizonVisits.filter((v) => getDemographicCohort(v.age, v.gender) === 'Child').length;
    const seniorCount = horizonVisits.filter((v) => getDemographicCohort(v.age, v.gender) === 'Senior').length;

    // Remedy Distribution (Leaderboard)
    const remedyMap: Record<string, { count: number; potency: string; vehicle: string }> = {};
    let totalDrops = 0;
    let totalPills = 0;

    horizonVisits.forEach((v) => {
      v.prescriptions.forEach((rx) => {
        if (!remedyMap[rx.remedy]) {
          remedyMap[rx.remedy] = { count: 0, potency: rx.potency, vehicle: rx.vehicle };
        }
        remedyMap[rx.remedy].count += 1;
        if (rx.vehicle.toLowerCase().includes('drop') || rx.vehicle.toLowerCase().includes('tincture')) {
          totalDrops += 1;
        } else {
          totalPills += 1;
        }
      });
    });

    const topRemedies = Object.entries(remedyMap)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    const totalRx = totalDrops + totalPills;
    const dropsPercent = totalRx > 0 ? Math.round((totalDrops / totalRx) * 100) : 50;
    const pillsPercent = 100 - dropsPercent;

    return {
      totalPatients,
      totalFees,
      totalPaid,
      totalDue,
      improvedCount,
      stableCount,
      declineCount,
      firstVisitCount,
      reactionCounts,
      followUps,
      improvementRate,
      demographics: {
        male: maleCount,
        female: femaleCount,
        child: childCount,
        senior: seniorCount,
      },
      topRemedies,
      dropsPercent,
      pillsPercent,
    };
  }, [horizonVisits]);

  // Donut slices, with a small gap between neighbours
  const demoSlices = useMemo(() => {
    const total = metrics.totalPatients;
    const circumference = 2 * Math.PI * DONUT_RADIUS;
    const filled = COHORTS.filter(({ key }) => metrics.demographics[key] > 0).length;
    const gap = filled > 1 ? 2 : 0;
    return COHORTS.map((cohort, index) => {
      const count = metrics.demographics[cohort.key];
      const before = COHORTS.slice(0, index).reduce(
        (sum, { key }) => sum + metrics.demographics[key],
        0
      );
      const share = total > 0 ? count / total : 0;
      const length = Math.max(share * circumference - gap, 0.5);
      return {
        ...cohort,
        count,
        pct: Math.round(share * 100),
        dasharray: `${length} ${circumference - length}`,
        offset: total > 0 ? -(before / total) * circumference : 0,
      };
    });
  }, [metrics]);

  // Chart Data Generator based on active horizon
  const chartBars = useMemo(() => {
    if (report.horizon === 'daily') {
      const hours = ['9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '4 PM', '5 PM', '6 PM', '7 PM'];
      return hours.map((hour, idx) => {
        // Distribute visits dynamically across hours
        const count = horizonVisits.filter((_, vIdx) => vIdx % hours.length === idx).length;
        return { label: hour, value: count };
      });
    }

    if (report.horizon === 'weekly') {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      return days.map((day, idx) => {
        // Match day of week (Monday=1, Sunday=0)
        const dayNum = (idx + 1) % 7;
        const count = horizonVisits.filter((v) => v.parsedDate.getDay() === dayNum).length;
        return { label: day, value: count };
      });
    }

    if (report.horizon === 'monthly') {
      const weeks = ['Week 1 (1–7)', 'Week 2 (8–14)', 'Week 3 (15–21)', 'Week 4 (22–31)'];
      return weeks.map((wLabel, idx) => {
        const count = horizonVisits.filter((v) => {
          const day = v.parsedDate.getDate();
          if (idx === 0) return day >= 1 && day <= 7;
          if (idx === 1) return day >= 8 && day <= 14;
          if (idx === 2) return day >= 15 && day <= 21;
          return day >= 22;
        }).length;
        return { label: wLabel, value: count };
      });
    }

    // Yearly
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months.map((month, idx) => {
      const count = horizonVisits.filter((v) => v.parsedDate.getMonth() === idx).length;
      return { label: month, value: count };
    });
  }, [report.horizon, horizonVisits]);

  const maxChartValue = useMemo(() => {
    const max = Math.max(...chartBars.map((b) => b.value), 1);
    return max;
  }, [chartBars]);

  // Filtered and sorted visits for the consultation ledger
  const filteredVisits = useMemo(() => {
    const list = horizonVisits.filter((v) => {
      // Search text filter
      const matchesSearch =
        v.patientName.toLowerCase().includes(filterText.toLowerCase()) ||
        v.relation.toLowerCase().includes(filterText.toLowerCase()) ||
        v.locality.toLowerCase().includes(filterText.toLowerCase()) ||
        v.prescriptions.some((rx) => rx.remedy.toLowerCase().includes(filterText.toLowerCase()));

      if (!matchesSearch) return false;

      // Outcome tag filter
      if (outcomeFilter === 'all') return true;
      if (outcomeFilter === 'dues') return v.feeStatus === 'Due';
      return v.reaction === outcomeFilter;
    });

    return [...list].sort((a, b) => {
      if (report.horizon === 'daily') {
        return tokenSortAsc ? a.tokenNo - b.tokenNo : b.tokenNo - a.tokenNo;
      }
      const dateDiff = b.parsedDate.getTime() - a.parsedDate.getTime();
      if (dateDiff !== 0) return dateDiff;
      return tokenSortAsc ? a.tokenNo - b.tokenNo : b.tokenNo - a.tokenNo;
    });
  }, [horizonVisits, filterText, outcomeFilter, report.horizon, tokenSortAsc]);

  // Animating rows doubles the time a filter takes on a long table.
  const areRowsAnimated = horizonVisits.length <= MAX_ANIMATED_VISITS;

  // Export consultation log to CSV
  const handleExportCSV = () => {
    const headers = [
      'Token No',
      'Date',
      'Patient Name',
      'Relation',
      'Age',
      'Gender',
      'Locality',
      'Phone',
      'Reaction',
      'Prescriptions',
      'Fee',
      'Fee Status',
    ];

    const rows = filteredVisits.map((v) => [
      v.tokenNo,
      v.date,
      `"${v.patientName}"`,
      `"${v.relation}"`,
      v.age,
      v.gender,
      `"${v.locality}"`,
      v.phone,
      v.reaction,
      `"${v.prescriptions.map((rx) => `${rx.remedy} ${rx.potency}`).join('; ')}"`,
      v.fee,
      v.feeStatus,
    ]);

    downloadCsv(
      `nuskha-${report.horizon}-register-${report.date.toISOString().split('T')[0]}.csv`,
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Period: the same switch as the Medicines tab, with the dates beside it. */}
      <div className="flex flex-col sm:flex-row sm:justify-between gap-3">
        <h1 className="sr-only">Analytics</h1>
        <IndicatorGroup
          role="group"
          aria-label="Period"
          className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-brand-surface-subtle border border-border-subtle"
        >
          {(['daily', 'weekly', 'monthly', 'yearly'] as TimeHorizon[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTimeHorizon(tab)}
              aria-pressed={timeHorizon === tab}
              className={`h-10 px-2 sm:px-5 rounded-xl text-sm font-bold capitalize press cursor-pointer ${INDICATOR_HOST} ${FOCUS_RING} ${
                timeHorizon === tab
                  ? 'text-white'
                  : 'text-content-secondary hover:bg-white/70'
              }`}
            >
              {timeHorizon === tab && (
                <ActiveIndicator className="bg-brand-primary shadow-xs" />
              )}
              {tab}
            </button>
          ))}
        </IndicatorGroup>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-white border border-border-subtle">
          {!isCurrentPeriod && (
            <button
              type="button"
              onClick={handleResetToToday}
              className={`content-enter h-10 px-3 rounded-xl text-sm font-bold text-brand-primary hover:bg-brand-surface press cursor-pointer ${FOCUS_RING}`}
            >
              Today
            </button>
          )}
          <button
            type="button"
            onClick={() => handleNavigatePeriod(-1)}
            aria-label="Previous period"
            title="Previous period"
            className={`w-10 h-10 grid place-items-center rounded-xl text-brand-primary hover:bg-brand-surface press cursor-pointer ${FOCUS_RING}`}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span
            aria-live="polite"
            className="flex-1 sm:min-w-44 text-center text-sm font-semibold tabular-nums text-content-primary"
          >
            {periodLabel}
          </span>
          <button
            type="button"
            onClick={() => handleNavigatePeriod(1)}
            aria-label="Next period"
            title="Next period"
            className={`w-10 h-10 grid place-items-center rounded-xl text-brand-primary hover:bg-brand-surface press cursor-pointer ${FOCUS_RING}`}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl bg-white shadow-xs">
          <ReferenceError message={error} onRetry={retry} />
        </div>
      ) : lastReport === null ? (
        <RegisterSkeleton />
      ) : (
      <div
        inert={isLoading}
        aria-busy={isLoading}
        className={`content-enter flex flex-col gap-5 transition-opacity ${
          isLoading ? 'opacity-50 delay-100' : ''
        }`}
      >
      {/* ========================================================= */}
      {/* TIER 1: 4-COLUMN KPI STRIP (DYNAMICALLY COMPUTED)         */}
      {/* ========================================================= */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
        <KpiCard
          isLead
          label="Patients Seen"
          icon={Users}
          value={metrics.totalPatients}
          note={`${metrics.firstVisitCount} new · ${countOf(metrics.totalPatients - metrics.firstVisitCount, 'follow-up')}`}
        />
        <KpiCard
          label="Revenue & Fees"
          icon={CircleDollarSign}
          value={metrics.totalFees}
          format={(fees) => formatCurrency(fees, clinicConfig.currency)}
          note={`${getFeeStatusMeta('Paid').label}: ${formatCurrency(metrics.totalPaid, clinicConfig.currency)} · ${getFeeStatusMeta('Due').label}: ${formatCurrency(metrics.totalDue, clinicConfig.currency)}`}
        />
        <KpiCard
          label="Improvement Rate"
          icon={TrendingUp}
          value={metrics.followUps > 0 ? metrics.improvementRate : '—'}
          format={(rate) => `${rate}%`}
          note={
            metrics.followUps > 0
              ? `${metrics.improvedCount} ${getReactionMeta('Improved').label.toLowerCase()} · ${metrics.declineCount} ${getReactionMeta('Decline').label.toLowerCase()}`
              : 'No follow-ups in this period'
          }
        />
        <KpiCard
          label="Top Prescribed Remedy"
          icon={Award}
          value={metrics.topRemedies[0]?.name ?? '—'}
          note={
            metrics.topRemedies[0]
              ? `Prescribed ${metrics.topRemedies[0].count} ${metrics.topRemedies[0].count === 1 ? 'time' : 'times'} in this period`
              : 'No prescriptions in this period'
          }
        />
      </section>

      {/* ========================================================= */}
      {/* TIER 2: VISUAL INTELLIGENCE (THROUGHPUT CHART + OUTCOMES) */}
      {/* ========================================================= */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Card: Volume Throughput Trend Chart */}
        <article className="lg:col-span-7 rounded-2xl bg-white p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-bold text-content-primary">
              Patient Volume Trend
            </h2>
            <span className="shrink-0 text-xs font-medium text-content-secondary">{reportLabel}</span>
          </div>

          {/* Column chart. Keyed by horizon so columns never morph between scales. */}
          <div
            key={report.horizon}
            role="img"
            aria-label={`Patients: ${chartBars.map((bar) => `${bar.label} ${bar.value}`).join(', ')}`}
            className="relative flex"
          >
            {metrics.totalPatients === 0 && (
              <p className="absolute inset-x-0 top-24 text-center text-sm text-content-secondary">
                No visits in this period
              </p>
            )}
            {chartBars.map((bar) => {
              const isPeak = bar.value === maxChartValue && bar.value > 0;
              const height =
                bar.value === 0
                  ? 0
                  : Math.max(COLUMN_MIN_HEIGHT, (bar.value / maxChartValue) * COLUMN_HEIGHT);
              return (
                <div
                  key={bar.label}
                  title={`${bar.label}: ${bar.value} ${bar.value === 1 ? 'patient' : 'patients'}`}
                  className="group flex-1 min-w-0 flex flex-col text-center"
                >
                  {/* The column is always full height and only as much of it as is
                      needed is uncovered, so nothing is laid out while it grows. */}
                  <div
                    className="relative h-60 border-b border-border-subtle group-hover:bg-brand-surface transition-colors"
                    style={{ '--height': `${height}px` } as React.CSSProperties}
                  >
                    <span
                      className={`absolute inset-x-0 bottom-1 [translate:0_calc(var(--height)*-1)] text-xs leading-4 tabular-nums text-content-primary transition-[translate,opacity] ${CHART_TRANSITION} starting:[translate:0_0] starting:opacity-0 ${isPeak ? 'font-bold' : 'font-medium'}`}
                    >
                      {bar.value > 0 && bar.value}
                    </span>
                    <div
                      className={`absolute bottom-0 inset-x-0 mx-auto h-53 w-1/2 max-w-6 [clip-path:inset(calc(100%-var(--height))_0_0_0_round_4px_4px_0_0)] transition-[clip-path,background-color] ${CHART_TRANSITION} starting:[clip-path:inset(100%_0_0_0_round_4px_4px_0_0)] ${isPeak ? 'bg-brand-primary' : 'bg-[var(--chart-soft)]'}`}
                    />
                  </div>
                  <span
                    className={`pt-2 text-xs leading-4 ${isPeak ? 'font-bold text-content-primary' : 'text-content-secondary'}`}
                  >
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </article>

        {/* Right Card: Clinical Outcomes & Demographics Donut Chart */}
        <article className="lg:col-span-5 rounded-2xl bg-white p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-bold text-content-primary">
              Outcomes &amp; Demographics
            </h2>
            <span className="shrink-0 text-xs font-medium tabular-nums text-content-secondary">
              {countOf(metrics.totalPatients, 'consultation')}
            </span>
          </div>

          <div className="flex flex-col gap-5">
            {/* Outcome Progress Bar */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-content-secondary">Outcome Breakdown</span>
                {metrics.followUps > 0 && (
                  <span className="tabular-nums text-content-primary">
                    {metrics.improvementRate}% {getReactionMeta('Improved').label.toLowerCase()}
                  </span>
                )}
              </div>

              {/* Stacked Outcome Bar */}
              <div className="w-full h-3 rounded-full overflow-hidden flex gap-0.5 bg-white">
                {metrics.totalPatients === 0 ? (
                  <div className="h-full w-full bg-brand-surface-subtle" />
                ) : (
                  REACTIONS.filter((reaction) => metrics.reactionCounts[reaction.value] > 0).map(
                    (reaction) => (
                      <div
                        key={reaction.value}
                        className={`h-full min-w-1 grow-(--share) transition-[flex-grow] ${CHART_TRANSITION} starting:[flex-grow:0]`}
                        style={
                          {
                            '--share': metrics.reactionCounts[reaction.value],
                            backgroundColor: OUTCOME_COLORS[reaction.value],
                          } as React.CSSProperties
                        }
                        title={`${reaction.label}: ${metrics.reactionCounts[reaction.value]}`}
                      />
                    )
                  )
                )}
              </div>

              {/* Legend */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs pt-1">
                {REACTIONS.map((reaction) => (
                  <span
                    key={reaction.value}
                    className="flex items-center gap-2 text-content-primary"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: OUTCOME_COLORS[reaction.value] }}
                    />
                    {reaction.label}
                    <span className="ml-auto font-semibold tabular-nums">
                      {metrics.reactionCounts[reaction.value]}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            {/* Demographic Cohorts Circle (Donut) Chart & Breakdown */}
            <div className="flex flex-col gap-3 pt-4 border-t border-brand-surface-subtle">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-content-secondary">Patient Demographics</span>
                <span className="text-xs font-medium tabular-nums text-content-secondary">
                  {countOf(metrics.totalPatients, 'patient')}
                </span>
              </div>

              <div className="flex items-center justify-around gap-6 py-1">
                {/* Clean SVG Circle Chart */}
                <div className="relative flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 100 100" className="w-32 h-32" role="img" aria-label="Patients by group">
                    <circle
                      cx="50"
                      cy="50"
                      r={DONUT_RADIUS}
                      fill="none"
                      stroke={metrics.totalPatients === 0 ? 'var(--brand-surface-subtle)' : 'none'}
                      strokeWidth="10"
                    />
                    <g transform="rotate(-90 50 50)">
                      {demoSlices
                        .filter((slice) => slice.count > 0)
                        .map((slice) => (
                          <circle
                            key={slice.key}
                            cx="50"
                            cy="50"
                            r={DONUT_RADIUS}
                            fill="none"
                            stroke={slice.color}
                            strokeWidth="10"
                            strokeDasharray={slice.dasharray}
                            strokeDashoffset={slice.offset}
                            className={`transition-[stroke-dasharray,stroke-dashoffset] ${CHART_TRANSITION} starting:[stroke-dasharray:0_239]`}
                          >
                            <title>{`${slice.label}: ${slice.count} (${slice.pct}%)`}</title>
                          </circle>
                        ))}
                    </g>
                  </svg>

                  {/* Center Text inside Circle */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="font-display font-bold text-xl text-content-primary leading-none">
                      <RollingNumber value={metrics.totalPatients} animateOnMount />
                    </span>
                    <span className="text-xs text-content-secondary mt-1">
                      Total
                    </span>
                  </div>
                </div>

                {/* Plain Numbers and Labels (No Cards, Zero Clutter) */}
                <div className="flex flex-col gap-2.5 min-w-[140px]">
                  {demoSlices.map((slice) => (
                    <div key={slice.key} className="flex items-center justify-between gap-4 text-xs">
                      <span className="flex items-center gap-2 text-content-primary">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        {slice.label}
                      </span>
                      <span className="flex items-center gap-1.5 tabular-nums">
                        <span className="font-semibold text-content-primary">{slice.count}</span>
                        <span className="w-10 text-right text-content-secondary">{slice.pct}%</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* ========================================================= */}
      {/* TIER 3: SEARCH, QUICK FILTERS & CONSULTATION LOG LEDGER   */}
      {/* ========================================================= */}
      <section className="rounded-2xl bg-white p-5 sm:p-6 shadow-xs flex flex-col gap-4">
        {/* Controls Bar: Search + Quick Outcome Filters + Export Button */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-content-secondary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              aria-label="Filter consultations"
              placeholder="Filter by patient, relative, area or remedy"
              className={`${fieldClass} h-11 pl-10 pr-3.5 rounded-xl text-sm`}
            />
          </div>

          {/* Quick Outcome Filter Pills */}
          <IndicatorGroup
            role="group"
            aria-label="Filter by result"
            className="flex flex-wrap items-center gap-1.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setOutcomeFilter('all')}
              aria-pressed={outcomeFilter === 'all'}
              className={filterPillClass(outcomeFilter === 'all')}
            >
              {outcomeFilter === 'all' && <FilterMarker />}
              All ({horizonVisits.length})
            </button>
            {REACTIONS.map((reaction) => (
              <button
                key={reaction.value}
                type="button"
                onClick={() => setOutcomeFilter(reaction.value as ReactionType)}
                aria-pressed={outcomeFilter === reaction.value}
                className={filterPillClass(outcomeFilter === reaction.value)}
              >
                {outcomeFilter === reaction.value && <FilterMarker />}
                {reaction.label} ({metrics.reactionCounts[reaction.value]})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOutcomeFilter('dues')}
              aria-pressed={outcomeFilter === 'dues'}
              className={filterPillClass(outcomeFilter === 'dues')}
            >
              {outcomeFilter === 'dues' && <FilterMarker />}
              {getFeeStatusMeta('Due').label} (
              {horizonVisits.filter((v) => v.feeStatus === 'Due').length})
            </button>

            {/* Export CSV Button */}
            <Button
              size="sm"
              onClick={handleExportCSV}
              className="ml-auto"
              title="Download the visits listed below as CSV"
            >
              <Download className="w-4 h-4 text-brand-primary" />
              Export CSV
            </Button>
          </IndicatorGroup>
        </div>

        {/* Ledger Records Table */}
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="text-xs text-content-secondary border-b border-border-subtle">
              <tr>
                <th
                  className="px-2 py-1 font-semibold"
                  aria-sort={tokenSortAsc ? 'ascending' : 'descending'}
                >
                  <button
                    type="button"
                    onClick={() => setTokenSortAsc((prev) => !prev)}
                    aria-label="Sort by token"
                    title="Sort by token"
                    className={`h-8 px-2 inline-flex items-center gap-1.5 rounded-lg hover:text-brand-primary hover:bg-brand-surface transition-colors cursor-pointer ${FOCUS_RING}`}
                  >
                    # <span aria-hidden="true">{tokenSortAsc ? '↑' : '↓'}</span>
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold">Patient &amp; Guardian</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Result</th>
                <th className="px-4 py-3 font-semibold">Medicines</th>
                <th className="px-4 py-3 font-semibold text-right">Fee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-surface-subtle">
              {filteredVisits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-content-secondary">
                    No consultations match in this period
                  </td>
                </tr>
              ) : (
                filteredVisits.map((item, index) => {
                  const reactionMeta = getReactionMeta(item.reaction);
                  const feeStatusMeta = getFeeStatusMeta(item.feeStatus);

                  return (
                    <StaggerItem
                      as="tr"
                      key={item.id}
                      index={index}
                      layoutKey={`${outcomeFilter} ${tokenSortAsc}`}
                      limit={areRowsAnimated ? undefined : 0}
                      onClick={() => onOpenVisit?.(item.patientId, item.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onOpenVisit?.(item.patientId, item.id);
                        }
                      }}
                      tabIndex={onOpenVisit ? 0 : undefined}
                      aria-label={
                        onOpenVisit
                          ? `Open ${item.patientName}'s ${item.date} consultation in OPD`
                          : undefined
                      }
                      className={`hover:bg-brand-surface transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary ${
                        onOpenVisit ? 'cursor-pointer group' : ''
                      }`}
                    >
                      {/* Token */}
                      <td className="px-4 py-3">
                        <span className="font-semibold tabular-nums text-content-secondary">
                          #{item.tokenNo}
                        </span>
                      </td>

                      {/* Patient Name, Age Chip, Relative & Locality */}
                      <td className="px-4 py-3">
                        <div className="font-bold text-content-primary flex items-center gap-1.5">
                          <span>{item.patientName}</span>
                          <span
                            className="text-xs font-medium tabular-nums text-content-secondary"
                          >
                            {item.age} Y
                          </span>
                          {onOpenVisit && (
                            <ArrowUpRight className="w-3.5 h-3.5 text-brand-primary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" />
                          )}
                        </div>
                        <div className="text-xs text-content-secondary">
                          {item.relation} · {item.locality}
                        </div>
                      </td>

                      {/* Visit Date */}
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-content-secondary">
                        {item.date}
                      </td>

                      {/* Reaction Tag */}
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs ${reactionMeta.badgeClass}`}
                        >
                          {reactionMeta.label}
                        </span>
                      </td>

                      {/* Prescribed Remedies with Vehicle Icons */}
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.prescriptions.map((rx, rIdx) => (
                            <span
                              key={rIdx}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-surface text-content-primary font-medium text-xs"
                            >
                              {rx.vehicle.toLowerCase().includes('drop') ? (
                                <Droplet className="w-3 h-3 text-brand-primary" />
                              ) : (
                                <Pill className="w-3 h-3 text-brand-primary" />
                              )}
                              <span>{rx.remedy}</span>
                              <span className="text-brand-primary font-bold">
                                {rx.potency}
                              </span>
                            </span>
                          ))}
                          {item.durationDays && (
                            <span className="text-xs tabular-nums text-content-secondary">
                              {item.durationDays} days
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Fee and Payment Status */}
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="font-semibold tabular-nums text-content-primary">
                          {formatCurrency(item.fee, clinicConfig.currency)}
                        </div>
                        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-xs ${feeStatusMeta.badgeClass}`}>
                          {feeStatusMeta.label}
                        </span>
                      </td>
                    </StaggerItem>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
      </div>
      )}
    </div>
  );
};
