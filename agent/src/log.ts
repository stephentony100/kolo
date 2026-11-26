/** One-line structured logs: time, area, message. Easy to grep and to read in a host's log viewer. */
export function log(area: string, msg: string) {
  console.log(`${new Date().toISOString()} [${area}] ${msg}`);
}
