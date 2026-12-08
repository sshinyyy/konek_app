"use client";

import { useEffect, useRef } from "react";
import { animate } from "motion";

export function AdministratorAccountEntrance({ children, className }) {
    const containerRef = useRef(null);

    useEffect(() => {
        const container = containerRef.current;
        if (!container || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
            return;

        const animation = animate(container, { opacity: [0, 1], y: [12, 0] }, { duration: 0.45, ease: "easeOut" });
        return () => animation.stop();
    }, []);

    return <div className={className} ref={containerRef}>{children}</div>;
}
