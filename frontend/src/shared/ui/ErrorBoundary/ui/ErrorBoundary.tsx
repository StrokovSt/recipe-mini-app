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
    // Не загрузился код страницы: после нового деплоя старых файлов на сервере уже нет
    isStaleCode: boolean;
}

// Тексты Chrome, Safari и Firefox для несработавшего import()
const STALE_CODE = /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

export class ErrorBoundary extends Component<Props, State> {
    state: State = { hasError: false, isStaleCode: false };

    static getDerivedStateFromError(error: unknown): State {
        return { hasError: true, isStaleCode: error instanceof Error && STALE_CODE.test(error.message) };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("[ErrorBoundary]", error, info.componentStack);
    }

    // Повторный рендер не скачает исчезнувший файл, поэтому перезагружаем страницу целиком
    reset = () => {
        if (this.state.isStaleCode) window.location.reload();
        else this.setState({ hasError: false, isStaleCode: false });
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
