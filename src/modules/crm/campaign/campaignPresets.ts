import type { CampaignKind } from '@shared/api/campaigns'

export type CampaignPreset = {
  id: string
  title: string
  category: string
  name: string
  kind: CampaignKind
  objective: string
  channels: string[]
  budget: string
  repeatEvery: string
  message: string
  skipConverted: boolean
  skipLost: boolean
  skipBooked: boolean
}

/** 10 real-estate campaign presets (S26). */
export const CAMPAIGN_PRESETS: readonly CampaignPreset[] = [
  {
    id: 'new_launch_teaser',
    title: 'New Launch Teaser',
    category: 'Pre-Launch',
    name: 'Phase II Tower Launch Teaser',
    kind: 'engagement',
    objective: 'Generate EOI bookings from qualified & warm enquiries',
    channels: ['whatsapp', 'email', 'ai_calling'],
    budget: '2.5 L',
    repeatEvery: '',
    message:
      'Priority EOI window opens this Friday with inaugural floor-rise benefits. Reply YES for the tower brochure.',
    skipConverted: true,
    skipLost: true,
    skipBooked: true,
  },
  {
    id: 'weekend_open_house',
    title: 'Weekend Open House',
    category: 'Site Visit',
    name: 'Sunday Sample Flat Showcase',
    kind: 'engagement',
    objective: '40 guided site visits this weekend',
    channels: ['whatsapp', 'sms', 'site_visit_event'],
    budget: '1.2 L',
    repeatEvery: '7',
    message:
      'Experience the finished 3 BHK show residence this Saturday & Sunday, 10 AM – 6 PM. Chauffeur pickup available.',
    skipConverted: true,
    skipLost: true,
    skipBooked: true,
  },
  {
    id: 'festive_offer',
    title: 'Festive Zero Floor-Rise',
    category: 'Festive',
    name: 'Festive Gold & Zero Stamp Duty Drive',
    kind: 'engagement',
    objective: 'Convert hot pipeline leads with limited-time festive waiver',
    channels: ['whatsapp', 'email', 'phone_call'],
    budget: '4 L',
    repeatEvery: '',
    message:
      'Book before the festive closing date to unlock zero floor-rise charges on select East-facing residences.',
    skipConverted: true,
    skipLost: true,
    skipBooked: true,
  },
  {
    id: 'slab_progress_update',
    title: 'Construction Milestone Broadcast',
    category: 'Trust & Nurturing',
    name: 'Tower Slab Milestone Newsletter',
    kind: 'engagement',
    objective: 'Keep active buyers & undecided prospects updated on construction pace',
    channels: ['email', 'whatsapp'],
    budget: '50000',
    repeatEvery: '30',
    message:
      'Construction milestone certified! View latest drone progress photos and schedule a walkthrough with our engineering team.',
    skipConverted: false,
    skipLost: true,
    skipBooked: false,
  },
  {
    id: 'hot_lead_fast_track',
    title: 'Hot Lead 48h Fast-Track',
    category: 'AI & Calling',
    name: 'Hot Lead Instant Callback Sprint',
    kind: 'engagement',
    objective: 'Lock cost-sheet review meetings within 48 hours of qualification',
    channels: ['ai_calling', 'whatsapp', 'phone_call'],
    budget: '75000',
    repeatEvery: '',
    message: 'Your customised cost sheet & inventory sheet for high-floor corner units is ready.',
    skipConverted: true,
    skipLost: true,
    skipBooked: true,
  },
  {
    id: 'no_show_winback',
    title: 'Site Visit No-Show Winback',
    category: 'Re-engagement',
    name: 'Missed Site Visit Reschedule Flow',
    kind: 'engagement',
    objective: 'Reschedule prospects who missed a confirmed site visit',
    channels: ['whatsapp', 'sms', 'ai_calling'],
    budget: '40000',
    repeatEvery: '14',
    message:
      'We missed hosting you at the experience lounge. Pick a fresh weekday or weekend slot in one tap.',
    skipConverted: true,
    skipLost: true,
    skipBooked: true,
  },
  {
    id: 'google_search_capture',
    title: 'Google Search Demand Capture',
    category: 'Acquisition',
    name: '3 BHK Luxury Search Campaign',
    kind: 'acquisition',
    objective: 'Capture high-intent corridor buyers via search ads',
    channels: ['google_ads', 'website'],
    budget: '15 L',
    repeatEvery: '',
    message: 'Track Google Ads search terms & landing form UTMs for 3 BHK corridor inventory.',
    skipConverted: true,
    skipLost: true,
    skipBooked: true,
  },
  {
    id: 'meta_nri_showcase',
    title: 'NRI Investor Showcase',
    category: 'Acquisition',
    name: 'GCC & US NRI Portfolio Roadshow',
    kind: 'acquisition',
    objective: 'Source high-ticket NRI investor enquiries with rental yield deck',
    channels: ['meta_ads', 'exhibition', 'email'],
    budget: '12 L',
    repeatEvery: '',
    message: 'Cross-border virtual video walkthrough & FEMA/NRE repatriation guide for NRIs.',
    skipConverted: true,
    skipLost: true,
    skipBooked: true,
  },
  {
    id: 'channel_partner_meet',
    title: 'Channel Partner Activation',
    category: 'Partner Network',
    name: 'Broker Slab Incentive Meet',
    kind: 'engagement',
    objective: 'Re-activate top RERA channel partners with accelerated brokerage tiers',
    channels: ['email', 'whatsapp', 'site_visit_event'],
    budget: '3 L',
    repeatEvery: '',
    message:
      'Join our CP briefing with live inventory access and priority payouts on closures this quarter.',
    skipConverted: true,
    skipLost: true,
    skipBooked: true,
  },
  {
    id: 'possession_referral',
    title: 'Possession & Buyer Referral',
    category: 'Referral',
    name: 'Booked Owner Referral Bonus',
    kind: 'engagement',
    objective: 'Drive low-CAC referrals from booked families awaiting handover',
    channels: ['whatsapp', 'email'],
    budget: '2 L',
    repeatEvery: '30',
    message:
      'Invite friends to become your neighbours and unlock complimentary interiors credit on successful registration.',
    skipConverted: false,
    skipLost: true,
    skipBooked: false,
  },
]

export const WIZARD_STEPS = [
  { id: 1, label: '1. Preset & Name' },
  { id: 2, label: '2. Goal & Owner' },
  { id: 3, label: '3. Channels' },
  { id: 4, label: '4. Schedule' },
  { id: 5, label: '5. Message' },
  { id: 6, label: '6. Audience' },
  { id: 7, label: '7. Review' },
] as const
