import { Capacitor } from "@capacitor/core";
import modelUrl from "./engine/expert.bin?url";

export const MODEL_URL = modelUrl;
// The service worker serves the model from here.
const MODEL_CACHE = "bigtwo-model";

/** Keeps the Expert's model for use without a connection. Only the website needs to: the apps ship with it. */
export const keepModel = async () => {
    if (!import.meta.env.PROD || Capacitor.isNativePlatform() || !("serviceWorker" in navigator)) return;
    const cache = await caches.open(MODEL_CACHE);
    if (await cache.match(MODEL_URL)) return;
    // Keep one older model for a page that has not picked up the last deploy.
    for (const old of (await cache.keys()).slice(0, -1)) await cache.delete(old);
    await cache.add(MODEL_URL);
};
