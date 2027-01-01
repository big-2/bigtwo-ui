import { GameSpeed, HandLayout, TableColour, useSettings } from "../contexts/SettingsContext";
import { cn } from "../lib/utils";
import AccountSettings from "./AccountSettings";
import { Dialog, DialogContent } from "./ui/dialog";

const SPEEDS: Array<{ value: GameSpeed; label: string }> = [
    { value: "slow", label: "Slow" },
    { value: "normal", label: "Normal" },
    { value: "fast", label: "Fast" },
    { value: "instant", label: "Instant" },
];

// The swatch has to show a table that is not active, so it cannot use the CSS variables.
const TABLES: Array<{ value: TableColour; label: string; swatch: string }> = [
    { value: "jade", label: "Jade", swatch: "#0c3a2c" },
    { value: "ink", label: "Ink", swatch: "#141416" },
    { value: "lacquer", label: "Lacquer", swatch: "#4d1111" },
    { value: "porcelain", label: "Porcelain", swatch: "#c3d0e4" },
];

const SHORTCUTS = [
    ["3–9, T, J, Q, K, A, 2", "Pick a card of that rank"],
    ["← →", "Move the cursor"],
    ["↑ ↓ or Space", "Pick or drop the card at the cursor"],
    ["Enter", "Play"],
    ["P", "Pass"],
    ["Backspace", "Clear your pick"],
];

const LayoutPicture = ({ layout }: { layout: HandLayout }) => {
    const cards =
        layout === "fan"
            ? Array.from({ length: 8 }, (_, i) => ({ x: 18 + i * 9, y: 13, width: 24, height: 36 }))
            : Array.from({ length: 12 }, (_, i) => ({
                  x: 16 + (i % 6) * 14,
                  y: 7 + Math.floor(i / 6) * 25,
                  width: 18,
                  height: 22,
              }));
    return (
        <svg aria-hidden="true" width="120" height="60" viewBox="0 0 120 60">
            {cards.map((card) => (
                <rect key={`${card.x}-${card.y}`} {...card} rx="3" fill="#fffdf8" stroke="#17171b" />
            ))}
        </svg>
    );
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="flex min-h-11 items-center justify-between gap-3">
        <span>{label}</span>
        {children}
    </div>
);

const Switch = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="flex h-11 w-[60px] flex-shrink-0 items-center justify-end"
    >
        <span className={cn("relative h-8 w-[52px] rounded-full transition-colors", checked ? "bg-primary" : "bg-border")}>
            <span
                className={cn(
                    "absolute left-[3px] top-[3px] h-[26px] w-[26px] rounded-full transition-transform",
                    checked ? "translate-x-5 bg-primary-foreground" : "bg-white"
                )}
            />
        </span>
    </button>
);

interface SettingsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

const SettingsDialog = ({ open, onOpenChange }: SettingsDialogProps) => {
    const { settings, updateSettings } = useSettings();

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                title="Settings"
                isClear
                className="left-2 right-2 top-[52px] max-h-[calc(100dvh-60px)] gap-2 overflow-y-auto sm:left-auto sm:right-6 sm:top-[60px] sm:w-[400px] sm:gap-3"
            >
                <div role="group" aria-label="Your cards" className="flex flex-shrink-0 gap-2">
                    {(["rows", "fan"] as const).map((layout) => (
                        <button
                            key={layout}
                            type="button"
                            aria-pressed={settings.layout === layout}
                            onClick={() => updateSettings({ layout })}
                            className={cn(
                                "press flex h-[104px] flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border-2 bg-background text-[15px] font-medium",
                                settings.layout === layout ? "border-foreground" : "border-transparent"
                            )}
                        >
                            <LayoutPicture layout={layout} />
                            {layout === "rows" ? "Spread" : "Fan"}
                        </button>
                    ))}
                </div>
                <p className="min-h-5 text-sm text-muted-foreground">
                    {settings.layout === "rows"
                        ? "Tap to pick. Drag to rearrange."
                        : "Tap or slide to pick. Flick up to play."}
                </p>

                <Row label="Suggest hands">
                    <Switch
                        label="Suggest hands"
                        checked={settings.suggestHands}
                        onChange={(suggestHands) => updateSettings({ suggestHands })}
                    />
                </Row>

                <Row label="Auto-pass when nothing beats">
                    <Switch
                        label="Auto-pass when nothing beats"
                        checked={settings.autoPass}
                        onChange={(autoPass) => updateSettings({ autoPass })}
                    />
                </Row>

                <Row label="Speed">
                    <div role="group" aria-label="Speed" className="flex w-[252px] rounded-[14px] bg-background p-[3px]">
                        {SPEEDS.map(({ value, label }) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={settings.speed === value}
                                onClick={() => updateSettings({ speed: value })}
                                className={cn(
                                    "press h-11 flex-1 rounded-[11px] text-sm font-medium",
                                    settings.speed === value && "bg-primary text-primary-foreground"
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </Row>

                <Row label="Table">
                    <div role="group" aria-label="Table colour" className="flex gap-2">
                        {TABLES.map(({ value, label, swatch }) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={settings.table === value}
                                aria-label={label}
                                title={label}
                                onClick={() => updateSettings({ table: value })}
                                className={cn(
                                    "press h-11 w-11 rounded-full border-2 p-[3px]",
                                    settings.table === value ? "border-foreground" : "border-transparent"
                                )}
                            >
                                <span
                                    className="block h-full w-full rounded-full border border-[#6d6d78]"
                                    style={{ backgroundColor: swatch }}
                                />
                            </button>
                        ))}
                    </div>
                </Row>

                <details className="hidden md:block">
                    <summary className="min-h-11 cursor-pointer content-center">Keyboard shortcuts</summary>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 pb-1 text-sm">
                        {SHORTCUTS.map(([keys, action]) => (
                            <div key={keys} className="contents">
                                <dt className="font-medium">{keys}</dt>
                                <dd className="text-muted-foreground">{action}</dd>
                            </div>
                        ))}
                    </dl>
                </details>

                <AccountSettings onLeave={() => onOpenChange(false)} />
            </DialogContent>
        </Dialog>
    );
};

export default SettingsDialog;
