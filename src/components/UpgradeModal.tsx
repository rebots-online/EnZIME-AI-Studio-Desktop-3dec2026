import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { sanitizeExternalHttpsUrl } from '../lib/revenuecat';

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const UpgradeModal: React.FC = () => {
  const {
    upgradeModalOpen,
    upgradeModalReason,
    closeUpgradeModal,
    billingConfig,
    billingPackages,
    hasDashboardPaywall,
    billingLoading,
    billingError,
    refreshBillingOfferings,
    purchaseBillingPackage,
    launchNativePaywall,
    trackPaywallViewed,
    restorePurchases,
    refreshGraceLeaseOnline,
    entitlement,
    richTasteTestUsed,
    isProActive,
    isGraceExpired,
  } = useEnzime();

  const [selectedPkgId, setSelectedPkgId] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [useNativePaywallView, setUseNativePaywallView] = useState(false);
  const nativePaywallContainerRef = useRef<HTMLDivElement>(null);
  const impressionTrackedRef = useRef(false);

  useEffect(() => {
    if (!upgradeModalOpen) {
      impressionTrackedRef.current = false;
      setUseNativePaywallView(false);
      return;
    }

    setLocalError(null);
    if (entitlement.appUserId.includes('@') && !customerEmail) {
      setCustomerEmail(entitlement.appUserId);
    }

    if (billingConfig?.webBillingEnabled) {
      refreshBillingOfferings().catch(() => {
        // fallback packages already visible
      });
      if (!impressionTrackedRef.current) {
        impressionTrackedRef.current = true;
        trackPaywallViewed();
      }
    }
  }, [
    upgradeModalOpen,
    billingConfig?.webBillingEnabled,
    entitlement.appUserId,
    customerEmail,
    refreshBillingOfferings,
    trackPaywallViewed,
  ]);

  useEffect(() => {
    if (billingPackages.length === 0) return;
    if (!billingPackages.some((p) => p.id === selectedPkgId)) {
      const preferred =
        billingPackages.find((p) => p.identifier === '$rc_annual') ??
        billingPackages.find((p) => p.isAnnual) ??
        billingPackages[0];
      setSelectedPkgId(preferred.id);
    }
  }, [billingPackages, selectedPkgId]);

  const selectedPackage = useMemo(
    () => billingPackages.find((p) => p.id === selectedPkgId) ?? billingPackages[0],
    [billingPackages, selectedPkgId]
  );

  if (!upgradeModalOpen) return null;

  const isLiveWebBilling = Boolean(billingConfig?.webBillingEnabled);
  const isLiveKey = Boolean(billingConfig?.isLiveKey);
  const safeManagementUrl = sanitizeExternalHttpsUrl(entitlement.managementUrl);

  const handleSubscribe = async () => {
    if (!selectedPackage) return;
    setLocalError(null);
    const trimmedEmail = customerEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('Please enter a valid email address for your receipt, or leave it blank.');
      return;
    }
    const res = await purchaseBillingPackage(selectedPackage, trimmedEmail || undefined);
    if (!res.ok && !res.cancelled && res.error) {
      setLocalError(res.error);
    }
  };

  const handleOpenNativePaywall = async () => {
    setLocalError(null);
    setUseNativePaywallView(true);
    const trimmedEmail = customerEmail.trim();
    const res = await launchNativePaywall(
      nativePaywallContainerRef.current ?? undefined,
      trimmedEmail || undefined
    );
    if (!res.ok) {
      setUseNativePaywallView(false);
      if (!res.cancelled && res.error) {
        setLocalError(res.error);
      }
    }
  };

  const handleRestore = async () => {
    setLocalError(null);
    const res = await restorePurchases();
    if (!res.ok) {
      setLocalError(res.message);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg bg-black/75 backdrop-blur-xs"
    >
      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl max-w-3xl w-full flex flex-col gap-gutter-lg max-h-[92vh] overflow-y-auto">
        <header className="flex items-start justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-primary uppercase">
              EnZIME Membership · Pro-Prepper Pro Lite
            </span>
            <h2 id="upgrade-modal-title" className="font-headline text-headline-sm text-on-surface">
              {isProActive
                ? 'Manage Pro-Prepper Pro Lite'
                : 'Build Your Own Offline Knowledge Vault'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeUpgradeModal}
            aria-label="Close membership dialog"
            className="w-[36px] h-[36px] rounded bg-surface-container text-on-surface-variant border border-outline-variant flex items-center justify-center hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {upgradeModalReason && (
          <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md text-body-sm text-on-surface">
            {upgradeModalReason}
          </div>
        )}

        {(localError || billingError) && (
          <div
            role="alert"
            className="bg-surface-container border border-tertiary rounded-md p-gutter-md text-body-sm text-on-surface flex items-start gap-gutter-sm"
          >
            <span
              className="material-symbols-outlined text-tertiary text-[18px] shrink-0"
              aria-hidden="true"
            >
              info
            </span>
            <span>{localError || billingError}</span>
          </div>
        )}

        {/* Optional Native RevenueCat Dashboard Paywall mount container */}
        <div
          ref={nativePaywallContainerRef}
          className={useNativePaywallView ? 'min-h-[420px] w-full rounded-md overflow-hidden' : 'hidden'}
        />

        {/* Active Membership Summary OR Paywall Plan Picker */}
        {!useNativePaywallView &&
          (isProActive ? (
            <div className="bg-surface-container border border-primary/60 rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-gutter-xs">
                  <span
                    className="material-symbols-outlined text-primary text-[22px]"
                    aria-hidden="true"
                  >
                    verified
                  </span>
                  <span className="font-title text-title-sm text-on-surface font-semibold">
                    Pro-Prepper Pro Lite Active
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-primary">
                  {entitlement.provider === 'revenuecat_play'
                    ? 'Google Play Billing'
                    : 'RevenueCat Web Billing'}
                  {entitlement.isSandbox && !isLiveKey ? ' · Sandbox' : ''}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm font-mono text-mono-sm bg-surface-container-lowest border border-outline-variant rounded p-gutter-md tabular-nums">
                <div className="flex flex-col gap-0.5">
                  <span className="text-outline text-[11px] uppercase">Plan Product</span>
                  <span className="text-on-surface">
                    {entitlement.productId || 'pro_prepper_lite'}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-outline text-[11px] uppercase">
                    {entitlement.subscriptionExpiresAtIso
                      ? entitlement.willRenew
                        ? 'Renews'
                        : 'Access Until'
                      : 'Access'}
                  </span>
                  <span className="text-on-surface">
                    {entitlement.subscriptionExpiresAtIso
                      ? formatShortDate(entitlement.subscriptionExpiresAtIso)
                      : 'Lifetime / Active'}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-outline text-[11px] uppercase">
                    Offline Grace Valid Until
                  </span>
                  <span className="text-primary">
                    {formatShortDate(entitlement.graceExpiresAtIso)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-outline text-[11px] uppercase">Account ID</span>
                  <span className="text-on-surface truncate" title={entitlement.appUserId}>
                    {entitlement.appUserId}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                {safeManagementUrl && (
                  <a
                    href={safeManagementUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      open_in_new
                    </span>
                    <span>Manage in Customer Portal</span>
                  </a>
                )}
                <button
                  type="button"
                  disabled={billingLoading}
                  onClick={() => refreshGraceLeaseOnline()}
                  className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:border-primary font-label text-label-md disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    sync
                  </span>
                  <span>{billingLoading ? 'Syncing…' : 'Refresh 30-Day Offline Lease'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {isGraceExpired && (
                <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="text-body-sm text-on-surface">
                    Your 30-day offline lease expired. Reconnect once to refresh your
                    subscription—your downloaded books and notes remain readable.
                  </div>
                  <button
                    type="button"
                    disabled={billingLoading}
                    onClick={() => refreshGraceLeaseOnline()}
                    className="min-h-[36px] px-gutter-md rounded bg-primary-container text-on-primary-container font-label text-label-sm font-semibold"
                  >
                    Refresh Lease
                  </button>
                </div>
              )}

              {/* Plan Comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-outline uppercase">Free Plan</span>
                  <ul className="text-body-sm text-on-surface-variant flex flex-col gap-1">
                    <li>• Full offline Reader &amp; open your own .zim files</li>
                    <li>• Download Wikipedia, prepper &amp; public libraries</li>
                    <li>• Unlimited highlights, text notes &amp; backups</li>
                    <li>
                      • Try voice memos, sketches &amp; photos ({richTasteTestUsed}/
                      {entitlement.richTasteTestLimit} used on added books + unlimited on Starter
                      Guide)
                    </li>
                  </ul>
                </div>

                <div className="bg-surface-container border border-primary rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-primary uppercase">
                    Included in Pro-Prepper Pro Lite
                  </span>
                  <ul className="text-body-sm text-on-surface flex flex-col gap-1">
                    <li>• Shrink large books like Wikipedia to fit your device</li>
                    <li>• Unlimited sketches, voice memos &amp; photos on any book</li>
                    <li>• Portable note backups you can move between devices</li>
                    <li>• Curated Pro-Prepper off-grid &amp; emergency packs</li>
                  </ul>
                </div>
              </div>

              {/* Selectable RevenueCat Packages */}
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-outline uppercase">
                    Choose Your Plan
                  </span>
                  <div className="flex items-center gap-2">
                    {hasDashboardPaywall && (
                      <button
                        type="button"
                        onClick={handleOpenNativePaywall}
                        className="font-label text-[12px] text-primary hover:underline"
                      >
                        Open RevenueCat Hosted Paywall
                      </button>
                    )}
                    <span className="font-mono text-[11px] text-outline">
                      {isLiveWebBilling
                        ? isLiveKey
                          ? 'Live Checkout · RevenueCat'
                          : 'Sandbox Checkout · RevenueCat'
                        : 'Preview Mode (Add Keys in Settings → Secrets)'}
                    </span>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 gap-gutter-sm ${
                    billingPackages.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                  }`}
                >
                  {billingPackages.map((pkg) => {
                    const isSelected = selectedPackage?.id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPkgId(pkg.id)}
                        aria-pressed={isSelected}
                        className={`text-left rounded-md p-gutter-md border transition-colors flex flex-col gap-1.5 ${
                          isSelected
                            ? 'bg-surface-container border-primary ring-1 ring-primary'
                            : 'bg-surface-container-lowest border-outline-variant hover:border-primary/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-label text-label-md text-on-surface font-semibold">
                            {pkg.title}
                          </span>
                          {pkg.badge && (
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-xs bg-primary-container text-on-primary-container font-semibold shrink-0">
                              {pkg.badge}
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <span className="font-headline text-title-lg text-primary tabular-nums">
                            {pkg.formattedPrice}
                          </span>
                          <span className="font-mono text-[12px] text-outline">
                            {pkg.periodLabel}
                          </span>
                        </div>
                        <p className="text-[12px] leading-snug text-on-surface-variant">
                          {pkg.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {isLiveWebBilling && (
                  <label className="flex flex-col gap-1 mt-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Receipt Email (optional — pre-fills RevenueCat checkout)
                    </span>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className="min-h-[40px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
                    />
                  </label>
                )}
              </div>
            </>
          ))}

        {/* Offline Ownership Reassurance */}
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm text-secondary uppercase font-semibold">
            Your Offline Library Always Stays Yours
          </span>
          <p className="text-body-sm text-on-surface-variant">
            Everything you download stays saved directly on your device. Even completely offline or
            if you ever switch back to Free, you can always read every downloaded book, edit your
            notes, and export your backups.
          </p>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <button
            type="button"
            disabled={billingLoading}
            onClick={handleRestore}
            className="min-h-[44px] px-gutter-md rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface font-label text-label-md disabled:opacity-60"
          >
            {billingLoading ? 'Checking…' : 'Restore Purchases'}
          </button>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {isProActive ? (
              <button
                type="button"
                onClick={closeUpgradeModal}
                className="min-h-[44px] px-gutter-xl rounded bg-secondary-container text-on-secondary-container border border-primary/60 font-label text-label-lg font-semibold"
              >
                Pro Lite Active · Done
              </button>
            ) : (
              <button
                type="button"
                disabled={billingLoading || !selectedPackage}
                onClick={handleSubscribe}
                className="min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold disabled:opacity-60"
              >
                {billingLoading
                  ? 'Opening Checkout…'
                  : selectedPackage
                  ? `${isLiveWebBilling ? 'Continue' : 'Try Pro Lite (Preview)'} · ${selectedPackage.formattedPrice}`
                  : 'Start Pro-Prepper Pro Lite'}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
