import { type ReactNode } from "react";
import { cn } from "../lib/utils";

interface SteadyProps {
    children: ReactNode;
    /** What else can show here. Never seen or read out: it only holds the space. */
    others: ReactNode[];
    className?: string;
}

/**
 * Always as tall as the tallest thing it can hold, so that changing its content moves nothing below it.
 * This holds at every screen width and text size, unlike a fixed height.
 */
const Steady = ({ children, others, className }: SteadyProps) => (
    <div className={cn("grid grid-cols-[minmax(0,1fr)]", className)}>
        {others.map((other, index) => (
            <div key={index} aria-hidden="true" className="invisible [grid-area:1/1]">
                {other}
            </div>
        ))}
        <div className="[grid-area:1/1]">{children}</div>
    </div>
);

export default Steady;
