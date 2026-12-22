import { AppShell } from "@/app/components/pwa/app-shell";
import {
    AuthProvider,
    AuthStatusButton,
} from "@/app/components/pwa/auth-provider";

export default function PwaLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <AuthProvider>
            <AppShell headerRight={<AuthStatusButton />}>{children}</AppShell>
        </AuthProvider>
    );
}
