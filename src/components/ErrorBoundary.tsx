import { Component, type ErrorInfo, type ReactNode } from "react";

/** Keeps a failure while drawing a page from leaving a blank screen, which an app has no way to reload. */
class ErrorBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
    state = { hasFailed: false };

    static getDerivedStateFromError() {
        return { hasFailed: true };
    }

    componentDidCatch(error: Error, { componentStack }: ErrorInfo) {
        console.error("The page failed:", error, componentStack);
    }

    render() {
        if (!this.state.hasFailed) {
            return this.props.children;
        }
        return (
            <div
                role="alert"
                className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground"
            >
                <h1 className="text-2xl font-medium">Something went wrong</h1>
                <p className="text-muted-foreground">Your saved games are still here.</p>
                <button
                    type="button"
                    onClick={() => window.location.replace("/")}
                    className="press h-12 rounded-xl bg-primary px-5 font-medium text-primary-foreground"
                >
                    Start again
                </button>
            </div>
        );
    }
}

export default ErrorBoundary;
