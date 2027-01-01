/** Lets the site open without a connection. Built by vite-plugin-pwa, which fills in the file list. */
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

const PAGE_TIMEOUT_MS = 3000;

// Pages come from the network, so a deploy shows at once. Files such as robots.txt are left alone.
registerRoute(
    new NavigationRoute(
        async ({ request }) => {
            const abort = new AbortController();
            const timer = setTimeout(() => abort.abort(), PAGE_TIMEOUT_MS);
            try {
                return await fetch(request, { signal: abort.signal });
            } catch (error) {
                const page = await matchPrecache("/index.html");
                if (page) return page;
                throw error;
            } finally {
                clearTimeout(timer);
            }
        },
        { denylist: [/\.[^/]+$/] }
    )
);

// Without these two options "/" and "/rules" would be answered from the cache even while online.
precacheAndRoute(self.__WB_MANIFEST, { directoryIndex: null, cleanURLs: false });
cleanupOutdatedCaches();

// The Expert's model is too big to give every visitor. The page puts it here when it is wanted.
registerRoute(
    ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith(".bin"),
    async ({ request }) => {
        const cache = await caches.open("bigtwo-model");
        return (await cache.match(request, { ignoreVary: true })) ?? fetch(request);
    }
);

// A new version waits until every tab is closed, so a game is never interrupted. The first one starts at once.
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
