import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "../lib/utils";
import SettingsDialog from "./SettingsDialog";

const SettingsButton = ({ className }: { className?: string }) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <>
            <button
                type="button"
                aria-label="Settings"
                title="Settings"
                onClick={() => setIsOpen(true)}
                className={cn("press grid h-11 w-11 flex-shrink-0 place-items-center rounded-full", className)}
            >
                <SlidersHorizontal className="h-[22px] w-[22px]" />
            </button>
            <SettingsDialog open={isOpen} onOpenChange={setIsOpen} />
        </>
    );
};

export default SettingsButton;
