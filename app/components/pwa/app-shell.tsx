"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Activity,
    Dumbbell,
    LayoutGrid,
    PlusCircle,
} from "lucide-react";

const TABS = [
    { href: "/log", label: "Log", icon: PlusCircle },
    { href: "/", label: "Overview", icon: LayoutGrid },
    { href: "/strength", label: "Strength", icon: Dumbbell },
    { href: "/cardio", label: "Cardio", icon: Activity },
] as const;

function isTabActive(pathname: string, href: string): boolean {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
    children,
    headerRight,
}: {
    children: React.ReactNode;
    headerRight?: React.ReactNode;
}) {
    const pathname = usePathname();

    return (
        <div className="flex min-h-dvh flex-col bg-background text-foreground">
            {/* Desktop top navigation bar */}
            <header className="sticky top-0 z-30 hidden border-b border-border bg-nav-bg backdrop-blur-md md:block">
                <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
                    <Link
                        href="/"
                        className="flex items-center gap-2 text-sm font-semibold tracking-tight text-strong"
                    >
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-accent-soft text-accent">
                            <Dumbbell className="h-3.5 w-3.5" />
                        </span>
                        <span>Fitness Log</span>
                    </Link>

                    <nav
                        aria-label="Primary navigation"
                        className="flex items-center gap-1"
                    >
                        {TABS.map(({ href, label, icon: Icon }) => {
                            const active = isTabActive(pathname, href);
                            return (
                                <Link
                                    key={href}
                                    href={href}
                                    prefetch={true}
                                    aria-current={active ? "page" : undefined}
                                    className={[
                                        "flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition",
                                        active
                                            ? "bg-active-wash text-strong"
                                            : "text-muted hover:bg-hover-wash hover:text-strong",
                                    ].join(" ")}
                                >
                                    <Icon className="h-4 w-4" />
                                    <span>{label}</span>
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="flex min-w-[2rem] items-center justify-end">
                        {headerRight}
                    </div>
                </div>
            </header>

            {/* Mobile compact top header (only when headerRight is provided) */}
            {headerRight ? (
                <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-nav-bg px-4 backdrop-blur-md md:hidden">
                    <Link
                        href="/"
                        className="flex items-center gap-2 text-sm font-semibold tracking-tight text-strong"
                    >
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-accent-soft text-accent">
                            <Dumbbell className="h-3.5 w-3.5" />
                        </span>
                        <span>Fitness Log</span>
                    </Link>
                    <div>{headerRight}</div>
                </header>
            ) : null}

            {/* Main content with safe bottom clearance for mobile tab bar */}
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:px-6 md:py-8">
                {children}
            </main>

            {/* Mobile bottom tab bar */}
            <nav
                aria-label="Primary navigation"
                className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-nav-bg pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
            >
                <div className="mx-auto grid max-w-md grid-cols-4">
                    {TABS.map(({ href, label, icon: Icon }) => {
                        const active = isTabActive(pathname, href);
                        return (
                            <Link
                                key={href}
                                href={href}
                                prefetch={true}
                                aria-current={active ? "page" : undefined}
                                className={[
                                    "flex min-h-[3.5rem] flex-col items-center justify-center gap-1 text-[11px] font-medium transition",
                                    active
                                        ? "text-accent"
                                        : "text-muted hover:text-strong",
                                ].join(" ")}
                            >
                                <Icon className="h-5 w-5" />
                                <span>{label}</span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}
