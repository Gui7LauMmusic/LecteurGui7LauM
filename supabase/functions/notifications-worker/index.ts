import { createClient } from "npm:@supabase/supabase-js@2";
import { envoyerNotification } from "../_shared/push.ts";

function comparerSecret(a: string, b: string) {
    if (!a || !b || a.length !== b.length) return false;
    let difference = 0;
    for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return difference === 0;
}

Deno.serve(async (request) => {
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    const attendu = Deno.env.get("NOTIFICATIONS_CRON_SECRET") || "";
    const fourni = request.headers.get("x-cron-secret") || "";
    if (!comparerSecret(attendu, fourni)) return new Response("Unauthorized", { status: 401 });

    try {
        const db = createClient(
            Deno.env.get("SUPABASE_URL")!,
            Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );

        const { data: notifications, error } = await db.rpc("claim_due_notifications");
        if (error) throw error;

        const resultats = [];
        for (const notification of notifications || []) {
            try {
                resultats.push({
                    id: notification.id,
                    ...(await envoyerNotification(db, notification))
                });
            } catch (error) {
                await db.from("push_notifications").update({
                    status: "failed",
                    last_error: String(error).slice(0, 500)
                }).eq("id", notification.id);
                resultats.push({ id: notification.id, error: String(error) });
            }
        }

        return Response.json({ processed: resultats.length, results: resultats });
    } catch (error) {
        console.error(error);
        return Response.json({ error: String(error) }, { status: 500 });
    }
});
