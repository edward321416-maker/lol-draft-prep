declare const __OFFLINE_DEMO__: boolean | undefined;

/**
 * True only in the offline demo build (`npm run demo:build`). There the games come from the virtual fixtures without
 * asking any server, and memos are kept under a name of their own, so the app's usual saved memos are never read or written.
 * Everywhere else (dev server, normal build, tests, Node scripts) the constant is not defined and this is false.
 */
export const OFFLINE_DEMO: boolean = typeof __OFFLINE_DEMO__ !== "undefined" && __OFFLINE_DEMO__;
