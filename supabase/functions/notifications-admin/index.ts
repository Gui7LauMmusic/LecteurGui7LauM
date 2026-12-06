import { createClient } from "npm:@supabase/supabase-js@2";
import { envoyerNotification } from "../_shared/push.ts";

const SITE_ORIGIN = Deno.env.get("SITE_ORIGIN") || "https://gui7laummusic.github.io";
const SITE_BASE_URL = Deno.env.get("SITE_BASE_URL") || "https://gui7laummusic.github.io/LecteurGui7LauM/";
const corsHeaders = {
    "Access-Control-Allow-Origin": SITE_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-admin-token",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin"
};

function reponse(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
}

function comparerSecret(a: string, b: string) {
    if (!a || !b || a.length !== b.length) return false;
    let difference = 0;
    for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return difference === 0;
}

Deno.serve(async (request) => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (request.method !== "POST") return reponse({ error: "Méthode non autorisée." }, 405);
    if (request.headers.get("origin") !== SITE_ORIGIN) return reponse({ error: "Origine non autorisée." }, 403);

    const attendu = Deno.env.get("NOTIFICATIONS_ADMIN_TOKEN") || "";
    const fourni = request.headers.get("x-admin-token") || "";
    if (!comparerSecret(attendu, fourni)) return reponse({ error: "Clé d'administration incorrecte." }, 401);

    try {
        const db = createClient(
            Deno.env.get("SUPABASE_URL")!,
            Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
        );
        const { action, type, title, body, target_url, scheduled_at, id } = await request.json();

        if (action === "list") {
            const { data, error } = await db
                .from("push_notifications")
                .select("id, type, title, body, target_url, scheduled_at, status, sent_at, recipient_count, last_error, created_at")
                .order("created_at", { ascending: false })
                .limit(40);
            if (error) throw error;
            return reponse({ notifications: data || [] });
        }

        if (action === "cancel") {
            const { data, error } = await db
                .from("push_notifications")
                .update({ status: "cancelled" })
                .eq("id", id)
                .eq("status", "pending")
                .select("id")
                .maybeSingle();
            if (error) throw error;
            if (!data) return reponse({ error: "Cette notification n'est plus en attente ou n'existe pas." }, 409);
            return reponse({ ok: true });
        }

        if (action !== "create") return reponse({ error: "Action inconnue." }, 400);
        if (!["manual", "update", "release"].includes(type)) return reponse({ error: "Type de notification invalide." }, 400);
        if (typeof title !== "string" || !title.trim() || title.length > 80 ||
            typeof body !== "string" || !body.trim() || body.length > 220) {
            return reponse({ error: "Le titre (80 caractères maximum) et le message (220 caractères maximum) sont obligatoires." }, 400);
        }

        const date = new Date(scheduled_at);
        if (Number.isNaN(date.getTime())) return reponse({ error: "Date d'envoi invalide." }, 400);

        const destination = new URL(target_url || "index.html", SITE_BASE_URL);
        const base = new URL(SITE_BASE_URL);
        if (destination.origin !== base.origin || !destination.pathname.startsWith(base.pathname)) {
            return reponse({ error: "Le lien doit rester dans le lecteur Gui7LauM." }, 400);
        }

        const { data: notification, error } = await db
            .from("push_notifications")
            .insert({
                type,
                title: title.trim(),
                body: body.trim(),
                target_url: destination.href,
                scheduled_at: date.toISOString(),
                status: "pending"
            })
            .select()
            .single();

        if (error) throw error;

        // Pour un envoi immédiat, on déclenche le traitement sans attendre le prochain passage du cron.
        if (date.getTime() <= Date.now() + 5000) {
            const { data: priseEnCharge, error: priseErreur } = await db
                .from("push_notifications")
                .update({ status: "processing" })
                .eq("id", notification.id)
                .eq("status", "pending")
                .select()
                .maybeSingle();

            if (priseErreur) throw priseErreur;
            if (priseEnCharge) {
                try {
                    const resultat = await envoyerNotification(db, priseEnCharge);
                    return reponse({ ok: true, immediate: true, result: resultat });
                } catch (error) {
                    await db.from("push_notifications").update({
                        status: "failed",
                        last_error: String(error).slice(0, 500)
                    }).eq("id", notification.id);
                    throw error;
                }
            }
        }

        return reponse({ ok: true, notification });
    } catch (error) {
        console.error(error);
        return reponse({ error: String(error).slice(0, 500) }, 500);
    }
});
