import { createClient } from "npm:@supabase/supabase-js@2";
import { exportApplicationServerKey, importVapidKeys } from "jsr:@negrel/webpush@0.5.0";

const SITE_ORIGIN = Deno.env.get("SITE_ORIGIN") || "https://gui7laummusic.github.io";
const corsHeaders = {
    "Access-Control-Allow-Origin": SITE_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin"
};

function reponse(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
}

Deno.serve(async (request) => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (!["GET", "POST"].includes(request.method)) return reponse({ error: "Méthode non autorisée." }, 405);
    if (request.headers.get("origin") !== SITE_ORIGIN) return reponse({ error: "Origine non autorisée." }, 403);

    try {
        if (request.method === "GET") {
            const json = Deno.env.get("VAPID_KEYS");
            if (!json) return reponse({ error: "Notifications pas encore configurées." }, 503);
            const cles = await importVapidKeys(JSON.parse(json));
            const applicationServerKey = await exportApplicationServerKey(cles);
            return reponse({ applicationServerKey });
        }

        const { action, subscription, endpoint } = await request.json();
        const db = createClient(
            Deno.env.get("SUPABASE_URL")!,
            Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );

        if (action === "subscribe") {
            if (!subscription?.endpoint || !subscription?.keys?.auth ||
                !subscription?.keys?.p256dh || subscription.endpoint.length > 2048) {
                return reponse({ error: "Abonnement push invalide." }, 400);
            }

            const host = new URL(subscription.endpoint).hostname.toLowerCase();
            const fournisseursAutorises = [
                "fcm.googleapis.com",
                "push.services.mozilla.com",
                "push.apple.com",
                "notify.windows.com",
                "push.samsung.com",
                "push.opera.com"
            ];
            const fournisseurAutorise = fournisseursAutorises.some(domaine =>
                host === domaine || host.endsWith(`.${domaine}`)
            );
            if (new URL(subscription.endpoint).protocol !== "https:" || !fournisseurAutorise) {
                return reponse({ error: "Fournisseur de notifications non reconnu." }, 400);
            }

            const { error } = await db.from("push_subscriptions").upsert({
                endpoint: subscription.endpoint,
                subscription,
                updated_at: new Date().toISOString()
            }, { onConflict: "endpoint" });

            if (error) throw error;
            return reponse({ ok: true });
        }

        if (action === "unsubscribe") {
            if (!endpoint || !endpoint.startsWith("https://")) {
                return reponse({ error: "Adresse d'abonnement invalide." }, 400);
            }
            const { error } = await db.from("push_subscriptions").delete().eq("endpoint", endpoint);
            if (error) throw error;
            return reponse({ ok: true });
        }

        return reponse({ error: "Action inconnue." }, 400);
    } catch (error) {
        console.error(error);
        return reponse({ error: "Erreur lors de l'enregistrement de l'abonnement." }, 500);
    }
});
