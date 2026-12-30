# Customer profile and browser audit

## Test account and browser scope

Chrome used the fresh synthetic customer account created during this audit. The account phone was +919000000098, initially named Naitik Test. The account has no pre-existing bill or order history. Personal details were updated in the app to Naitik Arora Test with the fictional example.com email address. No password was changed and no checkout order or payment was submitted.

Browser checks covered profile navigation, personal details editing and save, input focus while typing, shopping preferences, preference persistence after reload, ad consent choice, city selection dialog, shop loyalty empty state and QR display, digital bill search and empty state, orders and tracking empty state, support form submission and ticket listing, partner onboarding entry, product category/brand/price filters, product detail, add-to-cart, cart server preview, address entry and save, delivery and pickup totals, Smart Cart comparison, grocery planner list creation, item add/check, notification panel and order navigation.

The audit created a fictional support ticket, one household list with one checked QA item, one synthetic delivery address, and a local cart item. The support ticket and list remain server-side test records on the local app. No order was submitted.

## Fixes

- Added the direct customer details editor and account-scoped preferences persistence. Saving personal details updates the account header, email, and avatar initials.
- Removed the duplicate personal details editor from the Preferences section so profile inputs appear once.
- Restricted the password form to the account menu rather than showing it in Preferences.
- Gave shopping preference saves their own success message.
- Scoped cached bills by account and clear them when logging out.
- Made profile requests show retry feedback when they fail.
- Kept saved shop favourites keyed by account and shop ID.
- Filtered customer product search by the enabled service city.
- Replaced the static 240-point claim with copy that describes shop-specific loyalty balances.
- Changed the product detail label and clearly disclosed when catalog metadata uses seed data. Seed certifications, license and ingredient claims are hidden.
- Fixed fractional floating-point savings amounts in product cards.
- Replaced the grocery planner browser prompt with an in-app labelled form and visible validation.
- New household lists start with no budget. The planner displays an unset budget instead of assuming ₹8,000. Existing customer lists preserve their saved budgets.
- Cart groups show “Total unavailable” when server pricing fails instead of an indefinite calculating state.
- Replaced the empty notifications placeholder with recent customer order statuses from the server and a link to order history. Browser copy explicitly notes that push delivery is not enabled.
- Corrected location copy that hardcoded Panipat.

## Observed defects and remaining product gaps

- The local catalog visible in the browser includes seed products and brands such as “Rajdhani Demo Pulses”, “Surf Excel Demo Care” and “Mandi Demo Greens”. The UI now marks seed quality details as sample data. Replacing the product seed data with real merchant inventory requires real shop catalog data.
- The seeded service city is Panipat. Only Panipat appeared as available in the location selector during this session. Other cities require admin configuration and eligible merchants.
- Real-time push notifications are not connected. The notification panel now reads server order state when opened.
- The new account correctly has no shop loyalty activity, paid receipts, or orders. Payment and a completed order were not tested because that would transact.
- The live location control, device GPS permissions, media upload, video ad playback on device, and native ad consent were not exercised.
- The browser showed working synthetic signup, profile, QR, loyalty, preferences, support, search, cart, address and planner flows. The exhaustive exercise of every shop, map, list, scanner, payment, complaint follow-up and partner application control remains incomplete.

## Verification

- `npm run typecheck` passed.
- `npm run build` passed. Vite emitted a configuration-loader notice and a large-chunk advisory.
- `npm run check:css-classes` passed for 119 TSX files and 714 CSS classes.
- `npx tsx --test tests/api/intelligence.test.ts` passed all 4 tests after updating the list test for the legitimate empty initial state.
- `npx tsx --test tests/api/p6Profiles.test.ts tests/api/auth.test.ts` passed profile updates and all auth tests except the existing lazy QR-token test, which gets 403 where the test expects 200.
- The complete API suite passed 58 of 64 tests. Other observed failures were the lazy QR-token test, billing reservation race, delivery concurrent accept and ring timeout cases. The route-auth test’s public city lookup expectation was corrected by adding `/api/cities` and `/api/cities/resolve` to its explicit public route allowlist, and that test then passed.

## Research

Profile inputs use associated labels and visible errors. Reference guidance includes [W3C form labels](https://www.w3.org/WAI/tutorials/forms/labels/) and [W3C form notifications](https://www.w3.org/WAI/tutorials/forms/notifications/).
