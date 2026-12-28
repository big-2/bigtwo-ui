import { useEffect, useState } from "react";

const readViewport = () => ({ width: window.innerWidth, height: window.innerHeight });

export const useViewport = () => {
    const [viewport, setViewport] = useState(readViewport);

    useEffect(() => {
        const update = () => setViewport(readViewport());
        window.addEventListener("resize", update);
        return () => window.removeEventListener("resize", update);
    }, []);

    return viewport;
};
