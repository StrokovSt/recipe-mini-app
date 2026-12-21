import i18next from "i18next";
import { Component, type ErrorInfo, type ReactNode } from "react";

import ResetIcon from "@/shared/assets/icons/icon-reset.svg?react";
import { Message, MessageButton } from "@/shared/ui/Message";
import { PageWrapper } from "@/shared/ui/PageWrapper";

interface Props {
    children: ReactNode;
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
    state: State = { hasError: false };

    static getDerivedStateFromError(): State {
        return { hasError: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("[ErrorBoundary]", error, info.componentStack);
    }

    reset = () => {
        this.setState({ hasError: false });
    };

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) return this.props.fallback;

            return (
                <PageWrapper>
                    <Message
                        illustration="warning"
                        title={i18next.t("errorBoundary.title")}
                        action={<MessageButton icon={<ResetIcon aria-hidden />} label={i18next.t("errorBoundary.retry")} onClick={this.reset} />}
                    />
                </PageWrapper>
            );
        }

        return this.props.children;
    }
}
