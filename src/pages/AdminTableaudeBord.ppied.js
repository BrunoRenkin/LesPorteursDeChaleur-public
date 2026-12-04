// Page /admintableaudebord : tableau de bord du site, réservé aux admins. Toute la logique est dans public/admin-tableau.js.
import { demarrerTableau } from 'public/admin-tableau';

$w.onReady(() => demarrerTableau($w));
