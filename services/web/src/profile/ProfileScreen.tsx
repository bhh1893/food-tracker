import { Link } from "react-router";

import { useMe } from "../auth/me";
import { SignOutLink } from "../auth/SignOutLink";
import { CATALOGS } from "../catalog/catalogs";
import { blockClass } from "../components/tones";
import { Panel } from "../shell/Panel";
import { avatarLetter, present } from "./identity";
import { RestaurantDaySetting } from "./RestaurantDaySetting";

// Profile's menu hub, P1 (ADR 0031): who is signed in at the top, then the Catalogs
// (ADR 0032), then Settings (ADR 0032), Sign out at the bottom.
export function ProfileScreen() {
  // A cache hit, not a request: App loaded /api/me before any route rendered.
  const me = useMe();
  const name = present(me.data?.name ?? null);
  const email = present(me.data?.email ?? null);
  const letter = avatarLetter(name, email);

  return (
    <main>
      <Panel title="Profile">
        <section aria-label="Signed in as" className="flex items-center gap-4">
          {/* Decorative: the name and email beside it say the same thing in words. */}
          <div
            aria-hidden="true"
            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-card font-display text-2xl font-semibold text-action"
          >
            {letter ?? (
              // The same person glyph as the Profile tab.
              <svg
                viewBox="0 0 24 24"
                className="size-8"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0 1 16 0" />
              </svg>
            )}
          </div>
          {/* A missing value is left out, never shown as a blank line. A long one wraps,
              even with no space to break at, so the whole email can be read. */}
          <div className="flex min-w-0 flex-col wrap-anywhere">
            {name !== null && (
              <p className="font-display text-lg font-semibold">{name}</p>
            )}
            {email !== null && <p>{email}</p>}
          </div>
        </section>
      </Panel>
      <div className="mx-auto flex max-w-md flex-col gap-8 p-4">
        {/* "Catalogs", the glossary's word for what logging builds (ADR 0032). */}
        <nav aria-labelledby="catalogs-heading" className="flex flex-col gap-2">
          <h2
            id="catalogs-heading"
            className="font-display text-xl font-semibold"
          >
            Catalogs
          </h2>
          <ul className="flex flex-col gap-3">
            {CATALOGS.map((catalog) => (
              <li key={catalog.key}>
                <Link
                  to={catalog.page}
                  className={`flex items-center justify-between font-display text-lg font-semibold active:brightness-95 ${blockClass.profile}`}
                >
                  {catalog.plural}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m9 5 7 7-7 7" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <section
          aria-labelledby="settings-heading"
          className="flex flex-col gap-2"
        >
          <h2
            id="settings-heading"
            className="font-display text-xl font-semibold"
          >
            Settings
          </h2>
          {me.data && (
            <RestaurantDaySetting
              // Remounted when the saved value changes, so the field follows it.
              key={me.data.restaurant_day_kcal}
              saved={me.data.restaurant_day_kcal}
            />
          )}
        </section>

        <SignOutLink className="self-center py-2 font-display text-lg font-semibold text-danger" />
      </div>
    </main>
  );
}
