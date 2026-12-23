/**
 * Household survival manual, Health section: hot and cold packs.
 * Original text. Rules of thumb with no single published source; the article says so.
 */
import { ZimInputArticle } from '../lib/zimBinary';

export const FIRST_AID_ARTICLES: ZimInputArticle[] = [
  {
    slug: 'hot-and-cold-packs',
    title: 'Hot and cold packs: how they work and how to make one',
    domain: 'Health',
    topic: 'First Aid',
    kicker: 'Health · First aid',
    html: `
      <p>A cold pack eases pain and swelling in a fresh sprain, strain or bruise. A warm pack eases stiff muscles and helps warm a chilled person. Shop-bought packs make their heat or cold by chemistry, and each kind can be replaced with something from the house.</p>
      <h2>How the shop-bought ones work</h2>
      <ul>
        <li>Instant cold pack: a pouch of water inside a bag of salt crystals, usually urea or ammonium nitrate. Squeeze to burst the pouch; the crystals take in heat as they dissolve, so the bag turns cold. One use.</li>
        <li>Click heat pack: a strong solution of sodium acetate that stays liquid below its freezing point. Clicking the metal disc starts it turning solid, and it gives out heat as it does. Boil it to reset it; it works many times.</li>
        <li>Air-activated hand warmer: iron powder, salt, water and charcoal. Opened to the air, the iron rusts quickly and gives out heat for hours. One use.</li>
      </ul>
      <h2>What the click does</h2>
      <p>The salt in a click pack is sodium acetate trihydrate, which melts at about 58 °C (136 °F). Melted and left to cool without being disturbed, it stays liquid far below that temperature. It needs a first crystal to start from. Flexing the metal disc supplies one, and the whole pack then turns solid in seconds, giving back the heat it took in when it melted and warming to about 54 °C (130 °F). Boiling melts every crystal and makes the pack ready again.</p>
      <h2>Why the cold pack gets cold</h2>
      <p>Some salts take in heat as they dissolve. Ammonium nitrate is the usual one in shop-bought packs. Urea and ammonium chloride do the same a little less strongly, and many makers now use urea because ammonium nitrate is a fire and explosion hazard in bulk and its sale is restricted in many places. For a home-made pack, urea is the one to use.</p>
      <h2>Cold packs to make</h2>
      <ul>
        <li>Ice or snow in a bag with a little water, wrapped in a cloth.</li>
        <li>A bag of frozen peas, or a wet sponge frozen in a bag.</li>
        <li>A slush pack that stays soft: 1 part rubbing alcohol to 2 or 3 parts water in a sealed freezer bag, inside a second bag, frozen.</li>
        <li>With no freezer: stir urea garden fertiliser into about the same weight of water in a sealed bag. It turns cold within a minute and lasts 10 to 20 minutes.</li>
        <li>With nothing else: a cloth soaked in the coldest water you have, wrung out and changed often.</li>
      </ul>
      <h2>Warm packs to make</h2>
      <ul>
        <li>A bottle filled with hot tap water, cap tight, wrapped in a cloth.</li>
        <li>A sock filled with dry rice or beans and tied off, warmed in a microwave for a minute or two, or beside a stove.</li>
        <li>A stone or brick warmed near a fire, not in it, and wrapped in a towel. Wet stones from a stream can burst when heated.</li>
        <li>Calcium chloride ice-melt pellets get hot when water is added. Use a small amount in a strong sealed bag, add water slowly, and wrap it well: it can get hot enough to scald, and the liquid irritates skin and eyes.</li>
      </ul>
      <h2>Making a click heat pack</h2>
      <ul>
        <li>Make the salt: add baking soda to white vinegar a little at a time until it stops fizzing. This gives sodium acetate in water.</li>
        <li>Boil most of the water away, until a skin starts to form on top. Scrape a few dry crystals from the rim of the pan and keep them aside.</li>
        <li>Pour the hot liquid into a clean heat-proof jar or strong bag, cover it and let it cool without shaking it.</li>
        <li>To set it off, drop in one of the crystals you kept. This is the surest trigger.</li>
        <li>In a sealed bag, a metal snap hair clip or the disc from a worn-out shop pack can serve as the clicker. Home-made triggers do not always work.</li>
        <li>Home-made batches are impure. They often turn solid on their own, and they give less heat than a shop pack.</li>
      </ul>
      <h2>Using them</h2>
      <ul>
        <li>Always put a cloth between the pack and the skin.</li>
        <li>Cold: about 20 minutes on, then at least 20 minutes off.</li>
        <li>Use cold, not heat, on a fresh injury for the first two days.</li>
        <li>Check the skin often on children, older people and anyone with poor feeling in the area.</li>
        <li>To warm a chilled person, put wrapped warm packs on the chest, armpits and groin.</li>
      </ul>
      <div data-block-type="caution" data-label="Never on frostbite or numb skin">Do not put a heat pack on frostbitten or numb skin: the person cannot feel it burning. Warm frostbite in water that is warm to the touch instead.</div>
      <div data-block-type="caution" data-label="What is in the bag">The contents of a chemical pack are not for eating or for bare skin. If one leaks, wash the skin with water and throw the pack away. Do not cut packs open to reuse the contents.</div>
      <h2>Sources</h2><ul><li>Common first-aid practice and household chemistry, with no single published source. Follow a doctor's advice over anything here.</li></ul>
    `,
  },
];
