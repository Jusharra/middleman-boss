// A starting design for each kind of niche. Any phone-driven service that goes to the customer fits, not only home repair. Each has its own layout, colors, type, section order and first words. All of it can be changed later.
import { nichePlans } from './nichePlans.js'

const look = (id, sample, name, label, layout, order, intro, question, answer) => ({
  id, name, label, categories: ['Business', 'Layouts'], palette: id, layout, look: id, order,
  matches: sample instanceof RegExp ? sample : nichePlans.find((item) => item.match.test(sample)).match,
  headline: (place, keyword) => `${keyword} in ${place}`, intro, faq: { question, answer },
})

export const tradeLooks = [
  look('sewer', 'sewer', 'Main Line', 'Sewer, septic and drain work', 'split', ['services', 'questions', 'written', 'stats', 'case', 'project'],
    'More than one slow drain usually means the trouble is in the main line. Tell us which drains back up and when it started.',
    'What should I do before someone comes out?', 'Stop running water, keep people and pets away from any spill, and note which drains are backing up.'),
  look('blasting', 'sandblasting', 'Bare Metal', 'Sandblasting and surface prep', 'project', ['project', 'services', 'written', 'case', 'stats', 'questions'],
    'Tell us what you need stripped, how big it is, and what coating goes on next. A photo helps more than a long description.',
    'What do you need to know for a price?', 'The size of the piece, what is on it now, where it is, and what it should look like when it is done.'),
  look('pest', 'pest control', 'Clear Home', 'Pest, termite and rodent control', 'canopy', ['questions', 'services', 'written', 'stats', 'case', 'project'],
    'Not sure what you saw? That is fine. Tell us where you saw it, what time of day, and about how many.',
    'I do not know what kind of pest it is. Can I still call?', 'Yes. Say where you saw it and what it looked like. A photo taken from a safe distance helps.'),
  look('drywall', 'drywall', 'Smooth Wall', 'Drywall and plaster', 'starter', ['project', 'services', 'case', 'written', 'questions', 'stats'],
    'Hole, crack or water stain? Tell us which room it is in and roughly how big it is, and add a photo if you can.',
    'What helps with a drywall estimate?', 'The size of the damage, whether it is a wall or a ceiling, if it ever got wet, and the texture you have now.'),
  look('tire', 'tire repair', 'Back Rolling', 'Mobile tire service', 'response', ['services', 'written', 'questions', 'case', 'stats', 'project'],
    'Flat tire? Get somewhere safe first. Then tell us where you are, what you drive, and whether you have a good spare.',
    'What should I tell you about my tire?', 'Your location, your vehicle, which tire it is, and the size printed on its side if you can read it safely.'),
  look('roadside', 'roadside', 'Night Shoulder', 'Roadside help and towing', 'response', ['questions', 'services', 'written', 'case', 'project', 'stats'],
    'Stuck? Turn on your hazard lights and get away from traffic. Then tell us where you are and what the car is doing.',
    'I do not know exactly where I am. What should I say?', 'Share the road name, the direction you were going, and the nearest exit, mile marker or business.'),
  look('potty', 'porta potty', 'Fresh Grounds', 'Portable toilets and restroom trailers', 'split', ['services', 'case', 'questions', 'project', 'written', 'stats'],
    'Tell us the date, the place, and about how many people are coming. We can talk through how many units make sense.',
    'How do I know how many units I need?', 'Start with the number of guests, how many hours they will be there, and whether food or drinks are served.'),
  look('concrete', 'concrete', 'Set in Stone', 'Concrete and flatwork', 'project', ['project', 'case', 'services', 'stats', 'written', 'questions'],
    'Driveway, patio or slab? Share the rough size, what is there now, and how a truck can get to it.',
    'What helps with a concrete estimate?', 'The length and width, whether old concrete has to come out, the slope, and how close a truck can get.'),
  look('event', /\b(?:event|party|wedding|bounce|bouncy|inflatable|photo booth|dj|cater\w*|bartend\w*|limo\w*|karaoke|balloon|tent rental|chef)\b/i, 'Good Company', 'Parties, weddings and events at your place', 'canopy', ['services', 'project', 'written', 'questions', 'case', 'stats'],
    'Tell us the date, where it is, and about how many people are coming. If you are still deciding, we can talk it through.',
    'How early should I book?', 'As soon as you have a date and a place. Weekends fill up first, so call even if the details may change.'),
  look('care', /\b(?:pet|dog|cat|groom\w*|vet|veterinar\w*|senior|elder|caregiv\w*|companion|nurse|nursing|massage|barber|hair|makeup|tutor\w*|trainer|babysit\w*|notary)\b/i, 'House Call', 'Care and personal services that come to you', 'starter', ['written', 'questions', 'services', 'case', 'stats', 'project'],
    'We come to you. Tell us who needs the visit, where you are, and anything we should know before we arrive.',
    'What should I have ready before the visit?', 'A quiet spot, somewhere to park, and a few notes about what worked or did not work before.'),
  look('haul', /\b(?:mov(?:ing|ers?)|junk|haul\w*|deliver\w*|dumpster|courier|cleanout|debris|transport)\b/i, 'Heavy Lifting', 'Moving, hauling and delivery', 'response', ['services', 'questions', 'case', 'written', 'project', 'stats'],
    'Tell us what has to go, where it is now, and about the stairs, elevators or tight corners on the way out.',
    'What changes the price of a job like this?', 'How much there is, how heavy it is, how far it has to be carried, and how far it has to go.'),
  look('shine', /\b(?:clean(?:ing|ers?)|maid|detailing|car wash|pressure wash\w*|power wash\w*|window wash\w*|janitor\w*|sanitiz\w*)\b/i, 'Bright Side', 'Cleaning, washing and detailing', 'split', ['services', 'written', 'case', 'questions', 'project', 'stats'],
    'Tell us what needs cleaning, roughly how big it is, and when it was last done. Honest answers help us bring the right things.',
    'Do I need to do anything before you come?', 'Put away small items and valuables, and tell us about pets, alarms, delicate surfaces and where to find water.'),
  look('visit', /\b(?:locksmith|appliance|electric\w*|hvac|air condition\w*|furnace|heating|plumb\w*|handyman|garage door|gate|chimney|sprinkler|irrigation|mower|windshield|auto glass|mechanic|pool|roof\w*|generator|computer|phone repair)\b/i, 'At Your Door', 'Repairs that come to the customer', 'split', ['questions', 'services', 'written', 'case', 'stats', 'project'],
    'Something stopped working? Tell us what it is, what it is doing, and where you are. The make and model help if you can see them.',
    'I am not sure what is wrong. Can I still call?', 'Yes. Describe what you see, hear or smell, and when it started. You do not need to know the cause.'),
]

export const tradePalettes = {
  sewer: { name: 'Deep water & orange', ink: '#10283a', header: '#0e2f44', hero: '#0f3850', tint: '#1d5f78', light: '#f4f8fa', accent: '#ff9d45' },
  blasting: { name: 'Steel & rust', ink: '#24272a', header: '#1f2326', hero: '#d9dcdd', tint: '#c3c8ca', light: '#f4f4f2', accent: '#a5421a', paper: true },
  pest: { name: 'Field green & lime', ink: '#1d3323', header: '#1f4029', hero: '#e6efd9', tint: '#d5e4c0', light: '#f8fbf3', accent: '#b9d94c' },
  drywall: { name: 'Chalk & blueprint', ink: '#21304a', header: '#ffffff', hero: '#eef1f4', tint: '#dde4ec', light: '#fbfbf9', accent: '#2f5fae', paper: true, brightHeader: true },
  tire: { name: 'Blacktop & red', ink: '#1b1b1d', header: '#161618', hero: '#232326', tint: '#3a3a40', light: '#f6f6f6', accent: '#ff6b57' },
  roadside: { name: 'Night & signal yellow', ink: '#171d2b', header: '#0f1420', hero: '#161e30', tint: '#2b3a5c', light: '#f5f7fb', accent: '#ffd02e' },
  potty: { name: 'Sky & meadow', ink: '#12354a', header: '#12405c', hero: '#1a5578', tint: '#2c7f93', light: '#f3faf9', accent: '#a8e06c' },
  event: { name: 'Plum & champagne', ink: '#3a1735', header: '#3f183a', hero: '#f7ebe4', tint: '#edd5cc', light: '#fdf9f5', accent: '#e9b85f' },
  care: { name: 'Warm linen & teal', ink: '#1f3d3c', header: '#1f4c4a', hero: '#f3ebdf', tint: '#e5d8c5', light: '#fdfaf5', accent: '#b4492f', paper: true },
  haul: { name: 'Kraft & forest', ink: '#1f2a22', header: '#1c3326', hero: '#23402f', tint: '#3b5e46', light: '#f8f5ee', accent: '#e5b567' },
  shine: { name: 'Clear blue & lemon', ink: '#0f2f57', header: '#0f3a6b', hero: '#12508f', tint: '#2e7fc2', light: '#f4f9fe', accent: '#ffe45c' },
  visit: { name: 'Ink & copper', ink: '#22243a', header: '#22243a', hero: '#2a2d49', tint: '#474b75', light: '#f7f6fa', accent: '#f0a070' },
  concrete: { name: 'Slab & terracotta', ink: '#2e2c2a', header: '#34312e', hero: '#dfdbd4', tint: '#cfc9c0', light: '#f7f5f1', accent: '#a34a26', paper: true },
}

export const tradeDesigns = `
[class*=look-] h1,[class*=look-] h2,[class*=look-] .monogram{font-family:var(--type,system-ui,sans-serif)}
.project[class*=look-] .site-header,.project[class*=look-] .project-trust{background:var(--header)}.project[class*=look-] .hero form{background:var(--header)}.project[class*=look-] .hero-copy{background:var(--light);color:var(--ink)}
.look-sewer{--type:"Trebuchet MS",Verdana,sans-serif}.look-sewer .hero:not(.has-photo){background:radial-gradient(circle at 85% 120%,transparent 0 120px,var(--tint) 121px 190px,transparent 191px 250px,var(--tint) 251px 300px,transparent 301px),var(--hero);color:#fff}.look-sewer .service{border:0;border-top:4px solid var(--accent);border-radius:0 0 10px 10px;box-shadow:0 2px 9px #10283a1c}
.look-blasting{--type:Impact,"Arial Narrow",sans-serif}.look-blasting h1,.look-blasting .section h2{text-transform:uppercase;font-weight:400;letter-spacing:.01em!important}.look-blasting .hero:not(.has-photo){background:repeating-linear-gradient(115deg,var(--hero) 0 9px,var(--tint) 9px 11px)}.look-blasting .service{border:1px solid #aeb4b6;border-bottom:5px solid var(--ink)}
.look-pest{--type:Georgia,"Times New Roman",serif}.look-pest .hero:not(.has-photo){background:linear-gradient(135deg,var(--hero) 55%,var(--tint) 55%)}.look-pest .links .service{background:#fff;border:0;border-radius:16px;padding:18px}.look-pest details{border-radius:16px}
.look-drywall{--type:"Gill Sans","Century Gothic",sans-serif}.look-drywall .site-header{color:var(--ink);border-bottom:1px solid #d5dce5}.look-drywall .hero{background:linear-gradient(#2f5fae1a 1px,transparent 1px) 0 0/28px 28px,linear-gradient(90deg,#2f5fae1a 1px,transparent 1px) 0 0/28px 28px,var(--hero)}.look-drywall footer{background:var(--ink)}.look-drywall .service{border:0;border-left:1px solid #b9c6d8;border-radius:0;background:none}.look-drywall h1{font-weight:500}
.look-tire{--type:"Arial Black",Arial,sans-serif}.look-tire h1{text-transform:uppercase}.look-tire .hero:not(.has-photo){background:repeating-linear-gradient(135deg,transparent 0 16px,#ffffff0b 16px 32px),var(--hero)}.look-tire .service{border-radius:22px 4px 22px 4px;border-left-width:0;border-bottom:3px solid var(--accent)}
.look-roadside{--type:Tahoma,Verdana,sans-serif}.look-roadside .site-header{border-bottom:0;box-shadow:inset 0 -7px 0 var(--header),inset 0 -11px 0 var(--accent)}.look-roadside .site-header .wrap:has(.mn-bar){padding-bottom:18px}.look-roadside .hero:not(.has-photo){background:linear-gradient(180deg,transparent 0 calc(100% - 9px),var(--accent) 0),linear-gradient(160deg,var(--hero),var(--tint))}
.look-potty{--type:"Palatino Linotype",Palatino,Georgia,serif}.look-potty .hero:not(.has-photo){background:radial-gradient(ellipse at 20% 130%,#7fb95a 0 38%,transparent 38.5%),linear-gradient(180deg,var(--hero),var(--tint));color:#fff;padding-bottom:110px}.look-potty .service,.look-potty details{border-radius:18px;border-color:#cfe6e0}.look-potty .hero form{border-radius:18px;border-top:0}
.look-concrete{--type:Rockwell,"Roboto Slab",Georgia,serif}.look-concrete .hero:not(.has-photo){background:radial-gradient(#00000012 1px,transparent 1.5px) 0 0/9px 9px,radial-gradient(#0000000d 1px,transparent 2px) 4px 5px/13px 13px,var(--hero)}.look-concrete .service{border:0;background:#ebe7e0;border-radius:2px}
.look-event{--type:"Brush Script MT","Snell Roundhand",Didot,Georgia,serif}.look-event .hero:not(.has-photo){background:radial-gradient(#e9b85f66 3px,transparent 3.5px) 0 0/46px 46px,radial-gradient(#3a173522 2px,transparent 2.5px) 23px 20px/46px 46px,var(--hero)}.look-event .links .service{border:1px solid #e3c6bb;border-radius:999px 999px 10px 10px;padding:34px 24px 20px;text-align:center}.look-event .service .icon{margin-inline:auto}
.look-care{--type:Optima,Candara,"Segoe UI",sans-serif}.look-care .hero:not(.has-photo){background:radial-gradient(circle at 78% 20%,var(--tint) 0 210px,transparent 211px),var(--hero)}.look-care .service{border:0;border-radius:24px;padding:20px;box-shadow:0 1px 0 #1f3d3c33}.look-care .hero form{border-radius:24px}
.look-haul{--type:"Franklin Gothic Medium","Arial Narrow",Arial,sans-serif}.look-haul .hero:not(.has-photo){background:linear-gradient(90deg,transparent 70%,#ffffff12 70% 71%,transparent 71% 84%,#ffffff12 84% 85%,transparent 85%),var(--hero)}.look-haul .service{border:2px dashed #b9a682;border-radius:3px;background:#fffdf7}
.look-shine{--type:"Century Gothic",Futura,Verdana,sans-serif}.look-shine .hero:not(.has-photo){background:radial-gradient(circle at 12% 18%,#ffffff26 0 46px,transparent 47px),radial-gradient(circle at 48% 88%,#ffffff1c 0 88px,transparent 89px),linear-gradient(140deg,var(--hero),var(--tint));color:#fff}.look-shine .service{border:0;border-radius:14px;box-shadow:0 5px 18px #0f2f571a}
.look-visit{--type:Cambria,Georgia,serif}.look-visit .hero:not(.has-photo){background:linear-gradient(0deg,var(--tint) 0 1px,transparent 1px) 0 0/100% 34px,var(--hero);color:#fff}.look-visit .service{border:0;border-right:5px solid var(--accent);border-radius:8px 0 0 8px}
`
