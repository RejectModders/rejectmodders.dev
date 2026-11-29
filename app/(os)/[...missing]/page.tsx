import { notFound } from "next/navigation"

// Any path no app claims ends up here, so the 404 opens inside the shell
// with a real 404 status instead of leaving the desktop.
export default function Missing() {
  notFound()
}
