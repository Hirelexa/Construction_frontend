/**
 * The contract placeholders. The server fills them in when a contract is generated and refuses a
 * template that uses any other name (422), so this list only helps people write a template. The
 * template editor shows the server's list (`GET /contract-templates/placeholders`); this copy is
 * the fallback when that request fails. Keep it in step with `PLACEHOLDERS` in the backend's
 * app/modules/owners/contracts.py.
 */
export const PLACEHOLDERS = [
  'customer_name',
  'co_owner',
  'phone',
  'unit',
  'tower',
  'floor',
  'type',
  'area',
  'agreement_value',
  'booking_id',
  'date',
  'booking_date',
  'agreement_date',
  'project_name',
  // The Agreement of Sale.
  'agreement_no',
  'agreement_day',
  'agreement_month',
  'agreement_year',
  'allottees',
  'buyer_relation',
  'buyer_relative',
  'buyer_age',
  'buyer_occupation',
  'buyer_pan',
  'buyer_aadhaar',
  'buyer_address',
  'buyer_email',
  'carpet_area',
  'balcony_area',
  'walls_area',
  'common_area',
  'land_share',
  'parking_slots',
  'parking_level',
  'parking_type',
  'parking_size',
  'rate_per_sft',
  'apartment_cost',
  'gst_amount',
  'total_price',
  'total_price_words',
  'corpus_fund',
  'corpus_fund_words',
  'advance_maintenance',
  'booking_amount',
  'booking_amount_words',
  'booking_payments',
  'payment_schedule',
] as const

/** The starting text when a project has no template yet. */
export const STARTER_TEMPLATE = `AGREEMENT FOR SALE

This agreement is made on {{agreement_date}} between the Promoter of {{project_name}} and {{customer_name}} {{co_owner}} (the Allottee), phone {{phone}}.

1. The Promoter agrees to sell flat {{unit}} ({{type}}, floor {{floor}}, Tower {{tower}}, {{area}} sq ft saleable) in {{project_name}} to the Allottee.
2. The total agreement value is {{agreement_value}} (booking {{booking_id}}, booked on {{booking_date}}), payable as per the construction-linked payment schedule.

Signed by the Promoter: ____________________      Signed by the Allottee: ____________________`

export const DEFAULT_TEMPLATE_NAME = 'Agreement for sale'
