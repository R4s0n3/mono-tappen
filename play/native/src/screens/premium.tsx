import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { PremiumTeaser, usePremiumTeaserSession } from "@/app/_components/premium-teaser";
import { accountOfferVisible, premiumTeaserCopy, premiumTeaserMessage } from "@/shared/premium-teaser";

import { api } from "../platform/api";
import { premiumAppAccountToken } from "../platform/auth";
import {
  currentPremiumEntitlements,
  finishPremiumTransaction,
  loadPremiumProduct,
  premiumPurchaseAvailable,
  purchasePremium,
} from "../platform/purchases";

export function PremiumPanel() {
  const [params] = useSearchParams();
  const teasers = usePremiumTeaserSession();
  const entitlement = api.account.entitlement.useQuery();
  const me = api.account.me.useQuery();
  const utils = api.useUtils();
  const purchase = api.account.purchasePremium.useMutation();
  const restore = api.account.restorePremium.useMutation();
  const reconcile = api.account.reconcilePremium.useMutation();
  const [price, setPrice] = useState<string | null>(null);
  const [priceAttempt, setPriceAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const onPhone = premiumPurchaseAvailable();
  const premium = entitlement.isSuccess ? entitlement.data.premium : null;
  const confirmedWithoutPremium = premium === false;

  useEffect(() => {
    if (!onPhone || !confirmedWithoutPremium) return;
    let cancelled = false;
    void loadPremiumProduct()
      .then((product) => {
        if (!cancelled) {
          setPrice(product.displayPrice);
          setError(null);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setPrice(null);
          setError(caught instanceof Error ? caught.message : "Premium is not available from the App Store.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [onPhone, confirmedWithoutPremium, priceAttempt]);

  async function finishClaimed(transactionIds: string[]): Promise<void> {
    for (const transactionId of transactionIds) {
      await finishPremiumTransaction(transactionId);
    }
  }

  async function buy(): Promise<void> {
    if (!me.data?.id) return;
    setBusy(true);
    setError(null);
    try {
      const appAccountToken = await premiumAppAccountToken(me.data.id);
      const result = await purchasePremium(appAccountToken);
      if (result.cancelled || !result.signedTransaction) return;
      const claimed = await purchase.mutateAsync({ signedTransaction: result.signedTransaction });
      await finishClaimed(claimed.transactionIds);
      if (claimed.outcome === "revoked") setError("This purchase was refunded.");
      await utils.account.entitlement.invalidate();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not complete the purchase.");
    } finally {
      setBusy(false);
    }
  }

  async function restorePurchases(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const signedTransactions = await currentPremiumEntitlements(true);
      if (signedTransactions.length === 0) {
        const refreshed = await reconcile.mutateAsync();
        if (refreshed.outcome !== "revoked") setError("No Premium purchase was found for this Apple ID.");
        await utils.account.entitlement.invalidate();
        return;
      }
      const claimed = await restore.mutateAsync({ signedTransactions: signedTransactions.slice(0, 8) });
      await finishClaimed(claimed.transactionIds);
      if (claimed.outcome === "revoked") setError("This purchase was refunded.");
      await utils.account.entitlement.invalidate();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not restore purchases.");
    } finally {
      setBusy(false);
    }
  }

  if (entitlement.isPending || !teasers.ready) return null;

  if (entitlement.isSuccess && entitlement.data.premium) {
    return <p className="font-sans text-base text-tappen-blue-100">Tappen Premium is on this account.</p>;
  }

  const showOffer = accountOfferVisible({
    premium,
    dismissed: teasers.dismissed,
    asked: params.get("premium") === "open",
    closed,
  });
  const actionLabel = price ? `Get Premium · ${price}` : "Get Premium";
  if (!showOffer && !onPhone && !entitlement.isError) return null;

  return (
    <div className="flex w-full flex-col gap-3">
      {showOffer ? (
        <PremiumTeaser
          spot="account"
          message={premiumTeaserMessage("account", entitlement.isSuccess && entitlement.data.ownsPremiumSkin)}
          actionLabel={actionLabel}
          onAction={onPhone ? buy : undefined}
          disabled={!onPhone || busy || !price}
          onDismiss={() => {
            teasers.dismiss("account");
            setClosed(true);
          }}
        />
      ) : null}
      {showOffer && !onPhone ? (
        <p className="font-sans text-sm leading-6 text-tappen-blue-200">Premium purchase runs on the iPhone app.</p>
      ) : null}
      {onPhone && showOffer && !price && error ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => setPriceAttempt((attempt) => attempt + 1)}
          className="inline-flex min-h-11 items-center justify-center font-sans text-sm font-semibold text-tappen-blue-200"
        >
          Try again
        </button>
      ) : null}
      {entitlement.isError ? (
        <div className="flex flex-col items-center gap-2">
          <p className="font-sans text-sm leading-6 text-tappen-blue-200">{premiumTeaserCopy.statusUnknown}</p>
          <button
            type="button"
            disabled={entitlement.isFetching}
            onClick={() => void entitlement.refetch()}
            className="inline-flex min-h-11 items-center justify-center font-sans text-sm font-semibold text-tappen-blue-200"
          >
            Try again
          </button>
        </div>
      ) : null}
      {onPhone ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void restorePurchases()}
          className="inline-flex min-h-11 items-center justify-center font-sans text-sm font-semibold text-tappen-blue-200"
        >
          Restore purchases
        </button>
      ) : null}
      {error ? <p className="font-sans text-sm text-tappen-sunset-300">{error}</p> : null}
    </div>
  );
}
