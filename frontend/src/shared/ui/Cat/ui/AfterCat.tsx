import { m } from "motion/react";
import { type ReactNode, useRef } from "react";

import { TRANSITION_PAGE } from "@/shared/config/animation";

import { useAfterCat } from "../model/useAfterCat";

const HIDDEN = { opacity: 0 };
const VISIBLE = { opacity: 1 };

interface AfterCatProps {
    className?: string;
    children: ReactNode;
}

// Содержимое, которое встаёт на место загрузки внутри страницы. Без котика видно сразу
export function AfterCat({ className, children }: AfterCatProps) {
    const contentRef = useRef<HTMLDivElement>(null);
    const isHidden = useAfterCat(false, contentRef);

    return (
        <m.div
            ref={contentRef}
            className={className}
            initial={isHidden ? HIDDEN : false}
            animate={isHidden ? HIDDEN : VISIBLE}
            transition={isHidden ? { duration: 0 } : TRANSITION_PAGE}
        >
            {children}
        </m.div>
    );
}
