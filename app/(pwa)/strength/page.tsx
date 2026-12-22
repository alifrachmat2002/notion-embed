"use client";

import { useWorkoutData } from "@/app/components/pwa/workout-data-provider";
import AnalyticsDashboard from "@/app/components/analytics/analytics-dashboard";

export default function StrengthPage() {
    const { workoutEntries } = useWorkoutData();
    return <AnalyticsDashboard workouts={workoutEntries} />;
}
