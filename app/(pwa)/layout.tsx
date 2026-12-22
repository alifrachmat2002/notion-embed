import { AppShell } from "@/app/components/pwa/app-shell";

export default function PwaLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <AppShell>{children}</AppShell>;
}
