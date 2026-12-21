import { MainButton } from "../components/MainButton";
import { ProblemAlert } from "../components/ProblemAlert";
import { SignOutLink } from "./SignOutLink";

interface PendingScreenProps {
  email: string | null;
  checking: boolean;
  error: unknown;
  onCheckAgain: () => void;
}

// A signed-in person with no Role yet (ADR 0026). `api` refuses them everything but
// GET /api/me, so this screen is all the app shows. No polling: approval is a person
// running a command, so it can take days, and the person checks when they want to.
export function PendingScreen({
  email,
  checking,
  error,
  onCheckAgain,
}: PendingScreenProps) {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">Waiting for approval</h1>
      {/* Which Google account was used, in case it was the wrong one. Left out when the
          provider never sent an address. */}
      {email !== null && (
        <p className="text-base text-muted">Signed in as {email}</p>
      )}
      <p className="text-base">
        You are signed in. The owner has to approve your account before you can
        use the app.
      </p>
      {error !== null && <ProblemAlert error={error} />}
      <MainButton isDisabled={checking} onPress={onCheckAgain}>
        {checking ? "Checking..." : "Check again"}
      </MainButton>
      <SignOutLink />
    </main>
  );
}
