import { ApplicationServer, importVapidKeys, PushMessageError, Urgency } from "jsr:@negrel/webpush@0.5.0";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export async function envoyerNotification(db: SupabaseClient, notification: Record<string, any>) {
    const vapidKeysJson = Deno.env.get("VAPID_KEYS");
    const contactInformation = Deno.env.get("VAPID_SUBJECT");

    if (!vapidKeysJson || !contactInformation) {
        throw new Error("Les clés VAPID ou le contact VAPID ne sont pas configurés dans Supabase.");
    }

    const vapidKeys = await importVapidKeys(JSON.parse(vapidKeysJson));
    const { data: abonnements, error } = await db
        .from("push_subscriptions")
        .select("id, subscription");

    if (error) throw error;

    let envoyees = 0;
    let supprimees = 0;
    const erreurs: string[] = [];

    for (const abonnement of abonnements || []) {
        try {
            const hote = new URL(abonnement.subscription.endpoint).hostname.toLowerCase();
            const domainesAutorises = [
                "fcm.googleapis.com",
                "push.services.mozilla.com",
                "push.apple.com",
                "notify.windows.com",
                "push.samsung.com",
                "push.opera.com"
            ];
            if (!domainesAutorises.some(domaine =>
                hote === domaine || hote.endsWith(`.${domaine}`)
            )) {
                throw new Error("Fournisseur push non autorisé.");
            }

            const serveur = await ApplicationServer.new({
                contactInformation,
                vapidKeys
            });

            const push = serveur.subscribe(abonnement.subscription);
            await push.pushTextMessage(JSON.stringify({
                title: notification.title,
                body: notification.body,
                url: notification.target_url,
                tag: `gui7laum-${notification.id}`
            }), {
                urgency: Urgency.High,
                ttl: 60 * 60 * 24
            });

            envoyees++;
        } catch (erreur) {
            if (erreur instanceof PushMessageError &&
                (erreur.response.status === 404 || erreur.response.status === 410)) {
                await db.from("push_subscriptions").delete().eq("id", abonnement.id);
                supprimees++;
            } else {
                erreurs.push(String(erreur).slice(0, 250));
            }
        }
    }

    const { error: majErreur } = await db
        .from("push_notifications")
        .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            recipient_count: envoyees,
            last_error: erreurs.length
                ? `${erreurs.length} échec(s) ; ${supprimees} abonnement(s) expiré(s) supprimé(s). ${erreurs.slice(0, 3).join(" | ")}`
                : (supprimees ? `${supprimees} abonnement(s) expiré(s) supprimé(s).` : null)
        })
        .eq("id", notification.id);

    if (majErreur) throw majErreur;

    return { envoyees, supprimees, echecs: erreurs.length };
}
