"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from "react";
import { Lock, LockOpen, X } from "lucide-react";

type AuthContextValue = {
    authenticated: boolean;
    loading: boolean;
    openUnlockModal: (onSuccess?: () => void) => void;
    signOut: () => Promise<void>;
    refreshSession: () => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error("useAuth must be used within AuthProvider");
    }
    return ctx;
}

export function AuthProvider({
    children,
    initialAuthenticated = false,
}: {
    children: React.ReactNode;
    initialAuthenticated?: boolean;
}) {
    const [authenticated, setAuthenticated] = useState(initialAuthenticated);
    const [loading, setLoading] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [passcode, setPasscode] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const pendingCallbackRef = useRef<(() => void) | null>(null);

    const refreshSession = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/auth/session", { cache: "no-store" });
            if (!res.ok) return false;
            const data = (await res.json()) as { authenticated: boolean };
            setAuthenticated(Boolean(data.authenticated));
            return Boolean(data.authenticated);
        } catch {
            return false;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void refreshSession();
    }, [refreshSession]);

    const openUnlockModal = useCallback((onSuccess?: () => void) => {
        pendingCallbackRef.current = onSuccess ?? null;
        setPasscode("");
        setError(null);
        setModalOpen(true);
    }, []);

    const closeModal = useCallback(() => {
        setModalOpen(false);
        setPasscode("");
        setError(null);
        pendingCallbackRef.current = null;
    }, []);

    const signOut = useCallback(async () => {
        try {
            await fetch("/api/auth/session", { method: "DELETE" });
        } finally {
            setAuthenticated(false);
        }
    }, []);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (!passcode.trim()) {
            setError("Enter your passphrase or PIN.");
            return;
        }
        setSubmitting(true);
        setError(null);
        try {
            const res = await fetch("/api/auth/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ passcode }),
            });
            if (!res.ok) {
                const data = (await res.json().catch(() => ({}))) as {
                    error?: string;
                };
                setError(data.error ?? "Invalid passphrase or PIN.");
                return;
            }
            setAuthenticated(true);
            setModalOpen(false);
            setPasscode("");
            const cb = pendingCallbackRef.current;
            pendingCallbackRef.current = null;
            cb?.();
        } catch {
            setError("Network error while unlocking.");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <AuthContext.Provider
            value={{
                authenticated,
                loading,
                openUnlockModal,
                signOut,
                refreshSession,
            }}
        >
            {children}

            {modalOpen ? (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="unlock-modal-title"
                    className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
                    onClick={closeModal}
                >
                    <div
                        className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent">
                                    <Lock className="h-4 w-4" />
                                </span>
                                <div>
                                    <h2
                                        id="unlock-modal-title"
                                        className="text-base font-semibold text-strong"
                                    >
                                        Unlock Write Access
                                    </h2>
                                    <p className="text-xs text-muted">
                                        Enter your passphrase or PIN to log or edit workouts.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={closeModal}
                                aria-label="Close"
                                className="rounded-lg p-1.5 text-muted transition hover:bg-hover-wash hover:text-strong"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
                            <div>
                                <label
                                    htmlFor="passcode-input"
                                    className="sr-only"
                                >
                                    Passphrase or PIN
                                </label>
                                <input
                                    id="passcode-input"
                                    type="password"
                                    autoFocus
                                    autoComplete="current-password"
                                    value={passcode}
                                    onChange={(e) => setPasscode(e.target.value)}
                                    placeholder="Passphrase or PIN"
                                    className="h-11 w-full rounded-lg border border-border bg-control px-3 text-sm text-strong placeholder:text-faint focus:border-accent focus:outline-none"
                                />
                            </div>

                            {error ? (
                                <p className="text-xs font-medium text-danger">
                                    {error}
                                </p>
                            ) : null}

                            <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={closeModal}
                                    className="h-10 rounded-lg border border-border px-3.5 text-sm font-medium text-muted transition hover:bg-hover-wash hover:text-strong"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-background transition hover:opacity-90 disabled:opacity-50"
                                >
                                    {submitting ? "Unlocking…" : "Unlock"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            ) : null}
        </AuthContext.Provider>
    );
}

export function AuthStatusButton() {
    const { authenticated, openUnlockModal, signOut } = useAuth();

    if (authenticated) {
        return (
            <button
                type="button"
                onClick={() => void signOut()}
                title="Unlocked — click to lock"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-accent transition hover:bg-hover-wash"
            >
                <LockOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Unlocked</span>
            </button>
        );
    }

    return (
        <button
            type="button"
            onClick={() => openUnlockModal()}
            title="Unlock to log or edit workouts"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-muted transition hover:bg-hover-wash hover:text-strong"
        >
            <Lock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Unlock</span>
        </button>
    );
}
