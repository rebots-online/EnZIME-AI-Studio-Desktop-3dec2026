/**
 * Who may edit articles and write ZIMs. DOCS/ZIM_AUTHORING_AND_PAYWALL_SPEC.md
 * §3 puts the editor behind the upgrade. A build that has no store to buy
 * from cannot sell it, so there the editor stays open rather than locked for
 * everyone. "Can be bought now" means the store is set up in this build
 * and answered with plans to buy.
 */
export function canAuthor(isProActive: boolean, upgradeCanBeBoughtNow: boolean): boolean {
  return isProActive || !upgradeCanBeBoughtNow;
}
