const USER_EVENTS = ["pointerdown", "keydown", "scroll", "wheel"];

// Вызывает callback один раз, когда человек начал пользоваться страницей: коснулся, прокрутил, нажал клавишу
export const onFirstAction = (callback: () => void) => {
    const handle = () => {
        USER_EVENTS.forEach((event) => window.removeEventListener(event, handle, true));
        callback();
    };
    USER_EVENTS.forEach((event) => window.addEventListener(event, handle, { capture: true, passive: true }));
};
