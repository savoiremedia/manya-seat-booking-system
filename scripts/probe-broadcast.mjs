/* Live probe #4: server broadcasts to a public channel; anon client listens.
   Usage: node --env-file=.env scripts/probe-broadcast.mjs */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const pubKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const topic = "seats-probe";

// anon subscriber
const anon = createClient(url, pubKey);
let got = 0;
const sub = anon
  .channel(topic)
  .on("broadcast", { event: "changed" }, (msg) => {
    got++;
    console.log("anon received:", JSON.stringify(msg.payload).slice(0, 120));
  })
  .subscribe((status) => console.log("anon subscribe:", status));

await new Promise((r) => setTimeout(r, 3000)); // let it join

// service-role sender
const server = createClient(url, secretKey);
const pub = server.channel(topic);
pub.subscribe(async (status) => {
  console.log("server subscribe:", status);
  if (status === "SUBSCRIBED") {
    const res = await pub.send({
      type: "broadcast",
      event: "changed",
      payload: { event_id: "probe-123", at: Date.now() },
    });
    console.log("send result:", res);
  }
});
await new Promise((r) => setTimeout(r, 5000));

console.log(`anon received ${got} broadcast(s)`);
process.exit(0);
