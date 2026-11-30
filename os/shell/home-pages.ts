// The swipeable home screens of a phone or tablet, in order. Kept free of
// imports so the client can use it without the whole registry.
export const HOME_PAGES = { home: "Home", apps: "Apps and games", system: "System" } as const

export type HomePage = keyof typeof HOME_PAGES
