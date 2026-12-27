/**
 * The Prepper Edition's household survival manual, built on the device as a real ZIM.
 *
 * Original text. It covers the ground of the 1979/1987 civil-defence manual
 * "Nuclear War Survival Skills" and updates it; no sentence or drawing is taken from it.
 * Figures are rough rules of thumb drawn from the sources named under each article's
 * "Sources" heading; some were read on 2026-12-22 and some written from memory of them,
 * and the first article tells the reader to check the source before relying on an exact one.
 * Not reviewed by a medical or radiation professional; the first article says so to the reader.
 */
import { buildStartPageArticle, buildZimBinary, START_PAGE_SLUG, ZimInputArticle } from '../lib/zimBinary';
import { PICTORIALS } from './fieldManualPictorials';
import { FIRST_AID_ARTICLES } from './fieldManualFirstAid';
import { POWER_ARTICLES } from './fieldManualPower';

export const FIELD_MANUAL_FILENAME = 'household_survival_manual_2026.zim';
const CHECKED = '2026-12-22';

const sources = (items: string[]) =>
  `<h2>Sources</h2><ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;

const articles: ZimInputArticle[] = [
  {
    slug: 'about-this-manual',
    title: 'About this manual and its limits',
    domain: 'Start Here',
    topic: 'About',
    kicker: 'Start here',
    html: `
      <p>This manual covers what a household can do in a nuclear emergency, a winter power cut, a long outage, an epidemic, and against hate crime, service-wide cyberattacks and online scams. It follows the subjects of the old civil-defence manual Nuclear War Survival Skills, written again from current official guidance.</p>
      <h2>How it was made</h2>
      <p>Each article ends with its sources. The numbers here, such as distances, times and doses, are rough rules of thumb drawn from those sources. A rough figure is better than none when you cannot look it up, but check the source itself before relying on an exact one. Where a subject has no official household guidance, the article says so instead of guessing.</p>
      <div data-block-type="caution" data-label="Rules of thumb, not professionally reviewed">No doctor or radiation specialist has reviewed this text, and not every figure was checked against its source. In an emergency, instructions from local officials come first. For a medical emergency call your emergency number.</div>
      <h2>What is not here</h2>
      <p>Building plans for shelters and home-made radiation meters are not included. The original manual has dimensioned drawings for those, and its 1987 edition may be freely copied.</p>
    `,
  },
  {
    slug: 'nuclear-first-minutes',
    title: 'Nuclear explosion: the first minutes',
    domain: 'Nuclear Emergency',
    topic: 'Immediate Actions',
    kicker: 'Nuclear emergency · Immediate actions',
    html: `
      <p>The rule for every radiation emergency is: get inside, stay inside, stay tuned. Material between you and the radiation is what protects you.</p>
      ${PICTORIALS.takeCover}
      <h2>If you have warning or see the flash</h2>
      <ul>
        <li>Take cover from the blast behind anything that might offer protection.</li>
        <li>If you are outside, lie face down to protect exposed skin from heat and flying debris.</li>
        <li>After the shockwave passes, go inside the nearest building as quickly as you can.</li>
      </ul>
      <h2>You have about ten minutes before fallout</h2>
      <p>After a detonation there are 10 minutes or more before fallout arrives. If a multi-storey building or a basement can be reached safely within a few minutes, go there at once. Brick and concrete buildings are safest. Underground car parks and subways also give good shelter.</p>
      <div data-block-type="caution" data-label="A car is not shelter">Being outdoors or inside a vehicle does not protect you from fallout. Get into a building.</div>
      <h2>What changed since "duck and cover"</h2>
      <p>The cover step is the same. What is new is the order after it: indoors within minutes, to the basement or the centre of the building, and stay put for the first day instead of trying to leave the area.</p>
      ${sources(['Ready.gov, Radiation Emergencies, ready.gov/radiation'])}
    `,
  },
  {
    slug: 'fallout-shelter-and-cleanup',
    title: 'Fallout: where to stay, how long, and getting clean',
    domain: 'Nuclear Emergency',
    topic: 'Sheltering',
    kicker: 'Nuclear emergency · Sheltering',
    html: `
      <p>Fallout is sand-like radioactive particles lifted by a ground burst. Its radiation drops quickly, becoming much less dangerous during the first 24 hours.</p>
      <h2>Where in the building</h2>
      <p>Go to the basement or the centre of a large building. Move away from windows and put as many walls as you can between you and the outside.</p>
      ${PICTORIALS.whereToShelter}
      <h2>How long</h2>
      <p>Stay in the most protective place for the first 24 hours, unless there is an immediate danger such as fire, a gas leak, collapse or serious injury, or officials say it is safe to leave. Federal planning guidance gives at least 12 to 24 hours.</p>
      <ul>
        <li>Turn off fans, air conditioners and forced-air heating that draw air from outside.</li>
        <li>Close windows, doors and fireplace dampers.</li>
        <li>Bring pets and service animals inside too.</li>
        <li>Listen to a battery or hand-crank radio for instructions.</li>
      </ul>
      <h2>If you were outside when fallout arrived</h2>
      <ul>
        <li>Take off your outer layer of clothing. This can remove up to 90% of the radioactive material. Do it gently so dust is not shaken loose.</li>
        <li>Shower or wash with soap and water. If you cannot, wipe uncovered skin and hair with a clean wet cloth.</li>
        <li>Do not use household cleaning wipes on skin. Hand sanitiser does not protect against radioactive material.</li>
        <li>Brush and wash pets that were outside.</li>
      </ul>
      <h2>Food and water</h2>
      <p>Food and drink that were inside a building are safe. Sealed containers that were outside are safe once the outside is wiped with a damp cloth; seal the cloth in a plastic bag away from people and pets. Do not eat garden produce or anything left uncovered outdoors until officials say so.</p>
      ${sources([
        'Ready.gov, Radiation Emergencies, ready.gov/radiation',
        'FEMA, Planning Guidance for Response to a Nuclear Detonation, third edition (2023), section 3.3',
      ])}
    `,
  },
  {
    slug: 'potassium-iodide',
    title: 'Potassium iodide (KI): what it does and the doses',
    domain: 'Nuclear Emergency',
    topic: 'Medicines',
    kicker: 'Nuclear emergency · Medicines',
    html: `
      <p>Potassium iodide protects one organ from one hazard: it stops the thyroid taking up radioactive iodine. It is not a general protection against radiation.</p>
      <div data-block-type="caution" data-label="Only when officials say so">Do not take KI in advance as a preventive. Take it when public health or emergency officials tell you to. More KI, or KI more often than recommended, gives no extra protection and can cause severe illness or death.</div>
      <h2>Doses the FDA recommends</h2>
      <ul>
        <li>Adults, including pregnant or breastfeeding women: 130 mg.</li>
        <li>Children and adolescents over 3 years through 18 years: 65 mg. Adolescents near adult size, over 70 kg (150 lb), take the adult 130 mg.</li>
        <li>Children over 1 month through 3 years: 32 mg.</li>
        <li>Infants from birth through 1 month: 16 mg.</li>
      </ul>
      <p>One dose protects for about 24 hours and is repeated daily only while the risk lasts and officials advise it. Repeat doses are not recommended for pregnant women and newborns unless no other protection is available. KI works best within 3 to 4 hours of exposure.</p>
      <h2>Who is treated first</h2>
      <p>Infants, children, and pregnant or breastfeeding women are at highest risk. Adults over 40 are advised to take KI only when the predicted thyroid exposure is very high.</p>
      <h2>Who should avoid it</h2>
      <p>People with a known iodine sensitivity, with dermatitis herpetiformis or hypocomplementemic vasculitis, or with nodular thyroid and heart disease should not take KI. People with multinodular goitre, Graves' disease or autoimmune thyroiditis need caution. A shellfish allergy does not by itself mean an iodine allergy.</p>
      ${sources(['US Food and Drug Administration, Frequently Asked Questions on Potassium Iodide (KI), content current as of 2022-03-24'])}
    `,
  },
  {
    slug: 'short-warning-hypersonics-emp-drones',
    title: 'Little or no warning: hypersonic weapons, EMP and drones',
    domain: 'Nuclear Emergency',
    topic: 'Newer Threats',
    kicker: 'Nuclear emergency · Newer threats',
    html: `
      <p>Cold War advice assumed sirens and many minutes of notice. Some newer weapons take that notice away, so the useful preparation is the kind that needs no warning.</p>
      <h2>Hypersonic weapons</h2>
      <p>The Congressional Research Service reports that hypersonic weapons can manoeuvre in flight and are detected later than ballistic missiles, which compresses the time for any decision or alert. For a household this means you may get no alert at all. Know now which room or nearby building you would go to, so the flash or the first alert is enough to act on.</p>
      <h2>Electromagnetic pulse (EMP)</h2>
      <p>An EMP is a burst of electromagnetic energy that can disrupt or damage electronics and the power grid. A nuclear weapon exploded at high altitude causes one, and a severe solar storm has a similar effect on the grid.</p>
      <p>We found no official guidance written for households on protecting electronics from EMP, and this manual gives none. What a household can plan for is the result: a long power cut with phones and networks down. Keep a battery or hand-crank radio, printed copies of what you need, and the outage supplies in the other articles here.</p>
      <h2>Drones</h2>
      <p>We found no official household guidance specific to drone attack in the sources used for this manual. The general rule for any explosion hazard outdoors still applies: get inside a sturdy building, away from windows, with walls between you and the outside.</p>
      ${sources([
        'Congressional Research Service, Hypersonic Weapons: Background and Issues for Congress, R45811 (updated August 2025)',
        'Cybersecurity and Infrastructure Security Agency, Electromagnetic Pulse and Geomagnetic Disturbance, cisa.gov',
        'Ready.gov, Radiation Emergencies, ready.gov/radiation',
      ])}
    `,
  },
  {
    slug: 'winter-cold-house-and-body',
    title: 'Winter: a cold house, hypothermia and frostbite',
    domain: 'Winter Survival',
    topic: 'Cold Injury',
    kicker: 'Winter survival · Cold injury',
    html: `
      <p>Winter storms can cut heat, power and communications for hours or days. The main killers are hypothermia, carbon monoxide from improvised heating, car crashes, and heart attacks from overexertion.</p>
      <h2>Before the storm</h2>
      <ul>
        <li>Keep out the cold with insulation, caulking and weather stripping, and learn how to keep pipes from freezing.</li>
        <li>Fit smoke alarms and carbon monoxide alarms with battery backup.</li>
        <li>Store supplies for several days without power, including medicines and what pets need.</li>
        <li>Keep spare batteries for radios and torches.</li>
      </ul>
      <div data-block-type="caution" data-label="Never heat with these">Do not heat a home with a gas stovetop or oven. Use generators, camp stoves and charcoal grills outdoors only, at least 20 feet from windows.</div>
      <h2>Dressing for the cold</h2>
      <p>Wear several loose layers, a hat, mittens or gloves, a scarf or mask over face and mouth, and a water-resistant coat and boots. Cover the nose, ears, cheeks, chin, fingers and toes; frostbite strikes these first.</p>
      <h2>Hypothermia</h2>
      <p>Signs in adults: shivering, exhaustion, confusion, fumbling hands, memory loss, slurred speech, drowsiness. In babies: bright red, cold skin and very low energy. It can happen above 40 °F (4 °C) if a person is wet. A body temperature below 95 °F (35 °C) is an emergency.</p>
      <ul>
        <li>Get the person into a warm room or shelter and remove wet clothing.</li>
        <li>Warm the centre of the body first: chest, neck, head and groin. Skin-to-skin contact under loose, dry blankets works.</li>
        <li>Give warm drinks if the person is awake. No alcohol. Nothing by mouth to an unconscious person.</li>
        <li>If the person seems to have no pulse or breathing, handle them gently, call for help and give CPR while warming continues. People who appear dead from cold have been revived.</li>
      </ul>
      <h2>Frostbite</h2>
      <p>Signs: redness or pain, then white or greyish-yellow skin that feels firm or waxy, and numbness.</p>
      <ul>
        <li>Put the area in water that is warm to the touch, or warm it with body heat.</li>
        <li>Do not rub or massage it.</li>
        <li>Do not use a fire, stove, radiator, heat lamp, heating pad or electric blanket: numb skin burns easily.</li>
        <li>Do not walk on frostbitten feet unless you must.</li>
      </ul>
      ${sources([
        'Ready.gov, Winter Weather, ready.gov/winter-weather',
        'Centers for Disease Control and Prevention, Preventing Hypothermia, reviewed 2026-08-25',
      ])}
    `,
  },
  {
    slug: 'winter-stranded-vehicle',
    title: 'Winter: stranded in a vehicle',
    domain: 'Winter Survival',
    topic: 'On the Road',
    kicker: 'Winter survival · On the road',
    html: `
      <p>Stay off the roads in a winter storm if you can. If you are trapped in your car, stay inside it.</p>
      <h2>Keep in the car all winter</h2>
      <ul>
        <li>Jumper cables, sand, a torch.</li>
        <li>Warm clothes and blankets.</li>
        <li>Bottled water and food that does not spoil.</li>
        <li>A full tank of fuel.</li>
      </ul>
      <h2>While you wait</h2>
      <ul>
        <li>Run the engine about 10 minutes each hour for heat.</li>
        <li>Open a window slightly for fresh air while it runs, and keep the exhaust pipe clear of snow.</li>
        <li>Make the car visible: tie a bright cloth to the aerial or door and switch on the inside light when the engine is running.</li>
      </ul>
      <div data-block-type="caution" data-label="Carbon monoxide">A blocked exhaust pipe fills the car with carbon monoxide. Check it each time before you start the engine.</div>
      ${sources([
        'Ready.gov, Winter Weather, ready.gov/winter-weather',
        'US National Weather Service, Winter Weather Safety, weather.gov/safety/winter',
      ])}
    `,
  },
  {
    slug: 'generator-dos-and-donts',
    title: 'Generators: dos and don\'ts',
    domain: 'Power',
    topic: 'Generators',
    kicker: 'Power · Generators',
    html: `
      <p>Generator exhaust contains carbon monoxide, a gas you cannot see or smell. One generator makes as much as hundreds of cars, and it can kill within minutes.</p>
      ${PICTORIALS.generatorPlacement}
      <h2>Do</h2>
      <ul>
        <li>Run it outdoors, at least 20 feet from windows, doors and attached garages.</li>
        <li>Have a working carbon monoxide alarm on every level of the home.</li>
        <li>Keep it dry and protected from rain and flooding.</li>
        <li>Connect appliances with heavy-duty extension cords.</li>
        <li>Let it cool before refuelling.</li>
        <li>Follow the maker's instructions.</li>
      </ul>
      <h2>Don't</h2>
      <ul>
        <li>Don't run it in a house, garage, basement, crawlspace or shed, even with the door open.</li>
        <li>Don't run it near a window or vent.</li>
        <li>Don't touch it, or anything plugged into it, when wet.</li>
        <li>Don't pour fuel onto a hot engine.</li>
        <li>Don't plug it into a wall socket to power the house. That sends power back up the line and can kill a repair worker. A transfer switch fitted by an electrician is the safe way.</li>
      </ul>
      <div data-block-type="caution" data-label="Signs of carbon monoxide poisoning">Headache, dizziness, weakness, upset stomach, vomiting, chest pain, confusion. Get everyone into fresh air at once and call for help.</div>
      ${sources([
        'Ready.gov, Power Outages (Generator Safety), ready.gov/power-outages',
        'US Consumer Product Safety Commission, Generators and Engine-Driven Tools',
        'American Red Cross, Safe Generator Use',
        'Centers for Disease Control and Prevention, Carbon Monoxide Poisoning',
      ])}
    `,
  },
  {
    slug: 'small-solar-and-batteries',
    title: 'Small solar and batteries: what they can really run',
    domain: 'Power',
    topic: 'Solar',
    kicker: 'Power · Solar',
    html: `
      <p>A folding panel and a battery pack now cover what most households need in an outage: phones, lights, a radio and small medical devices. They make no fumes and need no fuel, so they can be used indoors. They will not run a heater or a cooker.</p>
      <h2>Work out what you need</h2>
      <p>Energy is watts multiplied by hours. A 10-watt lamp for 5 hours uses 50 watt-hours. Add up each thing you must run for a day; that total is the battery size to look for, in watt-hours.</p>
      <h2>Work out what a panel gives</h2>
      <p>A panel's rating is its output in full, direct sun. Over a day it gives roughly its rated watts multiplied by the hours of full sun at your place and season, less losses. The US national laboratory calculator PVWatts assumes 14% losses by default and gives the sun hours for any address. Winter gives far fewer sun hours than summer, so size for winter.</p>
      <h2>Using it</h2>
      <ul>
        <li>Charge battery packs and power banks before a storm, not after.</li>
        <li>Keep the panel clear of snow and facing the sun.</li>
        <li>Read the battery's manual for its lowest charging temperature. Many lithium batteries must not be charged below freezing.</li>
        <li>Plug devices into the battery pack directly. Do not wire a pack into household sockets.</li>
      </ul>
      <h2>A worked example</h2>
      <p>Two phone charges at about 15 watt-hours each, a 10-watt lamp for 5 hours, a 5-watt radio for 4 hours and a 40-watt breathing machine for 8 hours come to about 420 watt-hours a day. A 100-watt panel with 2 hours of full winter sun gives about 170 watt-hours after losses. So this household needs roughly 250 to 300 watts of panel in winter, or it must run fewer things.</p>
      <h2>In an apartment</h2>
      <ul>
        <li>A folding panel on a balcony or hung outside a sunny window works. Tie it down so wind cannot take it.</li>
        <li>A panel behind window glass gives much less, often half or under. It is still better than nothing.</li>
        <li>A battery pack can also be charged from a car's 12-volt socket with the engine running outdoors.</li>
      </ul>
      <h2>Fixed panels: angle and shade</h2>
      <ul>
        <li>Face panels toward the equator: south in the northern half of the world.</li>
        <li>Tilt them at about your latitude. A steeper tilt, about 15 degrees more, gives more in winter and sheds snow.</li>
        <li>Shade on one corner of a panel can cut the output of the whole panel. Choose the spot by its winter shadows.</li>
      </ul>
      <h2>Batteries, controllers and wiring</h2>
      <ul>
        <li>Lead-acid batteries last only if you use about half of their rated capacity. They give off hydrogen while charging, so keep them in moving air and away from sparks.</li>
        <li>Lithium iron phosphate batteries let you use most of their capacity and last many more cycles. They cost more at the start.</li>
        <li>Never wire a panel straight to a battery. A charge controller goes between them. The type marked MPPT gets more from the panel, most of all in cold weather; the type marked PWM is cheaper.</li>
        <li>Low voltage means high current: 100 watts at 12 volts is more than 8 amps. Use short, thick wires and put a fuse on the positive wire close to the battery.</li>
      </ul>
      ${sources([
        'Ready.gov, Power Outages, ready.gov/power-outages',
        'National Renewable Energy Laboratory, PVWatts Calculator, pvwatts.nrel.gov',
      ])}
    `,
  },
  {
    slug: 'small-wind-and-improvised-generators',
    title: 'Small wind and improvised generators: when they help',
    domain: 'Power',
    topic: 'Wind',
    kicker: 'Power · Wind',
    html: `
      <p>Wind is harder to use than sun. Buy solar first. A small wind turbine earns its place where winter is dark but windy and the site is open, and it pairs well with solar because wind often blows when the sun does not shine.</p>
      <h2>How much power is in the wind</h2>
      <p>Power rises with the cube of wind speed: twice the wind gives about eight times the power. It also rises with the square of the blade span. A turbine with blades 1.2 metres (4 feet) across gives about 25 watts in an 11 mph (5 m/s) breeze and about 200 watts in a 22 mph (10 m/s) wind. Light winds give almost nothing, whatever the label on the box says.</p>
      <h2>Where a turbine works</h2>
      <ul>
        <li>The US Department of Energy lists an average yearly wind speed of at least 10 mph (4.5 m/s) among the conditions for a small wind system.</li>
        <li>Its rule of thumb for the tower: the bottom of the blades at least 30 feet (9 metres) above anything within 300 feet (90 metres).</li>
        <li>Air near roofs, balconies and trees is rough and slow. A turbine fixed to a building gives little and shakes the building. In an apartment, put the money into solar.</li>
      </ul>
      <h2>What a wind system must have</h2>
      <ul>
        <li>A charge controller made for wind, with a dump load: a heater that takes the power when the battery is full.</li>
        <li>A brake switch that stops the blades before a storm or before you work on it.</li>
        <li>A fuse on the positive wire close to the battery.</li>
        <li>Most small turbines make alternating current that changes with the wind. A rectifier turns it into direct current for the battery. Many controllers take a solar panel and a turbine together.</li>
      </ul>
      <div data-block-type="caution" data-label="Never let a turbine spin free">A turbine with nothing connected speeds up until it breaks. Do not unplug it from the battery or controller while the wind blows. Stop it with the brake first. Stay out of the line of the blades.</div>
      <h2>A car alternator in a pinch</h2>
      <p>A car alternator does make 12-volt power, but it suits a fast, strong drive and not a small wind rotor.</p>
      <ul>
        <li>It gives little until it turns at well over 1,000 turns a minute. A small wind rotor turns a few hundred. A belt or gears can step the speed up, and each costs power.</li>
        <li>It needs a few amps from the battery to make its magnetic field, even when it is producing nothing. Wire that feed through a switch, or it will drain the battery in calm air.</li>
        <li>It works better driven by a small engine, by a water wheel with a step-up belt, or by pedals for short spells. A fit adult can hold about 75 to 100 watts at the pedals; expect less at the battery.</li>
      </ul>
      <h2>Better things to scavenge</h2>
      <p>Motors with permanent magnets make power at low speed and need no feed from the battery. Three common ones are a treadmill motor, the hub motor of an electric bicycle, and the motor of a direct-drive washing machine. Each still needs a rectifier or a blocking diode, a charge controller and a fuse.</p>
      <p>No official household guidance covers alternators or scavenged motors. This part is general electrical practice. Treat it as a starting point and test at low power first.</p>
      ${sources([
        'US Department of Energy, WindExchange, Small Wind Guidebook, energy.gov',
      ])}
    `,
  },
  ...POWER_ARTICLES,
  {
    slug: 'quick-buys-on-a-small-budget',
    title: 'Quick buys on a small budget',
    domain: 'Supplies',
    topic: 'Basic Kit',
    kicker: 'Supplies · Basic kit',
    html: `
      <p>Most of the official emergency kit is ordinary goods a discount or dollar store sells. Buy a few each trip.</p>
      <h2>From the official kit list</h2>
      <ul>
        <li>Water: one gallon per person per day, for several days.</li>
        <li>Food that does not spoil, for several days, and a manual can opener.</li>
        <li>Torch and extra batteries.</li>
        <li>First aid kit.</li>
        <li>Whistle, to signal for help.</li>
        <li>Dust masks.</li>
        <li>Plastic sheeting and duct tape.</li>
        <li>Moist towelettes, rubbish bags and ties, for sanitation.</li>
        <li>Wrench or pliers, to turn off utilities.</li>
        <li>Local paper maps.</li>
        <li>Phone chargers and a backup battery.</li>
      </ul>
      <h2>Worth paying more for</h2>
      <ul>
        <li>A battery or hand-crank radio that receives weather alerts.</li>
        <li>Carbon monoxide alarms with battery backup, one per level of the home.</li>
        <li>Plain unscented bleach for disinfecting water (see the water article for the amounts).</li>
      </ul>
      <h2>For a radiation emergency, add</h2>
      <ul>
        <li>A spare change of clothes for each person.</li>
        <li>A rubbish bag for contaminated clothing.</li>
        <li>Sealed food, water and medicine.</li>
      </ul>
      ${sources([
        'Ready.gov, Build A Kit, ready.gov/kit',
        'Ready.gov, Radiation Emergencies, ready.gov/radiation',
      ])}
    `,
  },
  {
    slug: 'water-and-food-in-an-outage',
    title: 'Safe water and food when services fail',
    domain: 'Supplies',
    topic: 'Water & Food',
    kicker: 'Supplies · Water and food',
    html: `
      <p>Store one gallon of water per person per day. When stored water runs out, make other water safe before drinking it.</p>
      <h2>Boiling</h2>
      <p>Bring clear water to a rolling boil for 1 minute. Above 5,000 feet (about 1,500 m), boil for 3 minutes. Let it cool before drinking.</p>
      <h2>Bleach, when you cannot boil</h2>
      <p>Use regular unscented household bleach.</p>
      <ul>
        <li>6% bleach: 8 drops per gallon of water.</li>
        <li>8.25% bleach: 6 drops per gallon of water.</li>
        <li>Double the amount if the water is cloudy, coloured or very cold.</li>
        <li>Stir and let it stand for 30 minutes. It should smell faintly of chlorine. If it does not, repeat the dose and wait another 15 minutes.</li>
      </ul>
      <div data-block-type="caution" data-label="What disinfecting does not fix">Boiling and bleach kill germs. They do not remove chemicals, fuel or radioactive material. Use sealed or covered indoor water for those cases.</div>
      <h2>Food in a power cut</h2>
      <ul>
        <li>Keep the fridge and freezer closed. A fridge keeps food cold for about 4 hours; a full freezer holds its temperature for about 48 hours.</li>
        <li>Check with a thermometer. Throw out food that has been at 40 °F (4 °C) or warmer for 2 hours or more, or that looks or smells wrong.</li>
        <li>If power is out for more than a day, discard medicine that needs refrigeration unless its label says otherwise, and ask a doctor or pharmacist for a new supply.</li>
      </ul>
      ${sources([
        'US Environmental Protection Agency, Emergency Disinfection of Drinking Water',
        'Ready.gov, Power Outages, ready.gov/power-outages',
        'Ready.gov, Build A Kit, ready.gov/kit',
      ])}
    `,
  },
  {
    slug: 'epidemic-measures-at-home',
    title: 'Epidemic and pandemic measures at home',
    domain: 'Health',
    topic: 'Infectious Disease',
    kicker: 'Health · Infectious disease',
    html: `
      <p>For illnesses that spread through the air, the measures that work at home are the same from one outbreak to the next. Official advice for a specific new disease may add to them; follow it when it comes.</p>
      <h2>When someone is sick</h2>
      <ul>
        <li>Stay home and away from others.</li>
        <li>Go back to normal activities when, for at least 24 hours, symptoms are getting better overall and there has been no fever without fever-reducing medicine.</li>
        <li>For the next 5 days take extra care around others: wear a mask, keep distance, bring in fresh air and wash hands often.</li>
      </ul>
      <h2>Every day during an outbreak</h2>
      <ul>
        <li>Wash hands with soap and water for at least 20 seconds. If there is no soap and water, use a hand sanitiser with at least 60% alcohol.</li>
        <li>Bring in outdoor air, or filter indoor air, where people gather.</li>
        <li>Wear a well-fitting mask in crowded indoor places.</li>
        <li>Keep vaccinations up to date.</li>
      </ul>
      <h2>Supplies</h2>
      <p>Keep several days of food, water and regular medicines so that a sick household can stay home, along with masks, soap, a thermometer and fever medicine.</p>
      <div data-block-type="caution" data-label="Get emergency care for">Trouble breathing, chest pain, new confusion, or lips or face turning blue or grey.</div>
      ${sources([
        'Centers for Disease Control and Prevention, Respiratory Virus Guidance',
        'Centers for Disease Control and Prevention, About Handwashing',
      ])}
    `,
  },
  ...FIRST_AID_ARTICLES,
  {
    slug: 'hate-crime-and-threats',
    title: 'Hate crime and threats from extremist groups',
    domain: 'Personal Safety',
    topic: 'Hate Crime',
    kicker: 'Personal safety · Hate crime',
    html: `
      <p>A hate crime is an ordinary offence, such as assault, arson or vandalism, committed because of bias against the victim's race, colour, religion, national origin, sex, disability, sexual orientation, gender or gender identity. Hate crimes are meant to intimidate a whole community, so reporting one protects more than the person attacked.</p>
      <h2>If you are in danger now</h2>
      <p>Call your emergency number and get to a safe place with other people.</p>
      <h2>Reporting in the United States</h2>
      <ul>
        <li>First report the crime to state or local police.</li>
        <li>Then report it to the FBI: call 1-800-CALL-FBI (1-800-225-5324) or use tips.fbi.gov. You can remain anonymous.</li>
        <li>Not every hate incident is a crime, and it is still worth reporting.</li>
      </ul>
      <h2>Keep a record</h2>
      <p>Write down what happened, when and where, and who saw it, while you remember it. Keep messages, photographs and damaged items as they are; police may ask for them.</p>
      <p>Outside the United States, report to local police; the definitions and the agencies differ by country.</p>
      ${sources([
        'Federal Bureau of Investigation, Hate Crimes, fbi.gov/investigate/civil-rights/hate-crimes',
        'US Department of Justice, Report a Hate Crime, justice.gov/hatecrimes',
      ])}
    `,
  },
  {
    slug: 'cyberattack-on-services',
    title: 'Cyberattack and cyberwarfare: when services go down',
    domain: 'Digital Safety',
    topic: 'Service Outages',
    kicker: 'Digital safety · Service outages',
    html: `
      <p>An attack on power, water, banking or phone systems reaches a household as an outage. You cannot stop it from home, but the same supplies that carry you through a storm carry you through this.</p>
      <h2>What an outage can do</h2>
      <ul>
        <li>Disrupt communications, water and transport.</li>
        <li>Close shops, fuel stations, cash machines and banks.</li>
        <li>Spoil food and stop medical devices that need power.</li>
      </ul>
      <h2>Prepare for it</h2>
      <ul>
        <li>List what you own that needs electricity, and plan batteries or another power source for the things you cannot do without.</li>
        <li>Keep a battery or hand-crank radio; it works when phones and internet do not.</li>
        <li>Keep some cash, since card payments and cash machines may be down.</li>
        <li>Keep paper copies of phone numbers, prescriptions and important documents.</li>
        <li>Ask your doctor for a plan for powered medical devices and refrigerated medicine.</li>
      </ul>
      <p>The water, food, generator and solar articles in this manual cover the rest.</p>
      ${sources(['Ready.gov, Power Outages, ready.gov/power-outages', 'Ready.gov, Build A Kit, ready.gov/kit'])}
    `,
  },
  {
    slug: 'personal-digital-practices',
    title: 'Protecting your accounts in the age of AI and quantum claims',
    domain: 'Digital Safety',
    topic: 'Accounts & Scams',
    kicker: 'Digital safety · Accounts and scams',
    html: `
      <p>Whatever the newest technology is called, most break-ins still start the same way: a stolen password or a message that tricks you. Four habits stop most of them.</p>
      <h2>The four steps for everyone</h2>
      <ul>
        <li>Use strong passwords, a different one for each account.</li>
        <li>Use a password manager to keep them, and turn on multifactor authentication (a code, an authenticator app or a fingerprint as well as the password).</li>
        <li>Learn to spot phishing: messages that push you to open an attachment or hand over personal information. Report and delete them.</li>
        <li>Install software updates when they are offered.</li>
      </ul>
      <h2>AI voice-cloning scams</h2>
      <p>A scammer needs only a short clip of someone's voice to copy it, then calls as a relative in trouble who needs money now.</p>
      <ul>
        <li>Do not trust the voice. Resist the pressure to act at once.</li>
        <li>Hang up and call the person on a number you know is theirs.</li>
        <li>If you cannot reach them, call another family member or friend, even if the caller asked for secrecy.</li>
        <li>You can also ask something only the real person would know.</li>
        <li>In the United States, report scams at ReportFraud.ftc.gov.</li>
      </ul>
      <h2>Quantum computers</h2>
      <p>Researchers are working on quantum computers that could break the encryption used online today. Encryption built to resist them already exists: the US standards body NIST published three finished standards in August 2024 and told system administrators to start moving to them. Nothing in this needs special products at home. The new encryption arrives through ordinary software updates, which is one more reason to install them.</p>
      ${sources([
        'Cybersecurity and Infrastructure Security Agency, Secure Our World / Cybersecurity Awareness Month, cisa.gov',
        'Federal Trade Commission, Scammers Use Fake Emergencies To Steal Your Money, consumer.ftc.gov',
        'National Institute of Standards and Technology, NIST Releases First 3 Finalized Post-Quantum Encryption Standards, 2024-08-13',
      ])}
    `,
  },
];

/** The manual as a ZIM v6 file, built on the device so first launch needs no network. */
export function buildFieldManualZimBytes(owner: { publisher: string; copyright: string }): {
  filename: string;
  bytes: Uint8Array;
} {
  const start = buildStartPageArticle({
    intro:
      'Pick what you need now. The subjects are in order of urgency, with what keeps someone alive first.',
    order: [
      ['Nuclear Emergency', 'Nuclear emergency'],
      ['Winter Survival', 'Cold and winter'],
      ['Supplies', 'Water, food and supplies'],
      ['Health', 'Health'],
      ['Power', 'Power'],
      ['Personal Safety', 'Personal safety'],
      ['Digital Safety', 'Digital safety'],
      ['Start Here', 'About this manual'],
    ],
    articles,
  });
  const bytes = buildZimBinary({
    mainPageSlug: START_PAGE_SLUG,
    name: 'household_survival_manual_2026',
    title: 'Household Survival Manual · Nuclear, Winter, Power, Health & Digital Safety',
    description:
      'Original text compiled from current official guidance, with sources named in each article. Not professionally reviewed.',
    language: 'en',
    creator: owner.publisher,
    license: 'All rights reserved',
    attribution: owner.copyright,
    date: CHECKED,
    articles: [start, ...articles],
  });
  return { filename: FIELD_MANUAL_FILENAME, bytes };
}
