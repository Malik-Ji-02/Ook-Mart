# Customer profile audit

## Browser status

Chrome reached the signup profile form after OTP verification using a new test phone and the fictional name Ananya Mehra Test. Password entry and account submission require user takeover. The browser account has not been created yet. Full authenticated button-by-button browser testing remains pending.

## Findings and fixes

- Profile navigation could retain the previous tab after browser history navigation. The route now determines the selected section.
- Personal details were buried in preferences and inputs lacked persistent labels. A direct details page and labelled fields are available.
- Saving a name did not update the profile header or app identity. Both now update after a successful save.
- Profile requests could fail silently and leave a loading message indefinitely. The profile now offers retry feedback.
- Security controls appeared on unrelated profile subpages. They are limited to the account menu and preferences.
- Shopping preferences were stored globally on the device and several controls had no effect. Smart Cart comparison, fulfilment and quality defaults now persist per account in the database and are applied in Smart Cart.
- Cached bills were shared under a single storage key. Cache keys now include the account ID and are cleared on logout.
- Reorder actions on profile subpages discarded items. They now create a reviewable draft using the original shop and inventory IDs.
- The planner displayed a fabricated ₹8,000 budget without a list. It now uses the selected server-backed list and validates budget input.
- Favourites disappeared on refresh and used shop names as identifiers. They now use shop IDs and are stored per account on this device.
- Product search could show products from other cities. It now filters by the selected enabled city.
- The landing description claimed the service was limited to Panipat. The copy now reflects city-based availability.
- Support submission network errors were unhandled. The form now shows failure feedback.

## Research

W3C recommends associated labels and actionable error notifications. The profile form uses labelled controls and visible alerts. See https://www.w3.org/WAI/tutorials/forms/labels/ and https://www.w3.org/WAI/tutorials/forms/notifications/ .

## Verification and remaining work

The fresh-signup API test covers city selection, profile updates, preference persistence and invalid input. TypeScript checks were run. Complete the browser signup and manually exercise QR, support, bills, orders, favourites, location, privacy and navigation with the new account. Real payment, native permissions and device ad consent remain unverified. Favourites are device-local.
