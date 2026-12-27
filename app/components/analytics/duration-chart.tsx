"use client";

import {
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import type { DurationPoint } from "@/lib/analytics/types";
import {
    AXIS,
    GRID,
    MAX_WEIGHT,
    STRENGTH_INDEX,
    shortDate,
    tooltipStyle,
} from "../dashboard-chrome/chart-theme";

/** What the seconds are: a timed exercise's holds, or time under tension. */
const LABELS = {
    hold: { max: "Max hold", total: "Total hold time" },
    tut: { max: "Longest set", total: "Total time under tension" },
};

export function DurationChart({
    data,
    measure = "hold",
}: {
    data: DurationPoint[];
    measure?: keyof typeof LABELS;
}) {
    const labels = LABELS[measure];
    return (
        <ResponsiveContainer width="100%" height={240}>
            <LineChart
                data={data}
                margin={{ top: 4, right: 8, bottom: 0, left: 12 }}
            >
                <CartesianGrid
                    stroke={GRID}
                    strokeDasharray="3 3"
                    vertical={false}
                />
                <XAxis
                    dataKey="date"
                    tickFormatter={shortDate}
                    stroke={AXIS}
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                />
                <YAxis
                    stroke={AXIS}
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    unit=" s"
                    width="auto"
                />
                <Tooltip
                    {...tooltipStyle}
                    labelFormatter={shortDate}
                    formatter={(value, name) => [`${value}s`, name]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                    type="monotone"
                    dataKey="maxDurationSec"
                    name={labels.max}
                    stroke={MAX_WEIGHT}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                />
                <Line
                    type="monotone"
                    dataKey="totalDurationSec"
                    name={labels.total}
                    stroke={STRENGTH_INDEX}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    dot={{ r: 3 }}
                />
            </LineChart>
        </ResponsiveContainer>
    );
}
