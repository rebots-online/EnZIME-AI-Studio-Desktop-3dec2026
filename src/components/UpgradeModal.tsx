import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { PaywallPlacement, sanitizeExternalHttpsUrl } from '../lib/billingShared';
import { SYNTHESIS_CHATBOT_ENABLED } from '../data/initialData';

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

interface PlacementCopy {
  kicker: string;
  headline: string;
  subheadline: string;
  highlightFeatureKey:
    | 'dyndon'
    | 'rich_notes'
    | 'pro_packs'
    | 'backups'
    | 'lifetime'
    | 'ai_credits'
    | 'editor';
}

const PLACEMENT_COPY: Record<PaywallPlacement, PlacementCopy> = {
  topbar_upgrade: {
    kicker: 'Pro Lite',
    headline: 'Fit more of the library on the device you carry',
    subheadline:
      'DynDon shrinks ZIMs as big as Wikipedia to your free space. Voice, sketch and photo notes have no limit.',
    highlightFeatureKey: 'dyndon',
  },
  home_vault_upsell: {
    kicker: 'Pro Lite',
    headline: 'Fit more of the library on the device you carry',
    subheadline:
      'Shrink big ZIMs to your space, build small ZIMs from chosen topics, and use one plan on every device.',
    highlightFeatureKey: 'dyndon',
  },
  catalog_pre_dyndon: {
    kicker: 'DynDon',
    headline: 'Shrink a ZIM before it downloads',
    subheadline:
      'Say how much room you have. DynDon downloads only what fits, and you choose which topics stay whole.',
    highlightFeatureKey: 'dyndon',
  },
  catalog_pro_pack: {
    kicker: 'DynDon',
    headline: 'Shrink any ZIM to fit your storage',
    subheadline:
      'Manuals that open with no connection. Each one can be shrunk to fit the room you have.',
    highlightFeatureKey: 'dyndon',
  },
  dyndon_planner: {
    kicker: 'DynDon',
    headline: 'Save the shrunk ZIM to this device',
    subheadline:
      'Medical and water topics can stay whole while general reference shrinks to fit a phone or SD card.',
    highlightFeatureKey: 'dyndon',
  },
  reader_rich_notes: {
    kicker: 'Notes',
    headline: 'Voice memos, sketches and photos with no limit',
    subheadline:
      'Pin them to any passage in any ZIM. They stay pinned after DynDon shrinks the ZIM.',
    highlightFeatureKey: 'rich_notes',
  },
  notes_backup_cross_sell: {
    kicker: 'Notes',
    headline: 'Voice memos, sketches and photos with no limit',
    subheadline: 'On every ZIM you add, with one plan across your devices.',
    highlightFeatureKey: 'backups',
  },
  excerpt_studio_upsell: {
    kicker: 'DynDon',
    headline: 'Build a small ZIM from chosen topics',
    subheadline:
      'Pick topics across the ZIMs you have and save them as one ZIM for your team or your kit.',
    highlightFeatureKey: 'dyndon',
  },
  library_stitch_upsell: {
    kicker: 'DynDon',
    headline: 'Shrink, trim and join the ZIMs you have',
    subheadline: 'Works on every ZIM in your library.',
    highlightFeatureKey: 'dyndon',
  },
  storage_sd_cross_sell: {
    kicker: 'DynDon',
    headline: 'Fit more ZIMs in the room you have',
    subheadline:
      'DynDon shrinks Wikipedia, medical guides and survival manuals to fit a phone or SD card.',
    highlightFeatureKey: 'dyndon',
  },
  lifetime_cross_sell: {
    kicker: 'Pay once',
    headline: 'Pro Lite for good, with one payment',
    subheadline: 'For kits and devices that may never see a card or a connection again.',
    highlightFeatureKey: 'lifetime',
  },
  ai_credits_cross_sell: {
    kicker: 'Hosted search credits',
    headline: 'Credits for answers written from your ZIMs',
    subheadline:
      'A credit is spent only when you ask for a written answer. Searching your ZIMs costs nothing.',
    highlightFeatureKey: 'ai_credits',
  },
  zim_author_studio: {
    kicker: 'ZIM editor',
    headline: 'Edit articles and write your own ZIMs',
    subheadline:
      'Change an article and keep it as a new ZIM, or write a field guide of your own. The original ZIM is never changed.',
    highlightFeatureKey: 'editor',
  },
  settings_account: {
    kicker: 'Your plan',
    headline: 'Your plan',
    subheadline: 'Sign in and your plan follows you to each device.',
    highlightFeatureKey: 'dyndon',
  },
};

const COMPARISON_ROWS: Array<{
  key: PlacementCopy['highlightFeatureKey'];
  capability: string;
  freeValue: string;
  proValue: string;
}> = [
  {
    key: 'dyndon',
    capability: 'DynDon: shrink, trim and join ZIMs',
    freeValue: 'Plan it and see the size',
    proValue: 'Save the result, as often as you like',
  },
  {
    key: 'editor',
    capability: 'Edit articles and write ZIMs',
    freeValue: 'Read only',
    proValue: 'Save edits and new ZIMs',
  },
  {
    key: 'rich_notes',
    capability: 'Voice, sketch and photo notes on ZIMs you add',
    freeValue: 'Five',
    proValue: 'No limit',
  },
  {
    key: 'backups',
    capability: 'Devices on one plan',
    freeValue: 'Each device on its own',
    proValue: 'Every device you sign in on',
  },
];

export const UpgradeModal: React.FC = () => {
  const {
    upgradeModalOpen,
    upgradeModalReason,
    upgradeModalPlacement,
    upgradeModalFocusTab,
    upgradeModalPreferredPkgId,
    closeUpgradeModal,
    billingConfig,
    billingPackages,
    billingCreditPackages,
    hasCreditsPaywall,
    hasDashboardPaywall,
    billingLoading,
    billingError,
    refreshBillingOfferings,
    purchaseBillingPackage,
    launchNativePaywall,
    trackPaywallViewed,
    linkBillingAccountId,
    restorePurchases,
    refreshGraceLeaseOnline,
    entitlement,
    richTasteTestUsed,
    isProActive,
    isGraceExpired,
  } = useEnzime();

  const [activeTab, setActiveTab] = useState<'pro' | 'cross_sell'>('pro');
  const [selectedPkgId, setSelectedPkgId] = useState<string>('');
  const [selectedCreditPkgId, setSelectedCreditPkgId] = useState<string>('');
  const [customerEmail, setCustomerEmail] = useState<string>('');
  const [editingAccount, setEditingAccount] = useState(false);
  const [accountDraft, setAccountDraft] = useState(entitlement.appUserId);
  const [localError, setLocalError] = useState<string | null>(null);
  const [useNativePaywallView, setUseNativePaywallView] = useState(false);
  const nativePaywallContainerRef = useRef<HTMLDivElement>(null);
  const impressionTrackedRef = useRef<string | null>(null);

  const isLifetimeActive =
    isProActive && Boolean(entitlement.productId?.toLowerCase().includes('lifetime'));

  const lifetimePackage = useMemo(
    () =>
      billingPackages.find(
        (p) => p.identifier === '$rc_lifetime' || p.productId.toLowerCase().includes('lifetime')
      ) ?? null,
    [billingPackages]
  );

  useEffect(() => {
    if (!upgradeModalOpen) {
      impressionTrackedRef.current = null;
      setUseNativePaywallView(false);
      setEditingAccount(false);
      return;
    }

    setLocalError(null);
    setAccountDraft(entitlement.appUserId);
    setActiveTab(upgradeModalFocusTab);

    if (entitlement.appUserId.includes('@') && !customerEmail) {
      setCustomerEmail(entitlement.appUserId);
    }

    if (billingConfig?.buyingEnabled) {
      refreshBillingOfferings().catch(() => {
        // fallback packages already visible
      });
      const trackKey = `${upgradeModalPlacement}:${upgradeModalFocusTab}`;
      if (impressionTrackedRef.current !== trackKey) {
        impressionTrackedRef.current = trackKey;
        trackPaywallViewed(upgradeModalPlacement);
      }
    }
  }, [
    upgradeModalOpen,
    upgradeModalPlacement,
    upgradeModalFocusTab,
    billingConfig?.buyingEnabled,
    entitlement.appUserId,
    customerEmail,
    refreshBillingOfferings,
    trackPaywallViewed,
  ]);

  useEffect(() => {
    if (billingPackages.length === 0) return;
    if (upgradeModalPreferredPkgId) {
      const match = billingPackages.find(
        (p) =>
          p.identifier === upgradeModalPreferredPkgId ||
          p.id === upgradeModalPreferredPkgId ||
          p.productId === upgradeModalPreferredPkgId
      );
      if (match) {
        setSelectedPkgId(match.id);
        return;
      }
    }
    if (!billingPackages.some((p) => p.id === selectedPkgId)) {
      const preferred =
        billingPackages.find((p) => p.identifier === '$rc_annual') ??
        billingPackages.find((p) => p.isAnnual) ??
        billingPackages[0];
      setSelectedPkgId(preferred.id);
    }
  }, [billingPackages, selectedPkgId, upgradeModalPreferredPkgId]);

  useEffect(() => {
    if (billingCreditPackages.length === 0) return;
    if (!billingCreditPackages.some((p) => p.id === selectedCreditPkgId)) {
      setSelectedCreditPkgId(billingCreditPackages[0].id);
    }
  }, [billingCreditPackages, selectedCreditPkgId]);

  const selectedPackage = useMemo(
    () => billingPackages.find((p) => p.id === selectedPkgId) ?? billingPackages[0],
    [billingPackages, selectedPkgId]
  );

  const selectedCreditPackage = useMemo(
    () =>
      billingCreditPackages.find((p) => p.id === selectedCreditPkgId) ?? billingCreditPackages[0],
    [billingCreditPackages, selectedCreditPkgId]
  );

  if (!upgradeModalOpen) return null;

  const copy = PLACEMENT_COPY[upgradeModalPlacement] ?? PLACEMENT_COPY.topbar_upgrade;
  const isLiveWebBilling = Boolean(billingConfig?.buyingEnabled);
  const isLiveKey = Boolean(billingConfig?.isLiveKey);
  const safeManagementUrl = sanitizeExternalHttpsUrl(entitlement.managementUrl);

  const handleLinkAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmed = accountDraft.trim();
    if (!trimmed) {
      setLocalError('Type your email, or the ID from your other device.');
      return;
    }
    const res = await linkBillingAccountId(trimmed);
    if (!res.ok && res.error) {
      setLocalError(res.error);
      return;
    }
    if (trimmed.includes('@')) {
      setCustomerEmail(trimmed);
    }
    setEditingAccount(false);
  };

  const handlePurchasePackage = async (pkg: typeof selectedPackage) => {
    if (!pkg) return;
    setLocalError(null);
    const trimmedEmail = customerEmail.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('That email does not look right. Fix it, or leave the box empty.');
      return;
    }
    const res = await purchaseBillingPackage(pkg, trimmedEmail || undefined);
    if (!res.ok && !res.cancelled && res.error) {
      setLocalError(res.error);
    }
  };

  const handleOpenNativePaywall = async (useCreditsOffering = false) => {
    setLocalError(null);
    setUseNativePaywallView(true);
    const trimmedEmail = customerEmail.trim();
    const res = await launchNativePaywall(
      nativePaywallContainerRef.current ?? undefined,
      trimmedEmail || undefined,
      useCreditsOffering ? 'credits' : 'plans'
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

  const isAnonymousAccount = entitlement.appUserId.startsWith('$RCAnonymousID');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
      onClick={closeUpgradeModal}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-gutter-lg bg-black/75 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl max-w-3xl w-full flex flex-col gap-gutter-lg max-h-[92vh] overflow-y-auto [&>*]:shrink-0"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-gutter-md border-b border-outline-variant pb-gutter-md">
          <div className="flex flex-col gap-1 min-w-0">
            <span className="font-label text-label-sm text-primary font-semibold">
              {copy.kicker}
            </span>
            <h2
              id="upgrade-modal-title"
              className="font-headline text-headline-sm text-on-surface text-balance"
            >
              {isProActive && activeTab === 'pro'
                ? 'Your Pro Lite plan'
                : copy.headline}
            </h2>
            <p className="text-body-sm text-on-surface-variant max-w-2xl">
              {upgradeModalReason || copy.subheadline}
            </p>
          </div>
          <button
            type="button"
            onClick={closeUpgradeModal}
            aria-label="Close"
            className="w-[38px] h-[38px] rounded bg-surface-container text-on-surface-variant border border-outline-variant flex items-center justify-center hover:text-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Segmented Tab Switcher: Membership Plans vs Cross-Sells & Add-Ons */}
        <div
          role="tablist"
          aria-label="What to look at"
          className="grid grid-cols-2 gap-1 p-1 bg-surface-container-lowest border border-outline-variant rounded-md"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pro'}
            onClick={() => setActiveTab('pro')}
            className={`min-h-[38px] px-3 rounded font-label text-label-md transition-colors whitespace-nowrap ${
              activeTab === 'pro'
                ? 'bg-primary-container text-on-primary-container font-semibold'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {isProActive ? 'My plan' : 'Pro Lite'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cross_sell'}
            onClick={() => setActiveTab('cross_sell')}
            className={`min-h-[38px] px-3 rounded font-label text-label-md transition-colors whitespace-nowrap ${
              activeTab === 'cross_sell'
                ? 'bg-primary-container text-on-primary-container font-semibold'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Pay once
          </button>
        </div>

        {(localError || billingError) && (
          <div
            role="alert"
            className="bg-surface-container border border-tertiary rounded-md p-gutter-md text-body-sm text-on-surface flex items-start gap-gutter-sm"
          >
            <span
              className="material-symbols-outlined text-tertiary text-[18px] shrink-0 mt-0.5"
              aria-hidden="true"
            >
              info
            </span>
            <span>{localError || billingError}</span>
          </div>
        )}

        {/* Inline Account / Email Sign-In & Link Bar (binds RevenueCat purchase to user's email/ID) */}
        <section className="flex flex-col gap-2 py-2 border-y border-outline-variant/70">
          <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              {isAnonymousAccount ? (
                <span className="text-on-surface-variant">
                  Not signed in. A plan bought here stays on this device until you sign in.
                </span>
              ) : (
                <>
                  <span className="text-on-surface-variant">Signed in as</span>
                  <span
                    className="font-mono text-[12px] text-on-surface font-medium truncate max-w-[260px]"
                    title={entitlement.appUserId}
                  >
                    {entitlement.appUserId}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                setEditingAccount((v) => !v);
              }}
              className="font-label text-label-sm text-primary hover:underline whitespace-nowrap shrink-0"
            >
              {editingAccount ? 'Cancel' : isAnonymousAccount ? 'Sign in' : 'Use another account'}
            </button>
          </div>

          {editingAccount && (
            <form onSubmit={handleLinkAccount} className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={accountDraft}
                onChange={(e) => setAccountDraft(e.target.value)}
                placeholder="Your email, or the ID from your other device"
                className="flex-1 min-h-[38px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={billingLoading}
                className="min-h-[38px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {billingLoading ? 'Syncing…' : 'Use this account'}
              </button>
            </form>
          )}
        </section>

        {/* Native RevenueCat Dashboard Paywall mount container */}
        <div
          ref={nativePaywallContainerRef}
          className={
            useNativePaywallView
              ? 'min-h-[420px] w-full rounded-md overflow-hidden border border-outline-variant'
              : 'hidden'
          }
        />

        {/* TAB 1: PRO-PREPPER PRO LITE MEMBERSHIP */}
        {!useNativePaywallView && activeTab === 'pro' && (
          <>
            {isProActive ? (
              <div className="bg-surface-container border border-primary/60 rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-gutter-xs">
                    <span
                      className="material-symbols-outlined text-primary text-[22px]"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-title text-title-sm text-on-surface font-semibold">
                      {isLifetimeActive
                        ? 'Pro Lite, paid once'
                        : 'Pro Lite is on'}
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-primary">
                    {entitlement.provider === 'revenuecat_play'
                      ? 'Billed by Google Play'
                      : 'Billed by card'}
                    
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md pt-2 border-t border-outline-variant font-mono text-mono-sm tabular-nums">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-outline text-[11px]">Plan</span>
                    <span className="text-on-surface truncate">
                      {entitlement.productId || 'pro_prepper_lite'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-outline text-[11px]">
                      {entitlement.subscriptionExpiresAtIso
                        ? entitlement.willRenew
                          ? 'Renews'
                          : 'Runs until'
                        : 'Runs'}
                    </span>
                    <span className="text-on-surface">
                      {entitlement.subscriptionExpiresAtIso
                        ? formatShortDate(entitlement.subscriptionExpiresAtIso)
                        : 'For good'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-outline text-[11px]">Works offline until</span>
                    <span className="text-primary">
                      {formatShortDate(entitlement.graceExpiresAtIso)}
                    </span>
                  </div>
                  {SYNTHESIS_CHATBOT_ENABLED && (
                    <div className="flex flex-col gap-0.5">
                      <span className="text-outline text-[11px]">Search credits</span>
                      <span className="text-on-surface">
                        ${(entitlement.hostedAiCreditsCents / 100).toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
                  {safeManagementUrl && (
                    <a
                      href={safeManagementUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        open_in_new
                      </span>
                      <span>Manage or cancel</span>
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={billingLoading}
                    onClick={() => refreshGraceLeaseOnline()}
                    className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:border-primary font-label text-label-md whitespace-nowrap disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      sync
                    </span>
                    <span>{billingLoading ? 'Syncing…' : 'Check my plan'}</span>
                  </button>
                  {!isLifetimeActive && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('cross_sell')}
                      className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-md font-semibold whitespace-nowrap"
                    >
                      <span>Switch to paying once</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {isGraceExpired && (
                  <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="text-body-sm text-on-surface">
                      Pro Lite has gone 30 days without checking your plan. Connect once and it comes back.
                      Your ZIMs and notes open either way.
                    </div>
                    <button
                      type="button"
                      disabled={billingLoading}
                      onClick={() => refreshGraceLeaseOnline()}
                      className="min-h-[36px] px-gutter-md rounded bg-primary-container text-on-primary-container font-label text-label-sm font-semibold whitespace-nowrap"
                    >
                      Check my plan
                    </button>
                  </div>
                )}

                {/* Concrete Capability Matrix (Free vs Pro Lite) */}
                <div className="overflow-x-auto border border-outline-variant rounded-md">
                  <table className="w-full text-left border-collapse text-body-sm">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-container-lowest text-[12px] font-label text-on-surface-variant">
                        <th className="py-2.5 px-3 font-semibold">What you get</th>
                        <th className="py-2.5 px-3 font-semibold">Free</th>
                        <th className="py-2.5 px-3 font-semibold text-primary">
                          Pro Lite
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {COMPARISON_ROWS.map((row) => {
                        const highlighted = row.key === copy.highlightFeatureKey;
                        const freeDisplay =
                          row.key === 'rich_notes'
                            ? `${richTasteTestUsed} of ${entitlement.richTasteTestLimit} used`
                            : row.freeValue;
                        return (
                          <tr
                            key={row.capability}
                            className={highlighted ? 'bg-secondary-container/45' : ''}
                          >
                            <td className="py-2.5 px-3 font-medium text-on-surface">
                              {row.capability}
                            </td>
                            <td className="py-2.5 px-3 text-on-surface-variant tabular-nums">
                              {freeDisplay}
                            </td>
                            <td className="py-2.5 px-3 text-on-surface font-medium">
                              {row.proValue}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Selectable RevenueCat Offering Packages */}
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-md font-semibold text-on-surface">
                      Choose how to pay
                    </span>
                    {hasDashboardPaywall && (
                      <button
                        type="button"
                        onClick={() => handleOpenNativePaywall(false)}
                        className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
                      >
                        Open the full-screen version
                      </button>
                    )}
                  </div>

                  {billingPackages.length === 0 && (
                    <p className="text-body-sm text-on-surface bg-surface-container border border-outline-variant rounded-md p-gutter-md">
                      {isLiveWebBilling
                        ? 'The plans did not load. Check your connection, then open this again.'
                        : 'Buying is switched off in this build. Nothing here can be bought or charged.'}
                    </p>
                  )}
                  <div
                    className={`grid grid-cols-1 gap-gutter-sm ${
                      billingPackages.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                    }`}
                  >
                    {billingPackages.map((pkg) => {
                      const isSelected = selectedPackage?.id === pkg.id;
                      const audienceLabel =
                        pkg.identifier === '$rc_annual'
                          ? 'One payment a year'
                          : pkg.identifier === '$rc_lifetime'
                          ? 'One payment, kept for good'
                          : 'Month by month';
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => setSelectedPkgId(pkg.id)}
                          aria-pressed={isSelected}
                          className={`text-left rounded-md p-gutter-md border transition-colors flex flex-col justify-between gap-2 ${
                            isSelected
                              ? 'bg-surface-container border-primary ring-1 ring-primary'
                              : 'bg-surface-container-lowest border-outline-variant hover:border-primary/60'
                          }`}
                        >
                          <div className="flex flex-col gap-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-label text-label-md text-on-surface font-semibold">
                                {pkg.title}
                              </span>
                              {pkg.badge && (
                                <span className="font-mono text-[11px] text-primary font-semibold whitespace-nowrap">
                                  {pkg.badge}
                                </span>
                              )}
                            </div>
                            <span className="text-[12px] text-on-surface-variant">
                              {audienceLabel}
                            </span>
                          </div>
                          <div className="flex items-baseline gap-1.5 flex-wrap pt-1 border-t border-outline-variant/50">
                            <span className="font-headline text-title-lg text-primary tabular-nums">
                              {pkg.formattedPrice}
                            </span>
                            <span className="font-mono text-[12px] text-outline">
                              {pkg.periodLabel}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {isLiveWebBilling && (
                    <label className="flex flex-col gap-1 mt-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Email for your receipt (leave empty if you like)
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
            )}
          </>
        )}

        {/* TAB 2: CROSS-SELLS & ADD-ONS (Lifetime Field Pass + RevenueCat ai_credits Offering) */}
        {!useNativePaywallView && activeTab === 'cross_sell' && (
          <div className="flex flex-col gap-gutter-lg">
            {/* Cross-Sell 1: Lifetime Field Pass */}
            {lifetimePackage && !isLifetimeActive && (
              <section className="bg-surface-container border border-primary/70 rounded-md p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="font-label text-label-sm text-primary font-semibold">
                    Pay once
                  </span>
                  <h3 className="font-title text-title-md text-on-surface">
                    Pro Lite, paid once · {lifetimePackage.formattedPrice}
                  </h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Everything in Pro Lite, kept for good. Nothing renews and nothing is charged again.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={billingLoading}
                  onClick={() => handlePurchasePackage(lifetimePackage)}
                  className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {billingLoading
                    ? 'Opening…'
                    : `Pay once · ${lifetimePackage.formattedPrice}`}
                </button>
              </section>
            )}

            {/* Cross-Sell 2: Prepaid Zero-Subsidy Hosted AI Credits (ai_credits RevenueCat Offering) */}
            {SYNTHESIS_CHATBOT_ENABLED && billingCreditPackages.length > 0 && (
            <section className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-title text-title-md text-on-surface">
                    Search credits
                  </h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Current balance:{' '}
                    <strong className="font-mono text-on-surface tabular-nums">
                      ${(entitlement.hostedAiCreditsCents / 100).toFixed(2)}
                    </strong>{' '}
                    · Cost-plus pricing, credits never expire, zero subscription required.
                  </p>
                </div>
                {hasCreditsPaywall && (
                  <button
                    type="button"
                    onClick={() => handleOpenNativePaywall(true)}
                    className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
                  >
                    Open the full-screen version
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                {billingCreditPackages.map((pkg) => {
                  const isSelected = selectedCreditPackage?.id === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedCreditPkgId(pkg.id)}
                      aria-pressed={isSelected}
                      className={`text-left rounded-md p-gutter-md border transition-colors flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'bg-surface-container border-primary ring-1 ring-primary'
                          : 'bg-surface-container-lowest border-outline-variant hover:border-primary/60'
                      }`}
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-label text-label-md text-on-surface font-semibold">
                            {pkg.title}
                          </span>
                          {pkg.badge && (
                            <span className="font-mono text-[11px] text-primary font-semibold">
                              {pkg.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-on-surface-variant">{pkg.subtitle}</p>
                      </div>
                      <div className="flex items-baseline gap-1.5 pt-1 border-t border-outline-variant/50">
                        <span className="font-headline text-title-lg text-primary tabular-nums">
                          {pkg.formattedPrice}
                        </span>
                        <span className="font-mono text-[12px] text-outline">{pkg.periodLabel}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={billingLoading || !selectedCreditPackage}
                  onClick={() => handlePurchasePackage(selectedCreditPackage)}
                  className="min-h-[42px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-md font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  {billingLoading
                    ? 'Opening…'
                    : selectedCreditPackage
                    ? `Add ${selectedCreditPackage.title} (${selectedCreditPackage.formattedPrice})`
                    : 'Add credits'}
                </button>
              </div>
            </section>
            )}
          </div>
        )}

        {/* What happens to downloaded books and notes after cancelling, stated as plain fact */}
        <div className="pt-gutter-sm border-t border-outline-variant text-[12px] text-on-surface-variant flex flex-col gap-1">
          <strong className="text-on-surface font-label text-label-sm">
            If you cancel, your ZIMs and notes stay on this device
          </strong>
          <p>
            Reading, written notes, editing them and backing them up are free and stay that way.
                Cancelling takes away only what Pro Lite added.
          </p>
        </div>

        {/* Footer Actions */}
        <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <button
            type="button"
            disabled={billingLoading}
            onClick={handleRestore}
            className="min-h-[42px] px-gutter-md rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface font-label text-label-md whitespace-nowrap disabled:opacity-60"
          >
            {billingLoading ? 'Checking…' : 'I already paid'}
          </button>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {activeTab === 'pro' && !isProActive ? (
              <button
                type="button"
                disabled={billingLoading || !selectedPackage}
                onClick={() => handlePurchasePackage(selectedPackage)}
                className="min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold whitespace-nowrap disabled:opacity-60"
              >
                {billingLoading
                  ? 'Opening…'
                  : selectedPackage
                  ? `Continue · ${selectedPackage.formattedPrice}`
                  : 'Continue'}
              </button>
            ) : (
              <button
                type="button"
                onClick={closeUpgradeModal}
                className="min-h-[42px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-md font-semibold whitespace-nowrap"
              >
                Done
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
