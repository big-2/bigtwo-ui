import { useEffect, useState } from "react";
import { BookOpen, Spade, TrendingUp } from "lucide-react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useOnline } from "../hooks/useOnline";
import { cn } from "../lib/utils";
import { getOnlinePlayers } from "../services/api";
import Brand from "./Brand";
import SettingsButton from "./SettingsButton";

const NAV_ITEMS = [
    { to: "/", label: "Play", Icon: Spade },
    { to: "/me/stats", label: "Progress", Icon: TrendingUp },
    { to: "/how-to-play", label: "Learn", Icon: BookOpen },
];

/** Pages that open with a heading of their own on phones, in place of the logo. */
const OWN_HEADING = ["/", "/me/stats"];

const NavLinks = ({ className, hasIcons }: { className?: string; hasIcons?: boolean }) => (
    <>
        {NAV_ITEMS.map(({ to, label, Icon }) => (
            <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                    cn(
                        "flex min-h-11 items-center justify-center",
                        isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                        className
                    )
                }
            >
                {hasIcons && <Icon aria-hidden="true" className="h-6 w-6" />}
                {label}
            </NavLink>
        ))}
    </>
);

/** From the last time this header was on screen. */
let lastCount: number | null = null;

const Header = () => {
    const [onlineCount, setOnlineCount] = useState(lastCount);
    const { pathname } = useLocation();
    const isOnline = useOnline();

    useEffect(() => {
        if (!isOnline) {
            return;
        }
        const fetchOnlineCount = async () => {
            const count = await getOnlinePlayers();
            if (count !== null) {
                lastCount = count;
                setOnlineCount(count);
            }
        };

        fetchOnlineCount();
        const interval = setInterval(fetchOnlineCount, 30000);
        return () => clearInterval(interval);
    }, [isOnline]);

    return (
        <>
            <header
                className={cn(
                    "mx-auto flex w-full max-w-[1196px] items-center gap-6 px-4 pt-[calc(var(--safe-top)+12px)] sm:px-6 sm:pt-[calc(var(--safe-top)+16px)]",
                    OWN_HEADING.includes(pathname) && "max-sm:hidden"
                )}
            >
                <Link to="/" className="mr-auto flex min-h-11 items-center gap-3 whitespace-nowrap text-[17px] font-medium sm:text-lg">
                    <Brand height={28} />
                    Big Two
                </Link>
                {isOnline && !!onlineCount && <span className="whitespace-nowrap text-[15px] max-[359px]:hidden text-muted-foreground">{onlineCount} online</span>}
                <nav aria-label="Main" className="hidden gap-7 sm:flex">
                    <NavLinks />
                </nav>
                <SettingsButton className="-mx-2.5" />
            </header>
            <nav
                aria-label="Main"
                className="fixed inset-x-0 bottom-0 z-40 flex bg-sunken pb-[max(env(safe-area-inset-bottom),4px)] sm:hidden"
            >
                <NavLinks hasIcons className="h-[58px] flex-1 flex-col gap-1 text-xs font-medium" />
            </nav>
        </>
    );
};

export default Header;
