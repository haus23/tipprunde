import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

// Route files mirror the URL tree: routes/public/* serves the root, routes/
// manager/* serves /manager. An underscore prefix marks a file that is not a
// page of its own — layouts, catch-alls, private components, and the endpoint
// routes in routes/_resources.
//
// Within each block: index first, then the dynamic section, then the static
// pages alphabetically, then the catch-all.

/**
 * Every championship-scoped public view, mounted **twice** — for the running
 * championship under /turnier, and per published championship under
 * /turnier/:slug. Same files both times, same shape: the season chrome
 * around everything, the Tabelle/Verlauf/Regelwerk rahmen around those three.
 * The championship's own page *is* its table, with the Stadionsenf beside it
 * — see docs/decisions/14-turnier-tabelle-stadionsenf.md.
 *
 * Only the `id` differs, which is what lets React Router mount one module at
 * two places. The views read the championship from `viewedChampionshipContext`
 * and never learn which branch rendered them, so a new public feature is
 * written once and appears in both.
 *
 * See docs/decisions/05-championship-scope.md and
 * docs/decisions/11-turnier-routing-homepage.md.
 */
const championshipTree = (id: string) => [
  layout("routes/public/_championship-chrome.tsx", { id: `${id}-chrome` }, [
    layout("routes/public/_overview-nav.tsx", { id: `${id}-overview` }, [
      index("routes/public/championship/index.tsx", { id: `${id}-index` }),
      route("zusatzfragen", "routes/public/championship/zusatzfragen/index.tsx", {
        id: `${id}-zusatzfragen`,
      }),
      route("regelwerk", "routes/public/championship/regelwerk.tsx", { id: `${id}-regelwerk` }),
      // Redirect only: the table moved to the index, old links keep working.
      route("tabelle", "routes/public/championship/tabelle.tsx", { id: `${id}-tabelle` }),
      // :playerSlug only picks the highlighted line — see docs/decisions/06-verlauf-bump-chart.md.
      route("verlauf/:playerSlug?", "routes/public/championship/verlauf/index.tsx", {
        id: `${id}-verlauf`,
      }),
    ]),
    ...championshipViews(id),
  ]),
];

const championshipViews = (id: string) => [
  route("spiele", "routes/public/championship/spiele/index.tsx", { id: `${id}-spiele` }),
  route("spiele/:nr", "routes/public/championship/spiele/detail.tsx", { id: `${id}-match` }),
  // :playerSlug, not :slug — under /turnier/:slug the parent already owns
  // `slug`, and an unmatched optional child param does not shadow it.
  route("tipps/:playerSlug?", "routes/public/championship/tipps/index.tsx", {
    id: `${id}-tipps`,
  }),
];

export default [
  layout("routes/public/_layout.tsx", [
    // The site's own homepage — not a championship view: modules from the
    // running championship plus the latest from the Nachspielzeit.
    index("routes/public/index.tsx"),
    // Archiv spans all championships — list + Ewige Tabelle, outside any
    // championship scope. The championships themselves live under /turnier.
    route("archiv", "routes/public/archiv/index.tsx"),
    // One player across all championships, linked from the Ewige Tabelle.
    route("archiv/spieler/:slug", "routes/public/archiv/spieler.tsx"),
    route("nachspielzeit", "routes/public/nachspielzeit/index.tsx"),
    route("nachspielzeit/:slug", "routes/public/nachspielzeit/detail.tsx"),
    route("login", "routes/public/login.tsx"),
    // The logged-in player's own account and devices; redirects to /login
    // without one.
    route("konto", "routes/public/konto.tsx"),
    // The running championship. Same tree as /turnier/:slug below — see
    // docs/decisions/11-turnier-routing-homepage.md.
    route("turnier", "routes/public/_championship-layout.tsx", championshipTree("current")),
    // Any published championship by slug, the running one included: a
    // championship's URL is stable from the moment it is published.
    route("turnier/:slug", "routes/public/turnier/_layout.tsx", championshipTree("slug")),
    // Unmatched URLs render the 404 inside the public shell. Static siblings
    // (/manager, /logout, …) outrank the splat, so they are unaffected.
    route("*", "routes/public/_not-found.tsx"),
  ]),

  route("manager", "routes/manager/_layout.tsx", [
    // Pathless — carries the ErrorBoundary for the manager's own pages so an
    // error keeps the shell. The championship subtree and the catch-all below
    // bring their own; the endpoint has no UI to preserve.
    layout("routes/manager/_error-boundary.tsx", [
      index("routes/manager/index.tsx"),
      // Admin-only, see import.tsx's own gate. Championship-agnostic — the
      // page itself picks which open championship an import lands in.
      route("import", "routes/manager/import.tsx"),
      route("ligen", "routes/manager/ligen.tsx"),
      route("regelwerke", "routes/manager/regelwerke.tsx"),
      // Admin-only, see sicherheit.tsx's own gate.
      route("sicherheit", "routes/manager/sicherheit.tsx"),
      route("spieler", "routes/manager/spieler.tsx"),
      route("start", "routes/manager/start.tsx"),
      route("teams", "routes/manager/teams.tsx"),
      route("turniere", "routes/manager/turniere.tsx"),
    ]),
    route(":slug", "routes/manager/championship/_layout.tsx", [
      index("routes/manager/championship/index.tsx"),
      route("ergebnisse/:nr?", "routes/manager/championship/ergebnisse.tsx"),
      route("spiele/:nr?", "routes/manager/championship/spiele.tsx"),
      route("tipps/:playerSlug?", "routes/manager/championship/tipps.tsx"),
      route("zusatzfragen", "routes/manager/championship/zusatzfragen.tsx"),
    ]),
    route("shell", "routes/_resources/manager-shell.tsx"),
    // Outranks the public splat, so /manager typos keep the manager shell.
    route("*", "routes/manager/_not-found.tsx"),
  ]),

  // Endpoints: no UI, targeted by forms and fetchers. `logout` and
  // `color-scheme` are shared by both shells — logout must stay reachable for
  // plain players, who never get past the manager's role gate.
  route("chat", "routes/_resources/chat.tsx"),
  route("color-scheme", "routes/_resources/color-scheme.tsx"),
  route("logout", "routes/_resources/logout.tsx"),
  route("matchday-tips/:userId", "routes/_resources/matchday-tips.tsx"),
] satisfies RouteConfig;
