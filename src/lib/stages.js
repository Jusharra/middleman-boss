// Stages of a client's job, exactly as they are named in Airtable. Used by the site and the server functions.
export const LEAD_STAGES = ['New Lead', 'Contacted', 'Quote Needed', 'Quote Sent', 'Booked', 'Job Done', 'Paid', 'Not Ready - Follow Up', 'Lost']
export const jobStage = (s) => (s === 'New Lead' ? 'New' : s)
export const DONE_STAGES = ['Job Done', 'Won', 'Paid']

export const SITE_GOAL = 10
export const SITE_STATUSES = ['Planned', 'Building', 'Live', 'Paused']
