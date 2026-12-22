/**
 * Who may edit articles and write ZIMs. DOCS/ZIM_AUTHORING_AND_PAYWALL_SPEC.md
 * §3 puts the editor behind the upgrade. A build that has no store to buy
 * from cannot sell it, so there the editor stays open rather than locked for
 * everyone.
 */
export function canAuthor(isProActive: boolean, purchasesAvailable: boolean): boolean {
  return isProActive || !purchasesAvailable;
}
