import { Link } from "react-router-dom";

import { deckCopy } from "@/shared/decks";
import { iosPremiumPath } from "@/shared/premium-teaser";

import { useAccount } from "../account-session";
import { api } from "../platform/api";

const shell =
  "flex min-h-dvh flex-col items-center gap-5 bg-gradient-to-b from-tappen-blue-500 to-tappen-blue-700 px-5 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-[max(1rem,var(--safe-top-clear))] text-tappen-blue-100";

const primaryButton =
  "inline-flex min-h-12 w-full items-center justify-center rounded-full bg-tappen-sunset-500 px-6 text-base font-bold text-tappen-blue-900";

function cardLabel(count: number) {
  return count === 1 ? "1 card" : `${count} cards`;
}

export function DeckListScreen() {
  const account = useAccount();
  const list = api.deck.list.useQuery(undefined, { enabled: account.signedIn });

  const atLimit =
    list.data?.deckLimit != null && list.data.decks.length >= list.data.deckLimit;

  return (
    <main className={shell}>
      <h1 className="font-lilita-one text-4xl text-tappen-blue-50">My decks</h1>
      {!account.ready || (account.signedIn && list.isPending) ? (
        <div className="size-10 animate-spin rounded-full border-4 border-tappen-blue-300 border-t-tappen-sunset-400" />
      ) : null}
      {account.ready && !account.signedIn ? (
        <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
          <p className="font-sans text-lg text-tappen-blue-100">Sign in to make your own decks.</p>
          <Link to="/account" className={primaryButton}>
            Sign in
          </Link>
        </div>
      ) : null}
      {list.isError ? (
        <p className="max-w-xs text-center font-sans text-tappen-blue-100">
          Could not load your decks. Check the connection and try again.
        </p>
      ) : null}
      {account.signedIn && list.data ? (
        <div className="flex w-full max-w-md flex-col gap-3">
          {list.data.decks.length === 0 ? (
            <p className="text-center font-sans text-lg text-tappen-blue-100">
              No decks yet. Make a deck for your next night.
            </p>
          ) : (
            list.data.decks.map((deck) => (
              <Link
                key={deck.id}
                to={`/decks/${deck.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl bg-tappen-blue-800 p-4 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate font-sans text-lg font-bold text-tappen-blue-50">{deck.name}</span>
                  <span className="font-sans text-sm text-tappen-blue-300">
                    {cardLabel(deck.cardCount)}
                    {deck.ownSkinName ? `, ${deck.ownSkinName}` : ""}
                  </span>
                </span>
                {deck.nsfw ? (
                  <span className="shrink-0 rounded-full bg-tappen-purple-400 px-2 py-1 font-sans text-xs font-bold text-tappen-blue-900">
                    Adult
                  </span>
                ) : null}
              </Link>
            ))
          )}
          {atLimit ? (
            <div className="flex flex-col items-center gap-3 pt-2 text-center">
              <p className="font-sans text-sm text-tappen-blue-100">{deckCopy.deckLimit}</p>
              <Link to={iosPremiumPath} className={primaryButton}>
                Get Premium
              </Link>
            </div>
          ) : (
            <Link to="/decks/new" className={primaryButton}>
              New deck
            </Link>
          )}
        </div>
      ) : null}
      <Link to="/" className="font-sans text-sm font-semibold text-tappen-blue-200">
        Back
      </Link>
    </main>
  );
}
