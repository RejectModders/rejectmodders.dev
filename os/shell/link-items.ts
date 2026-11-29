import type { MenuItem } from "../menu"
import { wm } from "../wm/store"

/** The right click menu of anything that is a link: icons and file rows. */
export function linkItems(link: HTMLAnchorElement): MenuItem[] {
  const away = link.origin !== location.origin
  return [
    { label: "Open", hint: "Enter", onSelect: () => (away ? link.click() : wm.go(link.pathname)) },
    { label: "Open in a new tab", onSelect: () => void window.open(link.href, "_blank", "noopener,noreferrer") },
    {
      label: "Copy link",
      onSelect: () =>
        void navigator.clipboard.writeText(link.href).then(
          () => wm.announce("Link copied"),
          () => wm.announce("The browser did not allow copying"),
        ),
      separatorBefore: true,
    },
  ]
}
