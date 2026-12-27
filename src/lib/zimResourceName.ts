// The newer ZIM layout keeps pictures, styles and downloads beside the articles, and the shell
// does not say what an entry is. Until it does (OPEN-30), a name that ends like one of these is
// left out of the lists of articles on offer. A link to it still works: if it is not an article,
// opening it lands on search.
const RESOURCE_ENDING =
  /\.(?:png|jpe?g|gif|webp|svg|ico|bmp|avif|css|js|mjs|json|woff2?|ttf|otf|eot|mp[34]|webm|og[gv]|wav|pdf|zip|epub)$/i;

export function looksLikeZimResource(name: string): boolean {
  return RESOURCE_ENDING.test(name);
}
