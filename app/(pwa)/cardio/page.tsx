"use client";

import { useWorkoutData } from "@/app/components/pwa/workout-data-provider";
import CardioDashboard from "@/app/components/cardio/cardio-dashboard";

export default function CardioPage() {
    const { workoutEntries } = useWorkoutData();
    return <CardioDashboard workouts={workoutEntries} />;
}
