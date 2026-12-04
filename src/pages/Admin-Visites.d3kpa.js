// Page /adminvisites : visites de lecture, réservée aux admins. Toute la logique est dans public/admin-visites.js.
import { demarrerVisites } from 'public/admin-visites';

$w.onReady(() => demarrerVisites($w));
