import { Inngest } from "inngest";

const eventKey = process.env.INNGEST_EVENT_KEY;
const isProduction = process.env.NODE_ENV === "production";
const useDevServer = process.env.INNGEST_DEV === "1" || (!isProduction && !eventKey);

export const REPORT_CARD_BATCH_EVENT = "report-cards/batch.requested";

export const inngest = new Inngest({
  id: "idaroh",
  eventKey,
  isDev: useDevServer,
});

export function canDispatchInngestEvents() {
  return Boolean(process.env.INNGEST_EVENT_KEY) || (process.env.NODE_ENV !== "production" && process.env.INNGEST_DEV === "1");
}