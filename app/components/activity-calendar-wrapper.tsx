// components/activity-calendar-wrapper.tsx
"use client";

import { cloneElement } from "react";
import { ActivityCalendar } from "react-activity-calendar";
import "react-activity-calendar/tooltips.css";
import { CalendarActivity } from "@/types/calendar";

// Both arrays hold the same `var()` references and the colour scheme stays
// pinned, so the library never picks a scheme in JS: the stylesheet switches
// the values (see globals.css and docs/adr/0003).
const levels = [0, 1, 2, 3, 4].map((level) => `var(--calendar-${level})`);
const theme = { light: levels, dark: levels };

/**
 * `unit` names what a day's count actually is. The calendar is fed sets by the
 * strength views and whole runs by /cardio, where "1 sets" would be wrong twice
 * over. Defaults to sets so the existing callers are unaffected.
 */
export default function ActivityCalendarWrapper({
    data,
    loading,
    unit = { one: "set", many: "sets" },
    selectedDate = null,
    onSelectDate,
}: {
    data: CalendarActivity[];
    loading: boolean;
    unit?: { one: string; many: string };
    selectedDate?: string | null;
    onSelectDate?: (activity: CalendarActivity) => void;
}) {
    return (
        <ActivityCalendar
            loading={loading}
            data={data}
            theme={theme}
            colorScheme="dark"
            showWeekdayLabels
            renderBlock={
                onSelectDate
                    ? (block, activity) => {
                          if (activity.count <= 0) {
                              return block;
                          }
                          const isSelected = selectedDate === activity.date;
                          const calendarActivity: CalendarActivity = {
                              date: activity.date,
                              count: activity.count,
                              level: activity.level as CalendarActivity["level"],
                          };
                          return cloneElement(block, {
                              role: "button",
                              tabIndex: 0,
                              "aria-pressed": isSelected,
                              "aria-label": `${activity.count} ${
                                  activity.count === 1 ? unit.one : unit.many
                              } on ${activity.date}`,
                              onClick: () => onSelectDate(calendarActivity),
                              onKeyDown: (e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      onSelectDate(calendarActivity);
                                  }
                              },
                              style: {
                                  ...block.props.style,
                                  cursor: "pointer",
                                  ...(isSelected
                                      ? {
                                            stroke: "var(--strong)",
                                            strokeWidth: 1.5,
                                        }
                                      : {}),
                              },
                          });
                      }
                    : undefined
            }
            tooltips={{
                activity: {
                    text: (activity) =>
                        `${activity.count} ${
                            activity.count === 1 ? unit.one : unit.many
                        } on ${activity.date}`,
                },
                colorLegend: {
                    text: (level) => `Activity level ${level + 1}`,
                },
            }}
        />
    );
}
