// The service pages a new site starts with, grouped the way customers look for them. Each page answers a different search.
// A niche that is not here gets its plan from the AI writer. Lines are: page name | what to tell us or what the page covers.
const plan = (match, groups) => ({
  match,
  services: Object.entries(groups).flatMap(([group, lines]) => lines.map((line) => {
    const [title, text] = line.split(' | ')
    return { title, text, group }
  })),
})

export const nichePlans = [
  plan(/\bsewer|septic|\bdrain/i, {
    'Repair and replace': [
      'Sewer Line Repair | Tell us which drains back up and how old the house is.',
      'Sewer Line Replacement | For pipes that are crushed, collapsed or worn out along their length.',
      'Trenchless Sewer Repair | Fixes many pipes without digging up the whole yard.',
      'Sewer Pipe Lining | A new pipe is formed inside the old one.',
      'Pipe Bursting | Pulls a new pipe through while it breaks the old one apart.',
      'Main Line Replacement | The line from the house to the city connection. It usually needs a permit.',
    ],
    'Clogs and cleaning': [
      'Sewer Line Cleaning | Tell us when it last backed up and what was done.',
      'Hydro Jetting | High-pressure water clears grease and buildup. Old pipe should be checked first.',
      'Main Drain Clog Removal | More than one slow drain points to the main line.',
      'Tree Root Removal | Roots come back, so ask about the pipe itself too.',
    ],
    'Find the problem': [
      'Sewer Camera Inspection | See the inside of the pipe before you choose a repair.',
      'Sewer Line Locating | Marks where the pipe runs and how deep it is.',
      'Sewer Odor Inspection | Sewer gas can be harmful, so open windows and leave if it is strong.',
      'Sewer Inspection for Home Buyers | Have it done before the inspection period ends.',
      'Emergency Sewer Backup Service | Stop using water and keep people and pets away from the spill.',
    ],
  }),
  plan(/\b(?:sand|abrasive|media|dustless|soda|shot)[\s-]*blast/i, {
    'Metal and equipment': [
      'Metal Sandblasting | Strip rust, scale and old coatings from steel before it is primed or painted.',
      'Rust Removal | Tell us how deep the rust goes and whether the piece can be moved.',
      'Trailer and Truck Frame Blasting | Share the length of the frame and what coating goes on next.',
      'Auto and Classic Car Blasting | Body panels need a gentler media than frames, so tell us which parts need work.',
      'Heavy Equipment Blasting | List the machine, its size, and where it is parked.',
    ],
    'Homes and buildings': [
      'Concrete Blasting | Take paint, sealer or stains off a slab, or roughen it so a new coating holds.',
      'Brick and Masonry Blasting | Older brick can be soft, so a small test patch comes first.',
      'Wood and Log Home Blasting | Remove old stain from logs, beams and decks without heavy sanding.',
      'Paint Removal | Tell us the surface, the number of coats, and the age of the building.',
      'Swimming Pool Blasting | Prepare a drained pool shell for new plaster or paint.',
    ],
    'Ways we work': [
      'Mobile Sandblasting | The equipment comes to you, which helps when the piece is too big to haul.',
      'Dustless Blasting | Water mixed with the media keeps dust down near homes and businesses.',
      'Soda Blasting | A softer media for thin metal, fiberglass and surfaces that scratch.',
      'Industrial Surface Preparation | Share the blast standard or coating spec your project calls for.',
      'Graffiti Removal | Send a photo and tell us what the wall is made of.',
    ],
  }),
  plan(/\bpest|extermina|termite|rodent|bed\s*bug/i, {
    'Insects': [
      'Ant Control | Tell us where the trail starts and whether the ants are inside, outside or both.',
      'Cockroach Control | Share which rooms you see them in and whether it is a house or an apartment.',
      'Bed Bug Treatment | Note which rooms have bites or stains and what you have already tried.',
      'Termite Inspection and Treatment | Mud tubes, hollow wood and discarded wings are worth a look.',
      'Spider Control | Describe what you saw and where the webs are.',
      'Flea and Tick Treatment | Tell us about pets, carpet and the yard.',
      'Wasp and Hornet Nest Removal | Share how high the nest is and how close it is to a door.',
      'Mosquito Control | Point out standing water, shade and the areas you use most.',
    ],
    'Rodents and wildlife': [
      'Mouse Control | Droppings, scratching and chewed food bags help show where they get in.',
      'Rat Control | Tell us whether the signs are in the attic, the walls or outdoors.',
      'Rodent Entry Point Sealing | Closing the gaps matters as much as trapping.',
    ],
    'Plans and properties': [
      'Home Pest Inspection | A visit to find what you have, where it nests and how it gets in.',
      'Recurring Pest Control | Regular visits for homes where the same pests keep coming back.',
      'Commercial Pest Control | Restaurants, offices and warehouses each need a different schedule.',
      'Move-In Pest Inspection | Check a home before the furniture goes in.',
    ],
  }),
  plan(/\bdry\s*wall|sheet\s*rock|plaster/i, {
    'Repairs': [
      'Drywall Hole Repair | Send the size of the hole and a photo of the wall around it.',
      'Drywall Crack Repair | Tell us whether the crack has grown or comes back after patching.',
      'Water Damaged Drywall Repair | The leak has to be fixed first, so tell us where the water came from.',
      'Ceiling Drywall Repair | Share the ceiling height and whether it is sagging.',
      'Nail Pop and Seam Repair | Common as a house settles, and best done before you repaint.',
      'Drywall Corner Repair | Tell us about dents, loose corner bead or chipped edges.',
    ],
    'Finishing': [
      'Drywall Texture Matching | A close photo of the wall helps match orange peel, knockdown or smooth.',
      'Popcorn Ceiling Removal | Older ceilings may need an asbestos test before anyone scrapes.',
      'Drywall Taping and Mudding | For panels that are hung but not finished.',
      'Skim Coating | Smooth out rough, patched or heavily textured walls.',
      'Plaster Repair | Older plaster behaves differently from drywall, so tell us the age of the home.',
    ],
    'New work': [
      'Drywall Installation | Share the room size, ceiling height and whether insulation is in.',
      'Garage Drywall | Shared walls and ceilings can have fire rating rules to follow.',
      'Basement Drywall | Moisture comes first, so tell us about any damp spots.',
      'Commercial Drywall | For offices, shops and tenant improvements.',
    ],
  }),
  plan(/\btires?\b|flat\s*(?:tire|repair)/i, {
    'Roadside tire help': [
      'Mobile Tire Repair | Tell us where the vehicle is and what the tire looks like.',
      'Flat Tire Change | Check that you have a spare and the wheel lock key.',
      'Tire Plug and Patch | Tread punctures can often be fixed, sidewall damage usually cannot.',
      'Mobile Tire Replacement | Read us the size from the sidewall, such as 225/65R17.',
      'Spare Tire Installation | Tell us if the spare is under the vehicle or in the trunk.',
      'Tire Inflation | A tire that keeps losing air needs a look, not only a top up.',
    ],
    'Truck and commercial': [
      'Semi Truck Tire Repair | Share your mile marker, the axle position and the tire size.',
      'Trailer Tire Repair | Tell us whether the trailer is loaded.',
      'RV Tire Service | RV tires age out before the tread wears, so share the date code.',
      'Fleet Tire Service | For work vans, trucks and trailers at your yard.',
    ],
    'Care and checks': [
      'Tire Rotation | Evens out wear between the front and rear.',
      'Wheel Balancing | Shaking at highway speed is the usual sign.',
      'TPMS Sensor Service | For a tire pressure light that stays on.',
      'Stuck Lug Nut Removal | Tell us if the nut is rounded, seized or has a lost key.',
      'Motorcycle Tire Service | Share the make, model and which wheel.',
    ],
  }),
  plan(/\broad\s*side|tow(?:ing)?\b|jump\s*start|lock\s*out/i, {
    'Get moving again': [
      'Jump Start Service | Tell us where you are and whether the lights still come on.',
      'Mobile Battery Replacement | Share the make, model and year so the right battery comes along.',
      'Flat Tire Change | Let us know if you have a spare.',
      'Fuel Delivery | Tell us gas or diesel, and never the wrong one.',
      'Car Lockout Service | Share the vehicle and whether the keys are inside.',
      'Mobile Tire Repair | For a slow leak or a nail when there is no spare.',
    ],
    'Towing and recovery': [
      'Towing Service | Share the vehicle, where it is and where it needs to go.',
      'Winch Out Service | For a vehicle stuck in mud, sand, snow or a ditch.',
      'Flatbed Towing | Suits all-wheel drive, low cars and vehicles that do not roll.',
      'Motorcycle Towing | Tell us the bike and whether it rolls.',
      'Accident Towing | Get to a safe spot first, then call.',
    ],
    'Mobile repair': [
      'Mobile Mechanic | Describe the noise, the warning light and what happened last.',
      'Alternator Replacement | A battery that dies again soon after a jump can point here.',
      'Starter Replacement | One click and no crank is a common sign.',
      'Truck Roadside Service | For work trucks, box trucks and semis.',
    ],
  }),
  plan(/\b(?:water[\s-]+heaters?|hot[\s-]+water)\b/i, {
    'Repair': [
      'Water Heater Repair | Describe the issue, the age of your unit, and whether it is leaking or has stopped heating.',
      'No Hot Water | Tell us whether it runs on gas or electricity and whether anything tripped.',
      'Leaking Water Heater | Turn off the water to the tank if you can do it safely, then call.',
      'Gas Water Heater Repair | If you smell gas, leave and call the gas company first.',
      'Electric Water Heater Repair | Elements, thermostats and breakers are the usual suspects.',
      'Pilot Light Repair | Tell us whether it will not light or will not stay lit.',
      'Thermostat and Element Replacement | For water that is too hot, too cool or runs out fast.',
    ],
    'Replacement': [
      'Water Heater Replacement | Ask about sizes, fuel types, and what removal and installation include.',
      'Tankless Water Heater Installation | Share how many showers run at once and your fuel type.',
      'Hybrid Heat Pump Water Heaters | They need room and air around them, so tell us where the unit sits.',
      'Same Size Tank Swap | The simplest change when your tank is the right size.',
      'Commercial Water Heaters | For restaurants, salons, laundries and apartments.',
    ],
    'Care': [
      'Water Heater Flush | Clears out the sediment that makes a tank rumble.',
      'Anode Rod Replacement | A small part that protects the tank from rust.',
      'Expansion Tank Installation | Takes up pressure in closed plumbing systems.',
    ],
  }),
  plan(/\bport(?:a|able)[\s-]*(?:potty|potties|toilets?|restrooms?)|restroom trailer/i, {
    'Events': [
      'Wedding Restroom Rentals | Share the guest count, the hours and whether the site has power.',
      'Event Porta Potty Rentals | Tell us the crowd size, the hours and if alcohol is served.',
      'Restroom Trailer Rentals | Flushing toilets and sinks for a nicer setting.',
      'Festival and Concert Toilets | Larger crowds need service during the event.',
      'Party Porta Potty Rentals | Keep guests out of the house at a backyard party.',
    ],
    'Work sites': [
      'Construction Site Porta Potties | Share the crew size and how long the job runs.',
      'Long-Term Porta Potty Rentals | Weekly service for jobs that last months.',
      'Disaster Relief Porta Potties | For shelters and cleanup crews after a storm or a fire.',
      'Farm and Agricultural Toilets | Trailer units can move with the crew.',
      'Emergency Porta Potty Delivery | For a water shutoff, a sewer backup or a storm.',
    ],
    'Units and extras': [
      'Accessible Porta Potties | Wider doors and flat floors for wheelchair users and families.',
      'Handwashing Station Rentals | Soap, water and towels without plumbing.',
      'Deluxe Flushing Units | A step up from the standard unit.',
      'Holding Tank Rentals | For job trailers that have a bathroom but no sewer.',
      'Porta Potty Cleaning Service | Pumping, washing and restocking on a schedule.',
    ],
  }),
  plan(/\bconcrete|cement\b/i, {
    'New concrete': [
      'Concrete Driveways | Share the length, the width and what is there now.',
      'Concrete Patios | Tell us the size and how people will get to it from the house.',
      'Stamped Concrete | Bring a photo of the pattern and color you like.',
      'Concrete Slabs | Tell us what will sit on it, such as a shed, a shop or a hot tub.',
      'Concrete Sidewalks and Walkways | City sidewalks can need a permit.',
      'Concrete Steps | Share the height from the ground to the door.',
      'Concrete Foundations | Have your plans or engineer’s drawings ready.',
    ],
    'Repair': [
      'Concrete Repair | Send photos of the damage and tell us when it started.',
      'Concrete Crack Repair | Note whether the crack is growing or one side sits higher.',
      'Concrete Leveling | Raise a sunken slab without replacing it.',
      'Driveway Replacement | For slabs too broken to patch.',
      'Concrete Resurfacing | A new surface for a slab that is worn but sound.',
    ],
    'Finish and removal': [
      'Concrete Sealing | Helps against water, salt and stains.',
      'Concrete Cutting | For doorways, drains and plumbing trenches.',
      'Concrete Removal | Share the size, the thickness and the truck access.',
    ],
  }),
  plan(/\bcabinet(?:s|ry)?\b/i, {
    'Kitchens': [
      'Cabinet Design | Start with room dimensions, appliance locations, and what you want your storage to do.',
      'Cabinet Installation | Share details about existing cabinetry, room access, and the finish you have in mind.',
      'Custom Kitchen Cabinets | Built to your walls, ceiling height and appliances.',
      'Kitchen Cabinet Replacement | Tell us if the counters and floor are staying.',
      'Kitchen Island Cabinets | Leave room to walk and open the dishwasher.',
      'Pantry Cabinets | Share what you store and how deep the space is.',
    ],
    'Update what you have': [
      'Cabinet Refacing | New doors and fronts on boxes that are still solid.',
      'Cabinet Painting and Refinishing | Tell us the material and the finish on it now.',
      'Cabinet Door Replacement | Count the doors and drawers first.',
      'Cabinet Repair | Loose hinges, broken slides and water damage.',
      'Soft-Close Hinges and Drawers | A small change that you notice every day.',
    ],
    'Other rooms': [
      'Bathroom Vanities | Share the width, the plumbing location and the number of sinks.',
      'Laundry Room Cabinets | Keep access to the valves and vents.',
      'Built-In Shelving | For living rooms, offices and closets.',
      'Garage Cabinets | Tell us what you need to lock away or keep off the floor.',
    ],
  }),
  plan(/\b(?:tree[\s-]+(?:removal|trimming|pruning|services?|care)|arborist|stump)\b/i, {
    'Tree work': [
      'Tree Removal | Share the approximate size, condition, and access around the tree.',
      'Tree Trimming | Describe the branches you are concerned about and what is directly below them.',
      'Tree Pruning | The right season depends on the species.',
      'Dead Tree Removal | Dead wood is brittle, so keep people away from it.',
      'Palm Tree Trimming | Share the height and how many palms.',
      'Large Tree Removal | Tell us about nearby roofs, fences and lines.',
    ],
    'Urgent and storm': [
      'Emergency Tree Service | If a tree is on a power line, stay back and call the utility first.',
      'Storm Damage Cleanup | Photos before cleanup can help with an insurance claim.',
      'Fallen Tree Removal | Tell us what it landed on and whether the road is blocked.',
    ],
    'Ground and lot': [
      'Stump Grinding | Include the width of the stump and the narrowest access point to the yard.',
      'Stump Removal | For spots where you plan to build or replant.',
      'Land Clearing | Share the lot size and what will go there.',
      'Brush Removal | Helps with access and fire risk.',
      'Tree Health Assessment | Describe leaf loss, mushrooms, cracks or a new lean.',
      'Tree Cabling and Bracing | Supports a split or heavy limb worth keeping.',
    ],
  }),
]

export const planFor = (keyword) => nichePlans.find((item) => item.match.test(keyword || ''))?.services || null

export const withIds = (services) => services.map((service, index) => ({ ...service, id: `service-${index + 1}` }))

export const MAX_SERVICES = 40

// Adds planned pages to a draft. Pages that are already there keep their text and their order.
export function addPlan(draft, services, newId = () => crypto.randomUUID()) {
  const plain = (title) => String(title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const have = new Map(draft.services.map((service) => [plain(service.title), service]))
  const groups = new Map(services.map((service) => [plain(service.title), service.group]))
  const kept = draft.services.map((service) => ({ ...service, group: service.group || groups.get(plain(service.title)) || '' }))
  const added = services.filter((service) => !have.has(plain(service.title))).map((service) => ({ ...service, id: newId() }))
  return { ...draft, services: [...kept, ...added].slice(0, MAX_SERVICES) }
}
