/**
 * Household survival manual, Power section: building a fixed solar system.
 * Original text. The figures here are common installer rules of thumb, not taken from a
 * published source; each article says so under its "Sources" heading.
 */
import { ZimInputArticle } from '../lib/zimBinary';

const RULES_OF_THUMB = `<h2>Sources</h2><ul><li>Common installer rules of thumb, with no single published source. The manual for your own panel, controller, battery and inverter overrides anything here.</li></ul>`;

export const POWER_ARTICLES: ZimInputArticle[] = [
  {
    slug: 'solar-sizing-a-system',
    title: 'Solar: sizing panels, battery, inverter and voltage',
    domain: 'Power',
    topic: 'Solar',
    kicker: 'Power · Solar systems',
    html: `
      <p>A fixed solar system has four parts to size: the loads, the battery, the panels and the inverter. Work them out in that order.</p>
      <h2>1. Loads</h2>
      <p>For each thing you will run, multiply its watts by the hours it runs in a day. Add them up. The total is your daily watt-hours.</p>
      <h2>2. Battery</h2>
      <p>Battery watt-hours = daily watt-hours × days you want to last without sun ÷ the usable part of the battery.</p>
      <ul>
        <li>Lead-acid, flooded or AGM: use about 0.5.</li>
        <li>Lithium iron phosphate (LiFePO4): use about 0.8 to 0.9.</li>
        <li>A battery marked in amp-hours holds amp-hours × its voltage in watt-hours. 100 amp-hours at 12 volts is about 1,200 watt-hours.</li>
      </ul>
      <h2>3. Panels</h2>
      <p>Panel watts = daily watt-hours ÷ hours of full sun in your worst month ÷ about 0.7 for losses. Size for winter, when sun hours are fewest.</p>
      <h2>4. Inverter</h2>
      <ul>
        <li>Add the watts of everything that may run at the same moment. The inverter's continuous rating must be above that.</li>
        <li>Motors, pumps and fridges draw several times their running watts for a second as they start. Check the inverter's surge rating covers it.</li>
        <li>Choose a pure sine wave inverter for electronics and motors.</li>
      </ul>
      <h2>System voltage</h2>
      <p>The same power at a higher voltage needs less current, so wires and fuses can be smaller.</p>
      <ul>
        <li>12 volts: small systems, up to roughly 1,000 watts.</li>
        <li>24 volts: roughly 1,000 to 3,000 watts.</li>
        <li>48 volts: larger than that.</li>
      </ul>
      <h2>A worked example</h2>
      <p>A fridge, lights and a radio use 1,200 watt-hours a day. For two days without sun on lead-acid: 1,200 × 2 ÷ 0.5 = 4,800 watt-hours, which is 400 amp-hours at 12 volts. With 3 hours of winter sun: 1,200 ÷ 3 ÷ 0.7 is about 570 watts of panel.</p>
      <div data-block-type="caution" data-label="Fuse every battery connection">A battery can deliver enough current to melt a wire and start a fire. Put a fuse or breaker on the positive wire close to the battery, and use wire thick enough for the current.</div>
      ${RULES_OF_THUMB}
    `,
  },
  {
    slug: 'solar-controllers-and-batteries',
    title: 'Solar: charge controllers and battery types',
    domain: 'Power',
    topic: 'Solar',
    kicker: 'Power · Solar systems',
    html: `
      <p>The charge controller sits between the panels and the battery. It stops overcharging and stops the battery draining back through the panels at night.</p>
      <h2>PWM controllers</h2>
      <ul>
        <li>Cheap and simple.</li>
        <li>The panel's voltage must match the battery: a "12-volt" panel for a 12-volt battery.</li>
        <li>Any panel voltage above what the battery needs is wasted.</li>
      </ul>
      <h2>MPPT controllers</h2>
      <ul>
        <li>Turn extra panel voltage into extra charging current.</li>
        <li>Typically collect 10 to 30 percent more than PWM, most of all in cold weather.</li>
        <li>Let you wire panels in a higher-voltage string, which loses less in long cables.</li>
      </ul>
      <h2>Sizing a controller</h2>
      <ul>
        <li>Amps: panel watts ÷ battery voltage. 600 watts into a 12-volt battery needs a 50-amp controller.</li>
        <li>Voltage: panels give their highest voltage on a cold, bright morning. Add up the open-circuit voltage (marked Voc) of the panels in a string, add a quarter for cold, and keep the total under the controller's input limit.</li>
      </ul>
      <h2>Flooded lead-acid batteries</h2>
      <ul>
        <li>Cheapest to buy.</li>
        <li>Need topping up with distilled water and must stay upright.</li>
        <li>Give off hydrogen while charging: keep them in moving air, away from sparks and flame.</li>
        <li>Last a few hundred cycles if you use only half their capacity.</li>
      </ul>
      <h2>AGM batteries</h2>
      <ul>
        <li>Sealed lead-acid: no watering, can sit on their side.</li>
        <li>Cost more than flooded, and still only about half the capacity is usable.</li>
      </ul>
      <h2>Lithium iron phosphate (LiFePO4)</h2>
      <ul>
        <li>Most of the capacity is usable, and they last thousands of cycles.</li>
        <li>Much lighter, with a built-in protection board.</li>
        <li>Cost more at the start.</li>
        <li>Must not be charged below freezing. Keep them indoors or choose one with a low-temperature cut-off.</li>
      </ul>
      <div data-block-type="caution" data-label="Match the charger to the battery">Each battery type needs its own charging voltages. Set the controller to the battery type you have, and do not mix types or old and new batteries in one bank.</div>
      ${RULES_OF_THUMB}
    `,
  },
  {
    slug: 'solar-shade-reverse-current-distance',
    title: 'Solar: shade, reverse current and long cable runs',
    domain: 'Power',
    topic: 'Solar',
    kicker: 'Power · Solar systems',
    html: `
      <p>Three things catch people out once the panels are up: a little shade, current flowing the wrong way, and losses in long cables.</p>
      <div data-block-type="caution" data-label="One leaf can stop a string">The cells in a panel are wired in a chain, and the chain carries only as much current as its weakest cell. A leaf, a pipe's shadow or a strip of snow on one cell can cut the output of the whole panel, or of every panel wired in series with it, far more than the area it covers.</div>
      <h2>What shade does</h2>
      <ul>
        <li>Most panels have bypass diodes that switch off the shaded third of the panel, so output falls in steps of a third.</li>
        <li>On old or cheap panels without working diodes, output can fall to almost nothing.</li>
        <li>A cell shaded for a long time while the rest push current through it runs hot and can be damaged for good.</li>
        <li>This applies to every common panel type, monocrystalline included.</li>
      </ul>
      <h2>What to do about shade</h2>
      <ul>
        <li>Site panels where nothing shades them from mid-morning to mid-afternoon. Check again in winter, when shadows are long.</li>
        <li>Clear leaves, bird droppings and snow promptly, the bottom edge first.</li>
        <li>If some shade cannot be avoided, wire those panels in parallel or give them their own controller, so they cannot drag the others down.</li>
        <li>Panels with half-cut cells cope with shade better.</li>
      </ul>
      <h2>Reverse current</h2>
      <ul>
        <li>At night, a panel wired straight to a battery lets current leak back through it and slowly drains the battery. A charge controller stops this.</li>
        <li>With panels wired in parallel, sunlit panels can push current backwards through a shaded one. Give each parallel string its own fuse or blocking diode.</li>
      </ul>
      <h2>Long cable runs</h2>
      <p>Low-voltage direct current loses a lot of power in a long cable unless the copper is very thick. There are two ways round it.</p>
      <ul>
        <li>Wire the panels in a higher-voltage string and put an MPPT controller close to the battery. The long run then carries high voltage and low current.</li>
        <li>Fit microinverters at the panels. They turn each panel's output into household alternating current, which travels far on ordinary cable.</li>
      </ul>
      <div data-block-type="caution" data-label="Microinverters stop in a power cut">Microinverters are made to feed the grid and switch off when the grid goes down. Off-grid, or in an outage, they work only with a battery inverter built to keep them running. On their own they are a poor choice for an outage system.</div>
      ${RULES_OF_THUMB}
    `,
  },
];
