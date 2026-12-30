# Family Care Hub — three-year financial projection
**Version 1.0 · December 29, 2026 · January 2027–December 2029 · USD · Illustrative, not actuals**

## Executive financial summary
The model assumes zero paying households at the beginning, three months of prelaunch costs, monthly subscription billing, and paid acquisition beginning in April 2027 if commercial gates pass. All figures are estimates rounded to nearest dollar/household. Fractional households are expected values, not literal customer counts.

| Scenario | Year | Paid households at year-end | Gross revenue | Operating cash result |
| --- | ---: | ---: | ---: | ---: |
| Conservative | 2027 | 85 | $4,609 | -$22,282 |
| Conservative | 2028 | 259 | $24,104 | -$10,834 |
| Conservative | 2029 | 473 | $49,961 | -$10,783 |
| Base | 2027 | 231 | $13,193 | -$22,341 |
| Base | 2028 | 867 | $82,694 | $7,118 |
| Base | 2029 | 1,984 | $211,608 | $44,726 |
| Optimistic | 2027 | 408 | $24,715 | -$21,816 |
| Optimistic | 2028 | 1,873 | $183,460 | $42,837 |
| Optimistic | 2029 | 4,526 | $509,112 | $167,901 |

Operating cash result here means subscription revenue less refunds, modeled fees, usage, acquisition, fixed operating costs and startup spend, **before founder compensation, taxes, financing, working-capital timing and any unbudgeted costs**. It is not GAAP net income or guaranteed profit.

| Scenario | Peak cumulative funding gap | End-2029 cumulative cash result | 2029 year-end gross ARR |
| --- | ---: | ---: | ---: |
| conservative | $43,899 | -$43,899 | $62,334 |
| base | $27,515 | $29,503 | $285,435 |
| optimistic | $26,838 | $188,922 | $705,531 |

ARR is annualized gross subscription run-rate at year-end; it is not recognized annual revenue. Peak funding is the absolute minimum cumulative monthly operating cash from a zero starting balance; excludes timing delays, tax and founder draw.

## Base-case annual budget
| Item | 2027 | 2028 | 2029 |
| --- | ---: | ---: | ---: |
| Average paying households | 92 | 575 | 1,471 |
| New gross paying households | 270 | 900 | 1,800 |
| Gross revenue | $13,193 | $82,694 | $211,608 |
| Revenue net of refunds | $12,929 | $81,040 | $207,376 |
| Payment and store fees | $1,939 | $12,156 | $31,106 |
| Variable AI / storage / usage | $1,430 | $8,966 | $22,943 |
| Contribution after fees and usage | $9,559 | $59,918 | $153,326 |
| Acquisition spend | $8,100 | $28,800 | $63,000 |
| Fixed operations | $13,800 | $24,000 | $45,600 |
| One-time startup | $10,000 | $0 | $0 |
| Operating cash result | -$22,341 | $7,118 | $44,726 |
| After illustrative founder compensation | -$52,341 | -$22,882 | $14,726 |
| Cumulative operating cash result | -$22,341 | -$15,223 | $29,503 |

Base fixed monthly costs:
| Item | 2027 | 2028 | 2029 |
| --- | ---: | ---: | ---: |
| Infrastructure, email, platform overhead | $100 | $200 | $400 |
| Customer support | $350 | $800 | $1,800 |
| Maintenance and security | $500 | $750 | $1,200 |
| Administration, tools and insurance allowance | $200 | $250 | $400 |

These are allowances, not vendor quotes or evidence that required staffing/compliance work can be bought at those levels. Infrastructure includes hosting and fixed provider spend; variable usage is modeled separately to avoid assuming hosting is the entire cost of the business.

### Proposed startup allocation ($10,000; month 1)
- Privacy/legal/security review allowance: $4,000
- Engineering, mobile packaging and QA allowance: $4,200
- Launch assets and onboarding: $1,000
- Apple/Google initial enrollment allowance: $124
- Miscellaneous: $676

Actual legal, independent security, development and insurance quotes may significantly exceed the allowance; no spending approved. Recurring app enrollment overhead is included in fixed budget estimates. Prior founder time and sunk costs excluded.

## Assumptions
| Common parameter | Value |
| --- | ---: |
| Monthly Plus / AI | $9.99 / $19.99 |
| Refunds | 2% gross |
| Blended payment and store fees | 15% net revenue after modeled refunds |
| Active free households per paid household | 2 |
| Monthly variable cost: free / Plus / AI | $0.20 / $0.50 / $2.50 |
| Economic founder compensation | $2,500/month (illustrative separate deduction) |

| Scenario | AI mix | Monthly paid churn | New paid/month 2027 / 2028 / 2029 (after prelaunch) | Blended CAC |
| --- | ---: | ---: | --- | --- |
| conservative | 10% | 6.0% | 12 / 25 / 40 | $45 / $45 / $50 |
| base | 20% | 4.0% | 30 / 75 / 150 | $30 / $32 / $35 |
| optimistic | 30% | 2.5% | 50 / 150 / 300 | $25 / $28 / $30 |

Fixed costs vary by year/scenario in [assumptions.json](assumptions.json). No annual discounts, enterprise sales, advertising, interest, sales tax charged to customers, income tax, financing, chargebacks beyond refund/fee reserves, or cash settlement lag. No paid acquisition during prelaunch; free users are modeled only in relation to active paid households, so standalone prelaunch beta usage is not separately estimated. AI tier availability is assumed from start of sales; if later, revise mix/pricing. Box plan licensing and premium security reviews may add costs. No full-time salaries are included other than support/maintenance allowances and separately displayed founder cost.

### Calculation method
Beginning paid = previous month ending; churn = beginning paid × churn rate; ending = beginning + new - churn. Average active paying = (beginning + ending)/2. Gross = average paying × weighted monthly plan price; refunds = gross × refund rate; net = gross - refunds. Fee = net × fee rate (actual fee refund treatments may differ). Variable = average paying × weighted paid cost + free households × free cost. Acquisition = new paying × CAC. Operating result = net - fees - variable - acquisition - fixed - startup. Cumulative cash = sum of operating results from zero. No advance payment, annual discounts or working capital modeled. Revenue timing is simplified, not accounting advice.

## Runway and break-even
Base case first positive monthly operating result: June 2028; cumulative operating break-even: August 2029. Peak funding gap $27,515 before founder compensation; 20% buffer gives ~$33,000 planning capital. With the separate $2,500/month founder cost, peak funding rises to approximately $83,540, and cumulative end-2029 remains negative (~$60,497). No claim that owner can afford or should fund either amount. Obtain quotes and actual cash data before committing.
Base weighted ARPU is $11.99/month; contribution per paying household is approximately $8.69/month after refunds, fees and modeled paid/free variable costs, before acquisition and fixed expenses. At 2029 base fixed expense $3,800/month and acquisition spend $5,250/month, approximately 1,042 average paying households are needed to cover those outflows, excluding founder compensation and taxes.

## One-variable sensitivity (base profile)
| Stress | 2029 operating result | End-2029 cumulative cash | Peak funding gap |
| --- | ---: | ---: | ---: |
| 6% monthly churn | $23,711 | $2,140 | $29,232 |
| CAC +50% | $13,226 | -$20,447 | $42,490 |
| AI usage cost $5/household/month | $35,902 | $16,680 | $29,033 |
| Plus $7.99 / AI $15.99 | $9,443 | -$21,768 | $38,261 |
| 5 free households per paid | $34,137 | $14,116 | $29,337 |
| Six prelaunch months | $41,308 | $18,063 | $32,618 |
Change one input at a time; combined stress can be worse. This is a scenario analysis, not a statistical probability distribution.

## Public pricing benchmarks (reviewed December 29, 2026)
| Provider | Reference / context |
| --- | --- |
| Cloudflare Workers and D1 | [Workers paid base $5/mo](https://developers.cloudflare.com/workers/platform/pricing/); [D1](https://developers.cloudflare.com/d1/platform/pricing/) usage limits/overages. |
| Cloudflare R2 | [R2 pricing update](https://developers.cloudflare.com/changelog/post/2026-12-08-r2-pricing-update/) announces $0.0185/GB-month standard storage for new subscriptions in 2027; verify eligibility/timing and operation charges. |
| Supabase | [Pricing](https://supabase.com/pricing): Pro starts at $25/month; additional compute/usage possible. |
| Resend | [Pricing](https://resend.com/pricing): Pro $20/month for 50k emails; verify delivery needs. |
| iOS | [Apple membership](https://developer.apple.com/help/account/membership/program-enrollment/) $99/year; [Small Business Program](https://developer.apple.com/app-store/small-business-program/) qualifying reduced 15% commission. |
| Android | [Google Play enrollment](https://support.google.com/googleplay/android-developer/answer/6112435) $25 one-time; [service fees](https://support.google.com/googleplay/android-developer/answer/112622) depend on applicable program/market/install conditions. |
| Web billing | [Stripe pricing](https://stripe.com/pricing) and [Billing](https://stripe.com/billing/pricing); example US domestic card 2.9% + $0.30, plus Billing pricing as applicable. |
| AI | [OpenAI API pricing](https://platform.openai.com/pricing/); $2.50 per AI household is an assumed budget, not a quoted token rate. Validate model, requests, tokens, storage, limits and privacy before launch. |

The 15% blended fee is a budgeting choice, not a claim that all stores charge 15%; verify policies and actual fee mix before committing. Provider rates can change.

## Maintain the model
1. Edit [assumptions.json](assumptions.json), record rationale and review date.
2. From repository root run `node docs/business/generate-projection.mjs` (Node 22+, no external dependencies). The [monthly](monthly-projection.csv) and [annual](annual-projection.csv) CSV files are generated, not hand-edited. The generator checks row counts, numeric finiteness and monthly household and cash reconciliation. Sensitivity outputs and narrative must be reviewed and updated manually when assumptions change.
3. Review the outputs, update this narrative and the [business plan](BUSINESS_PLAN.md), changelog and ClickUp; separate actual performance from projections. Review monthly when actuals exist and quarterly for strategy; confirm material financial decisions with owner.
