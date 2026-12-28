import type { Mail } from "#/lib/mail.server.ts";

/**
 * The login code as a mail.
 *
 * Hand-rolled HTML on purpose. Mail clients are stuck two decades behind the
 * browser: layout goes through tables, styles have to be inline, and anything
 * modern (flex, grid, custom properties) is unreliable. So the colors below
 * are copied from the plain theme (packages/theme/src/theme.css) and kept in
 * sync by hand, square corners included.
 */

const SURFACE = "#ffffff";
const RAISED = "#f5f5f5";
const EDGE = "#000000"; // border-strong
const RULE = "#8a8a8a"; // border-subtle
const TEXT = "#000000";
const TEXT_SUBTLE = "#404040";

const DARK_SURFACE = "#121212";
const DARK_RAISED = "#1e1e1e";
const DARK_EDGE = "#e0e0e0";
const DARK_RULE = "#6e6e6e";
const DARK_TEXT = "#ffffff";
const DARK_TEXT_SUBTLE = "#c4c4c4";

/**
 * Absolute, because mail has no relative paths. Deliberately the apex and not
 * `next.` — the file is mirrored in `apps/web/public/img`, so this same URL
 * keeps working once the domain moves here and `next.` goes away. Until then
 * it is served by the legacy stack, where it has to be uploaded by hand.
 *
 * A downscale of `logo-with-bg.png` (3160x2610, 276 KB — absurd for a 40px
 * mark) to 120x99 at 3.9 KB, greyscale+alpha since the artwork has no colour.
 * The white-background variant on purpose: `logo.png` is black on transparent
 * and would vanish against a dark client background. Its white tile is a
 * rounded rectangle with transparent corners, so the img needs no radius of
 * its own — one would clip the tile's own corners a second time. The two
 * source images live outside the repo, in `haus23/resources/` beside it.
 */
const LOGO_URL = "https://runde.tips/img/logo-email.png";

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO_STACK = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function minutes(seconds: number): string {
  const m = Math.round(seconds / 60);
  return m === 1 ? "eine Minute" : `${m} Minuten`;
}

export function loginCodeMail(code: string, expiresIn: number): Omit<Mail, "to"> {
  const validity = `Der Code gilt ${minutes(expiresIn)}.`;

  // Shown in the inbox preview line, then hidden in the body itself. Without
  // one, clients pull the first visible text and the preview reads "runde.tips".
  // The code is not in it: the subject right above already starts with it.
  const preheader = `Gib ihn im Anmelde-Fenster ein. ${validity}`;

  const html = `<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <meta name="supported-color-schemes" content="light dark" />
    <title>Dein Anmelde-Code</title>
    <style>
      /* Outlook on Windows draws with the Word engine, which puts its own
         spacing around table cells and scales images crudely. */
      table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
      img { -ms-interpolation-mode: bicubic; }

      /* Only Apple Mail, iOS and Outlook.com honour this — Gmail ignores it
         entirely, so the inline light styles have to stand on their own. */
      @media (prefers-color-scheme: dark) {
        .page { background-color: ${DARK_SURFACE} !important; }
        .card { background-color: ${DARK_RAISED} !important; border-color: ${DARK_EDGE} !important; }
        .wordmark, .heading, .code { color: ${DARK_TEXT} !important; }
        .prose { color: ${DARK_TEXT_SUBTLE} !important; }
        .rule { border-color: ${DARK_RULE} !important; }
        .codebox { background-color: ${DARK_SURFACE} !important; border-color: ${DARK_EDGE} !important; }
      }
    </style>
    <!--[if mso]>
    <style>
      * { font-family: Arial, Helvetica, sans-serif !important; }
      .code { font-family: Consolas, 'Courier New', monospace !important; }
    </style>
    <![endif]-->
  </head>
  <body class="page" style="margin:0; padding:0; width:100%; background-color:${SURFACE};">
    <div style="display:none; max-height:0; overflow:hidden; opacity:0; mso-hide:all;">${preheader}</div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="page" style="background-color:${SURFACE};">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <!--[if mso]>
          <table role="presentation" width="440" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td>
          <![endif]-->

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:440px;">
            <tr>
              <td style="padding-bottom:20px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <!-- alt is empty on purpose: the wordmark right next to it already
                         carries the name, so a blocked image must not repeat it. -->
                    <td valign="middle" style="padding-right:10px; line-height:0; font-size:0;">
                      <img src="${LOGO_URL}" width="40" height="33" alt="" style="display:block; width:40px; height:33px; border:0;" />
                    </td>
                    <td valign="middle" style="font-family:${FONT_STACK}; font-size:15px; font-weight:600; letter-spacing:-0.01em;">
                      <span class="wordmark" style="color:${TEXT};">runde.tips</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td class="card" style="background-color:${RAISED}; border:1px solid ${EDGE}; padding:28px 28px 24px 28px;">

                <p class="heading" style="margin:0 0 6px 0; font-family:${FONT_STACK}; font-size:17px; font-weight:600; color:${TEXT};">
                  Dein Anmelde-Code
                </p>
                <p class="prose" style="margin:0 0 20px 0; font-family:${FONT_STACK}; font-size:14px; line-height:1.5; color:${TEXT_SUBTLE};">
                  Gib diesen Code im Anmelde-Fenster ein, um dich anzumelden.
                </p>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td class="codebox" align="center" style="background-color:${SURFACE}; border:1px solid ${EDGE}; padding:16px 12px;">
                      <span class="code" style="font-family:${MONO_STACK}; font-size:30px; font-weight:600; letter-spacing:0.22em; color:${TEXT};">${code}</span>
                    </td>
                  </tr>
                </table>

                <p class="prose" style="margin:16px 0; font-family:${FONT_STACK}; font-size:13px; line-height:1.5; color:${TEXT_SUBTLE};">
                  ${validity}
                </p>

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td class="rule" style="border-top:1px solid ${RULE}; font-size:0; line-height:0; height:1px; padding:0;">&nbsp;</td>
                  </tr>
                </table>

                <p class="prose" style="margin:16px 0 0 0; font-family:${FONT_STACK}; font-size:13px; line-height:1.5; color:${TEXT_SUBTLE};">
                  Du wolltest dich gar nicht anmelden? Dann ignoriere diese Mail einfach — ohne den
                  Code passiert nichts.
                </p>

              </td>
            </tr>

            <tr>
              <td class="prose" style="padding:16px 4px 0 4px; font-family:${FONT_STACK}; font-size:12px; line-height:1.5; color:${TEXT_SUBTLE};">
                Haus23 Tipprunde
              </td>
            </tr>
          </table>

          <!--[if mso]>
          </td></tr></table>
          <![endif]-->
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    "Dein Anmelde-Code für runde.tips",
    "",
    code,
    "",
    validity,
    "",
    "Du wolltest dich gar nicht anmelden? Dann ignoriere diese Mail einfach —",
    "ohne den Code passiert nichts.",
    "",
    "Haus23 Tipprunde",
  ].join("\n");

  // The code comes first, so the notification alone is enough to log in. That
  // shows it on a locked screen too; accepted, it is short-lived.
  return { subject: `${code} ist dein Anmelde-Code für runde.tips`, html, text };
}
