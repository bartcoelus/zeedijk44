// Merges the Airbnb + Booking.com iCal feeds into booked nights. URLs live in Vercel env, never in the repo.
export function parse(ics) {
  const out = [], d = (s) => s && `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  for (const ev of ics.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1)) {
    const a = /DTSTART[^:]*:(\d{8})/.exec(ev)?.[1], b = /DTEND[^:]*:(\d{8})/.exec(ev)?.[1];
    if (a && b && b > a) out.push([d(a), d(b)]); // nights a..b-1; b is the checkout day
  }
  return out;
}

export default async function handler(req, res) {
  const urls = [process.env.ICAL_AIRBNB, process.env.ICAL_BOOKING].filter(Boolean);
  const feeds = await Promise.all(urls.map((u) =>
    fetch(u, { signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.text() : "")).then(parse).catch(() => [])));
  const today = new Date().toISOString().slice(0, 10);
  const ranges = feeds.flat().filter(([, b]) => b > today).sort();
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600"); // ponytail: CDN cache, no KV
  res.status(200).json({ ranges });
}

if (process.argv[1]?.endsWith("availability.js")) {
  const r = parse("BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270715\r\nDTEND;VALUE=DATE:20270721\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART:20270801\r\nDTEND:20270803\r\nEND:VEVENT");
  console.assert(JSON.stringify(r) === '[["2027-07-15","2027-07-21"],["2027-08-01","2027-08-03"]]', r);
  console.log("ok");
}
