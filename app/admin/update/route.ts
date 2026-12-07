// Restart and update: ends the process after answering, so the startup line
// runs scripts/update.mjs again. See lib/admin/update.ts.
import { notFound } from "@/lib/admin/guard"
import { restartRoute } from "@/lib/admin/update"

export const POST = restartRoute()

export const GET = notFound
