import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { PaywallPlacement, sanitizeExternalHttpsUrl } from '../lib/revenuecat';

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
    | 'author_studio'
    | 'backups'
    | 'lifetime'
    | 'ai_credits';
}

const PLACEMENT_COPY: Record<PaywallPlacement, PlacementCopy> = {
  topbar_upgrade: {
    kicker: 'EnZIME Pro-Prepper Pro Lite',
    headline: 'Build an Offline Knowledge Vault That Fits Any Device',
    subheadline:
      'Shrink 49 GiB Wikipedia to your phone, capture unlimited voice, sketch & photo field notes, and unlock curated emergency packs.',
    highlightFeatureKey: 'dyndon',
  },
  home_vault_upsell: {
    kicker: 'Upgrade Your Offline Workspace',
    headline: 'Take Full Control of Your Offline Library',
    subheadline:
      'Tailor multi-gigabyte books to your exact storage, stitch custom volumes, and keep every field note synced across devices.',
    highlightFeatureKey: 'dyndon',
  },
  catalog_pre_dyndon: {
    kicker: 'DynDon Storage Mastery',
    headline: 'Tailor, Stitch & Repack Any Archive to Fit Your Storage',
    subheadline:
      'Combine pre-download cluster remapping with post-download topic weighting, custom excerpts, and multi-book stitching.',
    highlightFeatureKey: 'dyndon',
  },
  catalog_pro_pack: {
    kicker: 'Curated Pro-Prepper Packs',
    headline: 'Unlock Off-Grid Power, Radio & Field Medical Packs',
    subheadline:
      'Power, radio and field-medical manuals that open with no connection. Each one can be resized to fit your storage.',
    highlightFeatureKey: 'pro_packs',
  },
  dyndon_planner: {
    kicker: 'DynDon Binary Repacker',
    headline: 'Write Storage-Keyed Offline Books Directly to Disk',
    subheadline:
      'Keep critical medical and water domains at 100% depth while scaling general reference to fit tight phone or SD card space.',
    highlightFeatureKey: 'dyndon',
  },
  reader_rich_notes: {
    kicker: 'Unlimited Field Annotations',
    headline: 'Capture Unlimited Voice Memos, Sketches & Photos',
    subheadline:
      'Anchor rich field captures directly to any passage in Wikipedia, WikiMed, or your own books — surviving even DynDon resizes.',
    highlightFeatureKey: 'rich_notes',
  },
  notes_backup_cross_sell: {
    kicker: 'Cross-Device Knowledge Portability',
    headline: 'Keep Rich Field Notes & Books Moving Across Devices',
    subheadline:
      'Unlock unlimited rich captures on every book and share one Pro-Prepper membership across Web and Android.',
    highlightFeatureKey: 'backups',
  },
  excerpt_studio_upsell: {
    kicker: 'DynDon Excerpt & Stitch Studio',
    headline: 'Build Shareable Custom Offline Books in Seconds',
    subheadline:
      'Select exact topics across multiple mounted archives and compile a clean standalone ZIM v6 book for your team or kit.',
    highlightFeatureKey: 'dyndon',
  },
  library_stitch_upsell: {
    kicker: 'Multi-Book Library Tools',
    headline: 'Merge, Shrink & Organize Multi-GB Archives Effortlessly',
    subheadline:
      'Unlock DynDon binary repacking, multi-archive stitching, and curated Pro-Prepper packs across your entire library.',
    highlightFeatureKey: 'dyndon',
  },
  storage_sd_cross_sell: {
    kicker: 'Storage & SD Card Optimization',
    headline: 'Fit More Offline Knowledge onto Constrained Storage',
    subheadline:
      'Use DynDon weighted allocation to squeeze Wikipedia, medical guides, and survival manuals onto limited phone or SD card space.',
    highlightFeatureKey: 'dyndon',
  },
  zim_author_studio: {
    kicker: 'Pro Authoring & Ingestion · RevenueCat Paywall',
    headline: 'Edit ZIM Articles & Convert Websites, PDFs & Docs to ZIM',
    subheadline:
      'Pro membership unlocks upcoming WYSIWYG ZIM editing, web/PDF/document-to-ZIM conversion, and direct article insertion into existing archives — plus full DynDon tools today.',
    highlightFeatureKey: 'author_studio',
  },
  lifetime_cross_sell: {
    kicker: 'Lifetime Field Pass · Cross-Sell',
    headline: 'Pay Once, Own Pro-Prepper Tools Offline Forever',
    subheadline:
      'Eliminate subscription renewals permanently. Built for long-term off-grid kits, expedition laptops, and air-gapped devices.',
    highlightFeatureKey: 'lifetime',
  },
  ai_credits_cross_sell: {
    kicker: 'Prepaid Cost-Plus Credits · Cross-Sell',
    headline: 'Add Zero-Subsidy Hosted Research Credits',
    subheadline:
      'Prepaid credits never expire and only deduct when you explicitly run hosted cited synthesis. Core offline search always stays free.',
    highlightFeatureKey: 'ai_credits',
  },
  settings_account: {
    kicker: 'EnZIME Membership & Add-Ons',
    headline: 'Manage Your Plan, Lifetime Upgrade & Add-Ons',
    subheadline:
      'One RevenueCat Account ID syncs your Pro-Prepper membership across Web, Desktop PWA, and Android.',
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
    capability: 'DynDon Binary Repacking, Weighting & Stitching',
    freeValue: 'Preview planner only',
    proValue: 'Unlimited repacks, topic weights & custom excerpts',
  },
  {
    key: 'rich_notes',
    capability: 'Voice Memos, Sketches & Photo Notes (Added Books)',
    freeValue: 'Up to 5 free captures',
    proValue: 'Unlimited across every mounted book',
  },
  {
    key: 'pro_packs',
    capability: 'Curated Pro-Prepper Off-Grid Reference Packs',
    freeValue: 'Public Kiwix + Starter Pack',
    proValue: 'All curated medical, power, radio & survival packs',
  },
  {
    key: 'author_studio',
    capability: 'ZIM WYSIWYG Editor & Web/PDF/Doc-to-ZIM Ingest',
    freeValue: 'Read-only archives',
    proValue: 'Priority Pro Authoring access (included in Pro roadmap)',
  },
  {
    key: 'backups',
    capability: 'Cross-Device Membership & 30-Day Offline Lease',
    freeValue: 'Single device local vault',
    proValue: 'Web + Android sync via RevenueCat Account ID',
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
    billingOffering,
    billingCreditPackages,
    billingCreditOffering,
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

    if (billingConfig?.webBillingEnabled) {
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
    billingConfig?.webBillingEnabled,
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
  const isLiveWebBilling = Boolean(billingConfig?.webBillingEnabled);
  const isLiveKey = Boolean(billingConfig?.isLiveKey);
  const safeManagementUrl = sanitizeExternalHttpsUrl(entitlement.managementUrl);

  const handleLinkAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmed = accountDraft.trim();
    if (!trimmed) {
      setLocalError('Enter an email address or Cross-Device Account ID to link.');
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
      setLocalError('Please enter a valid email address for your receipt, or leave it blank.');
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
      useCreditsOffering ? billingCreditOffering : billingOffering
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
      onClick={closeUpgradeModal}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-gutter-lg bg-black/75 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl max-w-3xl w-full flex flex-col gap-gutter-lg max-h-[92vh] overflow-y-auto"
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
                ? 'Your Pro-Prepper Pro Lite Membership'
                : copy.headline}
            </h2>
            <p className="text-body-sm text-on-surface-variant max-w-2xl">
              {upgradeModalReason || copy.subheadline}
            </p>
          </div>
          <button
            type="button"
            onClick={closeUpgradeModal}
            aria-label="Close membership paywall"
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
          aria-label="Paywall offerings"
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
            {isProActive ? 'My Pro Membership' : 'Pro-Prepper Pro Lite'}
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
            Lifetime Pass &amp; AI Credits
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
              <span className="text-on-surface-variant">RevenueCat Account:</span>
              <span
                className="font-mono text-[12px] text-on-surface font-medium truncate max-w-[260px]"
                title={entitlement.appUserId}
              >
                {entitlement.appUserId}
              </span>
              <span className="text-outline" aria-hidden="true">
                ·
              </span>
              <span className="text-[12px] text-on-surface-variant">
                {isLiveWebBilling
                  ? isLiveKey
                    ? 'Live RevenueCat Checkout'
                    : 'Sandbox RevenueCat Checkout'
                  : 'Preview Mode'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                setEditingAccount((v) => !v);
              }}
              className="font-label text-label-sm text-primary hover:underline whitespace-nowrap shrink-0"
            >
              {editingAccount ? 'Cancel' : 'Sign in / Link Email'}
            </button>
          </div>

          {editingAccount && (
            <form onSubmit={handleLinkAccount} className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                value={accountDraft}
                onChange={(e) => setAccountDraft(e.target.value)}
                placeholder="Enter your email or existing EnZIME Account ID"
                className="flex-1 min-h-[38px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-body-sm text-on-surface focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={billingLoading}
                className="min-h-[38px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {billingLoading ? 'Syncing…' : 'Link & Sync Account'}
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
                      verified
                    </span>
                    <span className="font-title text-title-sm text-on-surface font-semibold">
                      {isLifetimeActive
                        ? 'Lifetime Field Pass Active'
                        : 'Pro-Prepper Pro Lite Active'}
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-primary">
                    {entitlement.provider === 'revenuecat_play'
                      ? 'Google Play Billing'
                      : 'RevenueCat Web Billing'}
                    {entitlement.isSandbox && !isLiveKey ? ' · Sandbox' : ''}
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
                          : 'Access Until'
                        : 'Access'}
                    </span>
                    <span className="text-on-surface">
                      {entitlement.subscriptionExpiresAtIso
                        ? formatShortDate(entitlement.subscriptionExpiresAtIso)
                        : 'Lifetime'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-outline text-[11px]">Offline Lease</span>
                    <span className="text-primary">
                      {formatShortDate(entitlement.graceExpiresAtIso)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-outline text-[11px]">AI Credits</span>
                    <span className="text-on-surface">
                      ${(entitlement.hostedAiCreditsCents / 100).toFixed(2)}
                    </span>
                  </div>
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
                      <span>Manage in Customer Portal</span>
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
                    <span>{billingLoading ? 'Syncing…' : 'Refresh 30-Day Offline Lease'}</span>
                  </button>
                  {!isLifetimeActive && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('cross_sell')}
                      className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-md font-semibold whitespace-nowrap"
                    >
                      <span>Upgrade to Lifetime Pass</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {isGraceExpired && (
                  <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="text-body-sm text-on-surface">
                      Your 30-day offline lease expired. Reconnect once to refresh your
                      subscription — your downloaded books and notes remain readable.
                    </div>
                    <button
                      type="button"
                      disabled={billingLoading}
                      onClick={() => refreshGraceLeaseOnline()}
                      className="min-h-[36px] px-gutter-md rounded bg-primary-container text-on-primary-container font-label text-label-sm font-semibold whitespace-nowrap"
                    >
                      Refresh Lease
                    </button>
                  </div>
                )}

                {/* Concrete Capability Matrix (Free vs Pro Lite) */}
                <div className="overflow-x-auto border border-outline-variant rounded-md">
                  <table className="w-full text-left border-collapse text-body-sm">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-container-lowest text-[12px] font-label text-on-surface-variant">
                        <th className="py-2.5 px-3 font-semibold">Capability</th>
                        <th className="py-2.5 px-3 font-semibold">Free</th>
                        <th className="py-2.5 px-3 font-semibold text-primary">
                          Pro-Prepper Pro Lite
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {COMPARISON_ROWS.map((row) => {
                        const highlighted = row.key === copy.highlightFeatureKey;
                        const freeDisplay =
                          row.key === 'rich_notes'
                            ? `${richTasteTestUsed}/${entitlement.richTasteTestLimit} free used`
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
                      Select a RevenueCat Plan
                    </span>
                    {hasDashboardPaywall && (
                      <button
                        type="button"
                        onClick={() => handleOpenNativePaywall(false)}
                        className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
                      >
                        Open RevenueCat Hosted Paywall
                      </button>
                    )}
                  </div>

                  <div
                    className={`grid grid-cols-1 gap-gutter-sm ${
                      billingPackages.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                    }`}
                  >
                    {billingPackages.map((pkg) => {
                      const isSelected = selectedPackage?.id === pkg.id;
                      const audienceLabel =
                        pkg.identifier === '$rc_annual'
                          ? 'For frequent travelers & field kits · One payment a year'
                          : pkg.identifier === '$rc_lifetime'
                          ? 'For permanent air-gapped kits · Pay once'
                          : 'Flexible month-to-month · Cancel anytime';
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
                    One-Time Cross-Sell · Zero Subscriptions
                  </span>
                  <h3 className="font-title text-title-md text-on-surface">
                    Lifetime Field Pass · {lifetimePackage.formattedPrice} one-time
                  </h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Permanent access to DynDon binary repacking, unlimited rich field notes, curated
                    Pro-Prepper packs, and Pro Authoring roadmap updates — no annual renewals ever.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={billingLoading}
                  onClick={() => handlePurchasePackage(lifetimePackage)}
                  className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {billingLoading
                    ? 'Opening Checkout…'
                    : `Get Lifetime · ${lifetimePackage.formattedPrice}`}
                </button>
              </section>
            )}

            {/* Cross-Sell 2: Prepaid Zero-Subsidy Hosted AI Credits (ai_credits RevenueCat Offering) */}
            <section className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-title text-title-md text-on-surface">
                    Prepaid Hosted Research Credits
                  </h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Current balance:{' '}
                    <strong className="font-mono text-on-surface tabular-nums">
                      ${(entitlement.hostedAiCreditsCents / 100).toFixed(2)}
                    </strong>{' '}
                    · Cost-plus pricing, credits never expire, zero subscription required.
                  </p>
                </div>
                {billingCreditOffering?.hasPaywall && (
                  <button
                    type="button"
                    onClick={() => handleOpenNativePaywall(true)}
                    className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
                  >
                    Open Credits Paywall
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
                    ? 'Opening Checkout…'
                    : selectedCreditPackage
                    ? `Add ${selectedCreditPackage.title} (${selectedCreditPackage.formattedPrice})`
                    : 'Add Credits'}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* What happens to downloaded books and notes after cancelling, stated as plain fact */}
        <div className="pt-gutter-sm border-t border-outline-variant text-[12px] text-on-surface-variant flex flex-col gap-1">
          <strong className="text-on-surface font-label text-label-sm">
            If you cancel, your books and notes stay on this device
          </strong>
          <p>
            Every book you download stays locally on your device. Even offline or if you cancel, you
            always keep full read access, plain text notes, editing, and JSON backup export.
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
            {billingLoading ? 'Checking…' : 'Restore Purchases'}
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
                  ? 'Opening Checkout…'
                  : selectedPackage
                  ? `${isLiveWebBilling ? 'Continue to Checkout' : 'Activate Preview'} · ${selectedPackage.formattedPrice}`
                  : 'Continue to Checkout'}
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
