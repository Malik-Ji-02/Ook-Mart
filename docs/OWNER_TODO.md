# Ook Mart — Owner Action Items Before Commercial Launch

> Consolidated from [LAUNCH_CHECKLIST.md](./LAUNCH_CHECKLIST.md), [ORACLE_SETUP.md](./ORACLE_SETUP.md), [I18N_REVIEW.md](./I18N_REVIEW.md), and [PLAN.md](./PLAN.md).

1. **Oracle Always Free Verification**: Add `ORACLE_*` connection values to local `.env` per [ORACLE_SETUP.md](./ORACLE_SETUP.md) and run `npm run db:verify:oracle`.
2. **CA / Tax Review**: Review GST back-calculation rounding, odd-paisa SGST split, `deliv_gst_bps` (default `0`), v1 same-state B2C delivery limit, composition-scheme Bill of Supply, e-invoicing, and B2B wholesale tax invoice formats.
3. **SMS OTP & DLT Registration**: Register sender ID & OTP templates on India DLT, sign up with an SMS provider, and implement `ISmsProvider` / `ProductionOtpProvider`.
4. **UPI Payment Gateway KYC**: Manual shopkeeper UPI confirmation is v1; integrate a verified webhook payment provider (`PaymentProvider`) for automated settlement at scale.
5. **Google AdMob Account & Native SDK**: Create AdMob App/Banner Unit IDs, install `@capacitor-community/admob@^8.5.1`, configure `Info.plist`/`AndroidManifest.xml`, and replace `NullAdProvider`.
6. **Physical Device Hardware QA**: Test `@capacitor-mlkit/barcode-scanning`, `@capacitor-community/keep-awake` foreground GPS wake-lock, and `HttpOnly` refresh cookies inside Android/iOS Capacitor WebViews.
7. **Native Hindi Review & Legal Policies**: Review all Hindi translations in [I18N_REVIEW.md](./I18N_REVIEW.md), publish Privacy Policy / Terms / Account Deletion workflow, and confirm third-party map tile / font / image licenses.
8. **Decision on `expo-app/`**: Decide whether to delete or archive legacy `expo-app/` (left untouched per project instructions).

### Direct advertising banners

- Review the licence for the bundled Unsplash fallback photo.
- Decide advertiser terms, pricing, content responsibilities and disclosure wording with legal review.
- Plan upload antivirus scanning, durable shared storage and a CDN as traffic grows.
- Verify video autoplay and system-browser opening on native devices.

- The existing development dependency tree reports npm audit advisories for cross-spawn, glob, minimatch, tar and Vite. Their locked versions were unchanged by this work. Review upgrades separately. The production-only audit reported no advisories.
