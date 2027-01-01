import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { useOnline } from "../hooks/useOnline";
import { cn } from "../lib/utils";
import { getOnlinePlayers } from "../services/api";
import Brand from "./Brand";
import SettingsDialog from "./SettingsDialog";

const NAV_ITEMS = [
    { to: "/", label: "Play" },
    { to: "/me/stats", label: "Stats" },
    { to: "/how-to-play", label: "How to play" },
];

const NavLinks = ({ className }: { className?: string }) => (
    <>
        {NAV_ITEMS.map(({ to, label }) => (
            <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                    cn(
                        "flex min-h-11 items-center justify-center text-base",
                        isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                        className
                    )
                }
            >
                {label}
            </NavLink>
        ))}
    </>
);

const Header = () => {
    const [onlineCount, setOnlineCount] = useState<number | null>(null);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const isOnline = useOnline();

    useEffect(() => {
        if (!isOnline) {
            return;
        }
        const fetchOnlineCount = async () => {
            const count = await getOnlinePlayers();
            if (count !== null) {
                setOnlineCount(count);
            }
        };

        fetchOnlineCount();
        const interval = setInterval(fetchOnlineCount, 30000);
        return () => clearInterval(interval);
    }, [isOnline]);

    return (
        <>
            <header className="mx-auto flex w-full max-w-[1196px] items-center gap-6 px-4 pt-[calc(var(--safe-top)+12px)] sm:px-6 sm:pt-[calc(var(--safe-top)+16px)]">
                <Link to="/" className="mr-auto flex min-h-11 items-center gap-3 whitespace-nowrap text-[17px] font-medium sm:text-lg">
                    <Brand height={28} />
                    Big Two
                </Link>
                {isOnline && !!onlineCount && <span className="whitespace-nowrap text-[15px] max-[359px]:hidden text-muted-foreground">{onlineCount} online</span>}
                <nav aria-label="Main" className="hidden gap-7 sm:flex">
                    <NavLinks />
                </nav>
                <button
                    type="button"
                    aria-label="Settings"
                    title="Settings"
                    onClick={() => setIsSettingsOpen(true)}
                    className="press -mx-2.5 grid h-11 w-11 place-items-center rounded-full"
                >
                    <SlidersHorizontal className="h-[22px] w-[22px]" />
                </button>
            </header>
            <nav
                aria-label="Main"
                className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background pb-[env(safe-area-inset-bottom)] sm:hidden"
            >
                <NavLinks className="h-14 flex-1" />
            </nav>
            <SettingsDialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen} />
        </>
    );
};

export default Header;
