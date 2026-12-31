import { useState } from "react";
import { useSessionContext } from "../contexts/SessionContext";
import { FESTIVAL_SEALS, getSeal, resolveSealId, SealDesign, ZODIAC_SEALS } from "../data/seals";
import { cn } from "../lib/utils";
import { Dialog, DialogContent } from "./ui/dialog";

const SEAL_GROUPS = [
    { title: "Zodiac", seals: ZODIAC_SEALS },
    { title: "Table and festival", seals: FESTIVAL_SEALS },
];

const Picker = ({ onDone }: { onDone: () => void }) => {
    const { userUuid, avatar, chooseAvatar } = useSessionContext();
    const [picked, setPicked] = useState<SealDesign>(() => getSeal(resolveSealId(userUuid, avatar))!);

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row md:items-center md:gap-10">
            <div className="flex flex-shrink-0 items-center gap-4 md:w-56 md:flex-col">
                <img src={`/seals/${picked.id}.svg`} alt="" className="h-20 w-20 md:h-44 md:w-44" />
                <div aria-live="polite" className="md:text-center">
                    <p className="text-[26px] font-medium leading-tight">{picked.name}</p>
                    <p lang="zh-Hant" className="mt-0.5 text-lg text-muted-foreground">
                        {picked.zh}
                    </p>
                </div>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-4">
                <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1">
                    {SEAL_GROUPS.map(({ title, seals }) => (
                        <section key={title}>
                            <h3 className="mb-1.5 text-[15px] text-muted-foreground">{title}</h3>
                            <div className="grid grid-cols-6 gap-0.5 sm:gap-1.5">
                                {seals.map((seal) => (
                                    <button
                                        key={seal.id}
                                        type="button"
                                        aria-label={seal.name}
                                        aria-pressed={picked.id === seal.id}
                                        title={seal.name}
                                        onClick={() => setPicked(seal)}
                                        className={cn(
                                            "press rounded-[26%] border-[3px] p-0.5",
                                            picked.id === seal.id ? "border-low" : "border-transparent"
                                        )}
                                    >
                                        <img src={`/seals/${seal.id}.svg`} alt="" className="block w-full" />
                                    </button>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={() => {
                        void chooseAvatar(picked.id);
                        onDone();
                    }}
                    className="press h-14 flex-shrink-0 rounded-xl bg-primary text-[17px] font-medium text-primary-foreground"
                >
                    Use this seal
                </button>
            </div>
        </div>
    );
};

interface SealPickerProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

const SealPicker = ({ open, onOpenChange }: SealPickerProps) => (
    <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
            title="Choose your seal"
            className="inset-0 gap-4 rounded-none bg-background pt-[calc(var(--safe-top)+1rem)] pb-[max(1rem,env(safe-area-inset-bottom))] md:inset-auto md:left-1/2 md:top-1/2 md:max-h-[calc(100dvh-32px)] md:w-[860px] md:max-w-[calc(100%-32px)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:p-6"
        >
            <Picker onDone={() => onOpenChange(false)} />
        </DialogContent>
    </Dialog>
);

export default SealPicker;
