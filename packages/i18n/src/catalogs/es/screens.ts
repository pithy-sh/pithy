// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT
//
// LOCALE es — an unreviewed first pass. Not American English by design.

import type { MessageCatalog } from "@pithy-sh/core/src/i18n/catalog";

/**
 * The kit's screens, in Spanish — every string `@pithy-sh/ui-react` renders.
 *
 * The English twin of this catalog is not here and is not in this package: it is baked into each
 * template, because a template is **copied** into the adopter's repository and its own English is the
 * only catalog that survives the copy. That is what makes a project which never composes `i18n` render
 * byte for byte as it did before, with no dependency on this package at all.
 *
 * **The keys are the join, and they are the templates'.** A key here that no template renders is a
 * sentence nobody will ever read; a template key missing here is a Spanish reader meeting English. Both
 * are invisible to `tsc` — a `MessageCatalog` is `Record<string, string>` and every typo satisfies it —
 * so the way to check a change is to read the template beside it.
 *
 * **Two invariants are per-locale and survive translation, so they are checked here rather than only in
 * English.** `auth/sign_in.provider.label` is the provider buttons' accessible name and must **contain**
 * the visible word, which is the brand name and is never translated — voice control matches what a
 * reader can see (WCAG 2.5.3, Label in Name). And nothing a sign-in button says may name a code: the
 * screen offers one way in, the link, and `código` on that screen is a second passwordless path being
 * advertised by a translation. The word appears here only under `auth/otp.*`, which is a different
 * screen and the one place it is right.
 *
 * **Neutral where English is neutral.** English `You're subscribed.` carries no gender and
 * `Estás suscrito.` does, so the Spanish says what the subscription is doing rather than what the
 * reader is. The same argument moves `Welcome.` off `Bienvenido.`.
 */
export const esScreens: MessageCatalog = {
  // ── auth: the sign-in screen ───────────────────────────────────────────────
  "auth/sign_in.title": "Te damos la bienvenida.",
  "auth/sign_in.provider.label": "Continuar con {provider}",
  "auth/sign_in.provider_unconfigured": "{provider} no está configurado aquí. Usa el enlace.",
  "auth/sign_in.provider_silent": "{provider} no respondió. Usa el enlace.",
  "auth/sign_in.provider_unconfigured_alone": "{provider} no está configurado aquí.",
  "auth/sign_in.provider_silent_alone": "{provider} no respondió. Inténtalo de nuevo.",
  // Ni una palabra sobre si la cuenta existe. El servidor manda un solo código para "tienes
  // cuenta y este proveedor no está conectado a ella" y para "no tienes ninguna", así que una frase que
  // eligiera una de las dos devolvería, escrita, el oráculo que el Worker acaba de cerrar en la cabecera.
  "auth/sign_in.refused.title": "{provider} no te ha dejado entrar.",
  "auth/sign_in.refused.primary":
    "{provider} nos da una sola dirección: la principal de tu cuenta. Con esa no has entrado aquí.",
  "auth/sign_in.refused.secondary":
    "Una dirección secundaria no sirve. Al entrar nunca miramos más allá de la principal, y es a propósito.",
  "auth/sign_in.refused.remedy":
    "Entra con tu correo y luego conecta {provider} desde tu perfil. A partir de ahí funciona sea cual sea tu principal.",
  "auth/sign_in.divider": "o",
  "auth/sign_in.gate_refused":
    "La comprobación previa al envío no se ha superado, así que no se ha enviado nada. Inténtalo de nuevo.",
  "auth/sign_in.email.label": "Correo electrónico",
  "auth/sign_in.submit": "Envíame un enlace",
  "auth/sign_in.signup.prompt": "¿Aún no tienes cuenta?",
  "auth/sign_in.signup.answer": "Al entrar se crea una.",
  "auth/sign_in.signup.closed": "Solo cuentas existentes.",
  "auth/sign_in.signup.email_only":
    "Te enviamos un enlace y se crea una. Los botones de arriba solo entran en cuentas que ya existen.",
  "auth/sign_in.sent.title": "Mira tu correo.",
  "auth/sign_in.sent.body": "Si esa dirección puede entrar, el enlace ya va en camino. Caduca pronto.",

  // ── auth: the one-time code screen ─────────────────────────────────────────
  "auth/otp.title": "Introduce el código.",
  "auth/otp.sent.one": "Hemos enviado {count} dígito a {email}.",
  "auth/otp.sent.other": "Hemos enviado {count} dígitos a {email}.",
  "auth/otp.inbox": "tu correo",
  "auth/otp.failed": "Ese código no funcionó. Inténtalo otra vez o pide uno nuevo.",
  "auth/otp.gate_refused":
    "La comprobación previa al envío no se ha superado, así que no se ha enviado un código nuevo. Inténtalo de nuevo.",
  "auth/otp.submit": "Entrar",
  "auth/otp.resend": "Enviar un código nuevo",
  // The native sign-in screen on a phone with no universal link, where email signs in with a code.
  "auth/otp.ask.submit": "Envíame un código",
  "auth/otp.ask.provider_unconfigured": "{provider} no está configurado aquí. Usa un código.",
  "auth/otp.ask.provider_silent": "{provider} no respondió. Usa un código.",
  "auth/otp.ask.signup_email_only":
    "Te enviamos un código y se crea una. Los botones de arriba solo entran en cuentas que ya existen.",

  // ── auth: the magic link's landing screen ──────────────────────────────────
  "auth/callback.title": "Entrando.",
  "auth/callback.body": "Un momento.",

  // ── auth: an account that may not act ───────────────────────────────────────
  "auth/suspended.title": "Tu cuenta está suspendida.",
  "auth/suspended.body": "No puedes iniciar sesión ni usar esta app mientras siga suspendida.",
  "auth/suspended.detail": "Te enviamos el motivo a la dirección de tu cuenta.",
  "auth/suspended.contact": "Si crees que es un error, responde a ese correo.",
  "auth/suspended.guest_body": "No puedes usar esta app mientras siga suspendida.",
  "auth/suspended.guest_reason": "El motivo: {reason}",
  "auth/suspended.guest_until": "Termina el {date}.",
  "auth/suspended.guest_kept": "Tu cuenta sigue en este dispositivo y se abrirá de nuevo cuando termine la suspensión.",
  "auth/suspended.other_title": "Esa cuenta está suspendida.",
  "auth/suspended.other_body": "No puedes iniciar sesión en ella mientras siga suspendida.",
  "auth/suspended.other_detail": "Enviamos el motivo a su dirección.",
  "auth/suspended.other_back": "Volver a la app",
  "auth/suspended.unread": "No pudimos leer tu cuenta, así que todavía no hay nada más que mostrar.",
  "auth/suspended.check": "Comprobar de nuevo",
  "auth/suspended.sign_out": "Cerrar sesión",
  "auth/suspended.sign_out_failed": "No pudimos cerrar tu sesión, así que sigue abierta. Inténtalo de nuevo.",
  "auth/deleted.title": "Tu cuenta está eliminada.",
  "auth/deleted.body": "No puedes iniciar sesión. Sus datos se borran cuando termine el plazo de eliminación.",
  "auth/deleted.detail": "Hasta entonces se puede recuperar. Te enviamos la fecha a la dirección de tu cuenta.",
  "auth/deleted.contact": "Para recuperarla, responde a ese correo antes de esa fecha.",
  "auth/deleted.sign_out": "Cerrar sesión",
  "auth/deleted.sign_out_failed": "No pudimos cerrar tu sesión, así que sigue abierta. Inténtalo de nuevo.",
  // ── auth: an application acting as you ─────────────────────────────────────
  "auth/consent.title": "Una aplicación quiere actuar en tu nombre.",
  "auth/consent.reported": "Se presenta como {name}. Ese nombre lo puso ella, y nadie lo ha comprobado.",
  "auth/consent.unnamed": "No dio ningún nombre.",
  "auth/consent.verified": "Comprobado: se publica en",
  "auth/consent.redirect": "El acceso se enviará a",
  "auth/consent.redirect_note": "Aprueba solo si empezaste esto desde esa aplicación.",
  "auth/consent.can_do": "Si apruebas, podrá:",
  "auth/consent.count.one": "{reachable} de {count} operación en {capability}.",
  "auth/consent.count.other": "{reachable} de {count} operaciones en {capability}.",
  "auth/consent.withheld.one": "{count} más necesita un rol que no tienes.",
  "auth/consent.withheld.other": "{count} más necesitan un rol que no tienes.",
  "auth/consent.nothing": "Tu rol todavía no le permite nada aquí. Gana lo que gane tu rol.",
  "auth/consent.refused_scope": "{scope}: {reason}",
  "auth/consent.not_granted.role": "Solicitado, y no concedido, porque tu rol no lo incluye.",
  "auth/consent.not_granted.unknown": "Solicitado, y no concedido, porque esta aplicación no tiene ese permiso.",
  "auth/consent.bound":
    "Si apruebas, esta aplicación actuará en tu nombre. Nunca podrá hacer más de lo que tu rol permite, y pierde todo lo que tu rol pierda.",
  "auth/consent.approve": "Dejar que actúe en mi nombre",
  "auth/consent.deny": "No permitir",
  "auth/consent.expired": "Esta solicitud ha caducado. Empieza de nuevo desde la aplicación.",
  "auth/consent.effect.writes": "cambia datos",
  "auth/consent.effect.sends": "envía un mensaje",
  "auth/consent.effect.charges": "cobra dinero",
  "auth/consent.effect.deletes": "borra datos",
  "auth/connected.title": "Aplicaciones que actúan en tu nombre",
  "auth/connected.empty": "Ninguna. Nada actúa en tu nombre.",
  "auth/connected.unnamed": "Una aplicación sin nombre",
  "auth/connected.verified": "Publicada en {host}. Eso está comprobado.",
  "auth/connected.approved": "Aprobada el {date}. El acceso va a {redirect}.",
  "auth/connected.revoke": "Revocar",
  "auth/connected.failed": "No pudimos cargar tus aplicaciones.",
  "auth/connected.retry": "Reintentar",
  "organization/suspended.title": "Esta organización está suspendida.",
  "organization/suspended.body": "Nadie puede usarla hasta que se reactive. Tu propia cuenta no se ve afectada.",
  "organization/suspended.contact": "A sus propietarios se les dijo el motivo. Pregunta a uno de ellos.",
  "organization/suspended.home": "Ir al inicio",

  // ── organization: the account chooser ──────────────────────────────────────
  //
  // "Cuenta" rather than "organización" throughout, and it is the same call the English makes in the
  // other direction. The reader is picking between two things they belong to; naming the data model at
  // them is the kind of precision that reads as a form. "Organización" survives where the product's own
  // noun is the subject — an invitation to one, a name on a record — and not here.
  "organization/choose.title": "Elige una cuenta",
  "organization/choose.subtitle": "Perteneces a más de una.",
  "organization/choose.role": "Aquí eres {role}.",
  "organization/choose.empty.title": "Todavía no tienes cuentas",
  "organization/choose.empty.body": "No eres miembro de ninguna cuenta. Pide que alguien te invite.",
  "organization/choose.failed": "No hemos podido cargar tus cuentas.",
  "organization/choose.retry": "Reintentar",

  // ── organization: accepting an invitation ──────────────────────────────────
  "organization/invitation.title": "Únete a {organization}",
  "organization/invitation.invited_by": "{inviter} te invitó como {role}.",
  "organization/invitation.invited": "Te invitaron como {role}.",
  "organization/invitation.expires": "La invitación caduca el {date}.",
  "organization/invitation.as": "Te unirás como {email}.",
  "organization/invitation.accept": "Unirme",
  "organization/invitation.sign_in": "Inicia sesión para aceptar",
  "organization/invitation.invalid.title": "Esta invitación no se puede usar.",
  "organization/invitation.invalid.body":
    "Caducó, ya se usó o se retiró, o se envió a otra dirección. Pide una nueva a quien te invitó.",
  "organization/invitation.failed": "No hemos podido cargar esta invitación.",
  "organization/invitation.join_failed": "No hemos podido terminar de unirte.",
  "organization/invitation.retry": "Reintentar",

  // ── payments: the paywall ──────────────────────────────────────────────────
  "payments/paywall.title": "Ve más lejos.",
  "payments/paywall.body": "Elige lo que necesitas. Puedes cambiar de idea más tarde.",
  "payments/paywall.buy": "Comprar {product}",
  "payments/paywall.in_app": "Disponible en la app.",
  "payments/paywall.holdings": "¿Qué tengo ya?",
  "payments/paywall.empty.title": "Nada a la venta.",
  // The sentence continues into a `<code>pithy.config.ts</code>` the screen renders after it. A file
  // name is not copy, so it is not a placeholder here and no translation may move it.
  "payments/paywall.empty.body": "Este proyecto aún no tiene catálogo. Añade productos en",
  "payments/paywall.done.title": "Todo listo.",
  "payments/paywall.done.body": "Gracias. Tu compra ya está en tu cuenta.",
  "payments/paywall.done.home": "Ir al inicio",
  "payments/paywall.restore": "Restaurar compras",
  "payments/paywall.nothing_to_restore": "La tienda no tiene nada que restaurar para esta cuenta.",
  "payments/paywall.restored_elsewhere": "Tus compras se han restaurado. Ninguna incluye lo que se vende aquí.",
  "payments/paywall.pending": "La tienda aún está procesando esta compra. Aparecerá en tu cuenta cuando se confirme.",

  // ── payments: the pricing screen ───────────────────────────────────────────
  "payments/pricing.title": "Lo que cuesta.",
  "payments/pricing.body": "Los precios son para donde estás. Los impuestos los calcula Paddle, no nosotros.",
  "payments/pricing.anonymous": "Cualquiera puede ver un precio. Comprar necesita cuenta.",
  "payments/pricing.loading": "Buscando tu precio.",
  "payments/pricing.estimated": "Estimado.",
  "payments/pricing.unavailable": "No pudimos obtener un precio. Lo verás al pagar.",
  "payments/pricing.sign_in": "Entra para comprar {product}",
  "payments/pricing.buy": "Comprar {product}",
  "payments/pricing.holdings": "¿Qué tengo ya?",
  "payments/pricing.store_body": "Los precios son los de la tienda, para donde estás.",
  "payments/pricing.at_checkout": "Verás el precio al pagar.",
  "payments/pricing.done": "Gracias. Tu compra ya está en tu cuenta.",
  "payments/pricing.pending": "La tienda aún está procesando esta compra. Aparecerá en tu cuenta cuando se confirme.",
  "payments/pricing.empty.rail":
    "Nada de aquí se vende por el método de pago de esta plataforma. Dale a un producto su SKU en ese método en",
  // `{interval}` is Paddle's own word for the billing period and arrives from their API in English, so
  // it is left where it lands rather than half-translated into a sentence that then disagrees with the
  // figure beside it. An adopter who wants `al mes` says so in `i18n({ messages })`.
  "payments/pricing.every.one": "al {interval}",
  "payments/pricing.every.other": "cada {count} {interval}s",
  "payments/pricing.empty.title": "Aquí no hay precios.",
  // Two halves of one sentence, with `<code>paddle</code>` between them and `<code>pithy.config.ts</code>`
  // after. Both code words are identifiers and neither is translated.
  "payments/pricing.empty.body": "Esta pantalla pone precio a lo que vendes por Paddle. Añade un bloque",
  "payments/pricing.empty.body_end": "a un producto en",

  // ── payments: what the reader already holds ────────────────────────────────
  "payments/subscription.subscribed": "Tu suscripción está activa.",
  "payments/subscription.empty": "Aún nada.",
  "payments/subscription.unreadable": "No pudimos comprobarlo.",
  "payments/subscription.nothing_held": "No tienes nada en esta cuenta.",
  "payments/subscription.loading": "Un momento.",
  "payments/subscription.holding.ended": "Finalizado.",
  "payments/subscription.holding.ended_not_renewing": "Finalizado, y no se renueva.",
  "payments/subscription.holding.kept": "Tuyo para siempre.",
  // The date itself is `Intl`'s, rendered from the reader's formatting locale. This is the sentence
  // around it, which is the only part a catalog can own.
  "payments/subscription.holding.renews": "Se renueva el {date}.",
  "payments/subscription.manage": "Gestionar la facturación",
  "payments/subscription.apple": "Comprado en la App Store",
  "payments/subscription.google": "Comprado en Google Play",
  "payments/subscription.more": "Ver qué más hay",

  // ── payments: buying in the app ────────────────────────────────────────────
  "payments/checkout.in_page": "Este pago se abre dentro de una página web, y la app no puede mostrarla.",
  "payments/store.unavailable": "La tienda no ha respondido. Inténtalo de nuevo en un momento.",
  "payments/store.refused": "La tienda no ha terminado la compra.",
  "payments/store.no_token":
    "Este dispositivo no ha podido guardar lo que marca una compra como tuya, así que no se ha comprado nada.",
  "payments/store.signed_out": "Inicia sesión antes de comprar.",
  "payments/store.no_answer": "La tienda no ha respondido. Si la compra se completa, llegará a tu cuenta sola.",

  // ── consent: the reader's privacy choices ─────────────────────────────
  "consent/settings.title": "Tus opciones de privacidad.",
  "consent/settings.loading": "Un momento.",
  "consent/settings.unreadable": "No pudimos cargar tus opciones.",
  "consent/settings.none": "Aquí nada pide tu consentimiento.",
  "consent/settings.on": "Activado.",
  "consent/settings.off": "Desactivado.",
  "consent/settings.renew": "El aviso ha cambiado. Acepta de nuevo para mantenerlo.",
  "consent/settings.expired": "Ha caducado.",
  "consent/settings.agree": "Aceptar",
  "consent/settings.withdraw": "Retirar",
  "consent/settings.signed_elsewhere": "Necesita tu firma en el documento que cubre.",
  "consent/settings.type_name": "Escribe tu nombre completo para retirarlo por escrito",
  "consent/settings.draw_name": "Firma abajo para retirarlo por escrito",
  "consent/settings.clear": "Borrar",
  "consent/settings.signed_with_provider":
    "Lo firmaste con un servicio de firma electrónica. Retíralo donde lo firmaste.",
  "consent/settings.saved": "Guardado.",

  // ── app: the adopter's own shell and home screen ───────────────────────────
  //
  // Under `app/` rather than a capability name because that is what these are: the router and the home
  // screen are the adopter's files, seeded once and never rewritten. Translating them here is what
  // makes a freshly scaffolded project speak Spanish on its first screen rather than its second.
  "app/loading": "Un momento.",
  "app/not_found.title": "Aquí no hay nada.",
  "app/not_found.body": "Nada responde en {path}.",
  "app/not_found.home": "Ir al inicio",
  "app/home.title": "Ya estás dentro.",
  "app/home.signed_in_as": "Has entrado como {email}.",
  "app/home.someone": "alguien",
  "app/home.sign_out": "Salir",
  "app/home.sign_out_failed": "No pudimos cerrar tu sesión, así que sigue abierta. Inténtalo de nuevo.",
  "app/home.bare.title": "Funciona.",
  "app/home.bare.body": "El worker dice: {status}.",
  "app/home.bare.checking": "comprobando",
  "app/home.bare.unknown": "desconocido",
  "app/home.bare.unreachable": "inaccesible",
  "app/locale.reload_required": "Reinicia la app para terminar de cambiar el idioma.",

  // ── client: the failures a browser mints for itself, never sent by a Worker ─
  //
  // `client/*` is the one domain with no capability behind it, and that is deliberate: these are the
  // codes an SDK writes when the request never reached a Worker at all — offline, a proxy's HTML page,
  // no browser to redirect. They are also the failures a reader meets most, which is why leaving them
  // untranslated made the whole feature read as half-finished: a Spanish sign-in page answering an
  // offline phone in English is the first thing anybody would notice.
  //
  // **`@pithy-sh/auth` and `@pithy-sh/payments` mint the same two codes with different English** — "the
  // server" against "the store" — and one key holds one string. The Spanish is written to be true of
  // both rather than picking a side; the noun each English sentence names is not information the
  // reader needed, and inventing `auth/client_unreachable` to keep it would put the same failure under
  // two codes for the sake of one word.
  "client/unreachable": "No hemos podido conectar.",
  "client/unreadable": "La respuesta no se ha podido leer.",
  "client/cross_origin": "Esa petición habría salido de este sitio, así que no se ha enviado.",
  "client/no_browser": "No hay ningún navegador al que enviarte para pagar.",
  "client/attestation_unavailable": "Este dispositivo no ha podido demostrar que ejecuta la aplicación.",
};
