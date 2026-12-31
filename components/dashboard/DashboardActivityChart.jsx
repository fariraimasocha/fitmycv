"use client";

import { useState } from "react";
import { useReducedMotion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { DashboardTabBar } from "./DashboardTabBar";
import { HomeCardHeader, HomeSplitCard } from "./HomeSplitCard";
import { AnimatedNumber } from "@/components/charts/AnimatedNumber";
import { dateLocale } from "@/i18n/routing";
import { cn } from "@/lib/utils";

function formatWeekLabel(date, locale) {
  // English keeps the en-GB date order it always had.
  return date.toLocaleDateString(dateLocale(locale), {
    day: "numeric",
    month: "short",
  });
}

/**
 * One chart, several series. `series` is a list of
 * { id, label, counts, total } where counts lines up with `weekStarts` and
 * total is the all-time count.
 */
export function DashboardActivityChart({
  series,
  weekStarts,
  delay = 0,
}) {
  const t = useTranslations("dashboard.activity");
  const locale = useLocale();
  const reduceMotion = useReducedMotion();
  const chartConfig = {
    count: { label: t("count"), color: "var(--dash-accent)" },
  };
  const [activeId, setActiveId] = useState(series[0]?.id);
  const active = series.find((s) => s.id === activeId) ?? series[0];

  const counts = active?.counts ?? [];
  const thisWeek = counts.at(-1) ?? 0;
  const lastWeek = counts.at(-2) ?? 0;
  const delta = thisWeek - lastWeek;

  // weekStarts is empty until the client knows the visitor's date.
  const data = counts.map((count, index) => {
    const start = weekStarts[index];
    const label = start ? formatWeekLabel(start, locale) : "";
    return {
      label,
      week: t("weekOf", { date: label }),
      count,
    };
  });

  return (
    <HomeSplitCard
      delay={delay}
      aside={
        <dl className="grid flex-1 grid-cols-3 gap-4 lg:grid-cols-1 lg:gap-0 lg:divide-y lg:divide-line">
          {[
            [t("thisWeek"), <AnimatedNumber key="n" value={thisWeek} />],
            [t("vsLastWeek"), <bdi key="d">{delta > 0 ? `+${delta}` : delta}</bdi>],
            [t("allTime"), active?.total ?? 0],
          ].map(([label, value], i) => (
            <div key={label} className="flex flex-col gap-2 lg:py-5 lg:first:pt-0 lg:last:pb-0">
              <dt className="text-app-caption text-ink-2">{label}</dt>
              <dd
                className={cn(
                  "font-outfit text-2xl leading-none font-semibold tabular-nums text-ink-0",
                  i === 0 && "lg:text-5xl",
                )}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      }
    >
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <HomeCardHeader title={t("title")} description={t("lastWeeks", { count: counts.length })} />
        <DashboardTabBar
          className="max-sm:grid-cols-3 max-sm:[&>button]:px-1"
          ariaLabel={t("chooseSeries")}
          tabs={series.map((s) => ({ id: s.id, label: s.label }))}
          activeTab={active?.id}
          onTabChange={setActiveId}
        />
      </div>

      <ChartContainer
        id={`activity-${active?.id}`}
        config={chartConfig}
        className="mt-8 h-52 w-full"
      >
        <AreaChart
          accessibilityLayer
          data={data}
          margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--dash-line)"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            minTickGap={28}
            tick={{ fontSize: 12, fill: "var(--dash-muted)" }}
          />
          <YAxis hide domain={[0, "dataMax + 1"]} allowDecimals={false} />
          <ChartTooltip
            cursor={{ stroke: "var(--dash-line)" }}
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(_, items) => items?.[0]?.payload?.week}
                formatter={(value) => (
                  <div className="flex flex-1 items-center justify-between gap-4">
                    <span className="text-muted-foreground">
                      {active?.label}
                    </span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {value}
                    </span>
                  </div>
                )}
              />
            }
          />
          <Area
            type="monotone"
            dataKey="count"
            stroke="var(--color-count)"
            strokeWidth={2}
            fill="var(--color-count)"
            fillOpacity={0.1}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
            isAnimationActive={!reduceMotion}
          />
        </AreaChart>
      </ChartContainer>
    </HomeSplitCard>
  );
}
