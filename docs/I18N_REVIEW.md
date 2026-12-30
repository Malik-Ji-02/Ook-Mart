# Ook Mart — Hindi (hi) Localization Review Checklist

> Status: All initial Hindi strings below were generated for WP-4 technical parity and **require native-speaker review** for natural tone, kirana/wholesale terminology, and Devanagari conciseness on 430px viewports.

## 1. Migrated Screens (WP-4 + Part 0 + Phase B `WP-7b..7d`)
- Landing (`src/shared/LandingPage.tsx`) + Language toggle button (`EN / हिन्दी`)
- Auth 3-Step OTP & Validation Errors (`src/shared/AuthPage.tsx`) + Auth Toasts (`src/app/AppContext.tsx`)
- Role Switcher & Basket Checkout Redirect Modals (`src/shared/AppModals.tsx`)
- Main Navigation, Header, GPS Prompt, Cart Bar & Footer (`MobileBottomNav`, `MobileHeader`, `AppShell`)
- Customer Home & Shop Detail (`CustomerDiscoverPage`, `CustomerShopDetailPage`, `ShopCardsGrid`, `ProductCardsGrid`) + Customer Preferences Language Selector (`CustomerProfileView`)
- **Phase B Billing, Cart, Orders, Payments & Receipts**:
  - `MultiShopCart`, `ShopCartGroupCard`, `CheckoutSummaryCard`, `AddressPickerSection`
  - `OrderHistoryView`, `DigitalBillsView`, `CustomerPaymentModal`, `PaymentSuccessReceiptModal`
  - `ShopkeeperPosPanel`, `ShopkeeperCartQueue`, `ShopkeeperPaymentModal`, `ShopkeeperSalesLedger`, `ShopkeeperUpiSettings`
  - `CustomerQrModal`, `QrScannerModal`
- Shopkeeper Dashboard, Store Profile, Live Store Controls, Inventory & Tier Settings (`ShopkeeperDashboardPage`, `ShopkeeperProfilePage`, `ShopkeeperLiveControls`)
- **Phase C Partner Onboarding & Admin Portal (`WP-8a`)**:
  - `OnboardingPortalPage`, `ShopOnboardingForm`, `DriverOnboardingForm`, `PrivateDocUploader`, `ApplicationStatusCard`
  - `AdminDashboardPage`, `AdminApplicationsPanel`, `AdminApplicationDetailModal`, `AdminModerationAndAuditPanel`
  - *(67 additional `onboarding.*` / `admin.*` / `nav.adminOverview` / `nav.partner` keys added in `en.json` / `hi.json`, marked needs native-speaker review)*
- **Phase C Delivery & Dispatch (`WP-8b` + `WP-8c`)**:
  - `ShopkeeperDeliveryPanel`, `DriverDispatchPage`, `DriverEarningsPage`, `DriverWalletAndDocs`, `OrderHistoryView` tracking box, `CustomerTrackingMap`
  - *(28 `delivery.*` + 4 `tracking.*` EN/HI keys added in `en.json` / `hi.json`, marked needs native-speaker review)*
- **Phase C Wholesale Portal (`WP-9`)**:
  - `ShopkeeperWholesalePanel`, `WholesalerDashboardPage`, `WholesalerProfilePage`
  - *(20 `ws.*` EN/HI keys added in `en.json` / `hi.json`, marked needs native-speaker review)*
- **Phase C Smart Cart, Forecasting & Maps (`WP-10`)**:
  - `SmartAiBasket`, `HouseholdPlannerView`, `CustomerDiscoverPage`, `ShopkeeperRestockPanel`, `RoleMapView`, `AdminDashboardPage` map tab
  - *(22 `smart.*` / `planner.*` / `restock.*` / `map.*` EN/HI keys added in `en.json` / `hi.json`, marked needs native-speaker review)*
- **Phase C Native AdMob & DPDP/UMP Consent (`WP-11`)**:
  - `AdSlot`, `ConsentModal`, `CustomerProfileView` consent button
  - *(7 `ads.*` EN/HI keys added in `en.json` / `hi.json`, marked needs native-speaker review)*
- Add Product Modal (`AddProductModal` — form, barcode/unit/stock, candidate confirm & HSN/GST tax steps)

## 2. Still Un-Migrated Screens (Tracked for Upcoming Feature Work Packages)
- Customer remaining discovery/planner views (`CustomerLoyaltyView`, `HouseholdPlannerView`, `SmartAiBasket`, `ExploreSearch`, `ProductQualityModal`, Distance/Location/Shop-info modals) -> WP-10
- Remaining secondary Driver route-map controls (`DriverRoutePage`, `RouteBottomSheet`) -> WP-10 / Post-v1

## 3. Hindi Translation Inventory (536 keys total in `en.json` / `hi.json` — All Pending Native Review)

| Key | English | Hindi (`hi.json`) | Review Status |
| :--- | :--- | :--- | :--- |
| `lang.label` | Language | भाषा | needs native-speaker review |
| `lang.english` | English | English | needs native-speaker review |
| `lang.hindi` | हिन्दी | हिन्दी | needs native-speaker review |
| `lang.toggleAria` | Switch app language | ऐप की भाषा बदलें | needs native-speaker review |
| `common.backHome` | Back to Home | होम पर वापस जाएं | needs native-speaker review |
| `common.close` | Close | बंद करें | needs native-speaker review |
| `common.add` | ADD | जोड़ें | needs native-speaker review |
| `common.added` | {{count}} added | {{count}} जोड़ा गया | needs native-speaker review |
| `common.openNow` | Open now | अभी खुला है | needs native-speaker review |
| `common.inStock` | In stock | स्टॉक में | needs native-speaker review |
| `common.quality` | Quality | गुणवत्ता | needs native-speaker review |
| `common.call` | Call | कॉल करें | needs native-speaker review |
| `common.routeEta` | Route & ETA | रूट और समय | needs native-speaker review |
| `common.kmAway` | {{km}} km away | {{km}} किमी दूर | needs native-speaker review |
| `common.min` | {{mins}} min | {{mins}} मिनट | needs native-speaker review |
| `common.free` | Free | मुफ़्त | needs native-speaker review |
| `nav.home` | Home | होम | needs native-speaker review |
| `nav.explore` | Explore | खोजें | needs native-speaker review |
| `nav.aiBasket` | AI Basket | AI टोकरी | needs native-speaker review |
| `nav.cart` | Cart | कार्ट | needs native-speaker review |
| `nav.profile` | Profile | प्रोफ़ाइल | needs native-speaker review |
| `nav.dashboard` | Dashboard | डैशबोर्ड | needs native-speaker review |
| `nav.orders` | Orders | ऑर्डर | needs native-speaker review |
| `nav.catalogue` | Catalogue | कैटलॉग | needs native-speaker review |
| `nav.store` | Store | दुकान | needs native-speaker review |
| `nav.deliveries` | Deliveries | डिलीवरी | needs native-speaker review |
| `nav.mapRoute` | Map Route | मैप रूट | needs native-speaker review |
| `nav.earnings` | Earnings | कमाई | needs native-speaker review |
| `header.deliveringHome` | DELIVERING TO HOME | घर पर डिलीवरी | needs native-speaker review |
| `header.storeLocation` | STORE LOCATION | दुकान का पता | needs native-speaker review |
| `header.activeDeliveryZone` | ACTIVE DELIVERY ZONE | सक्रिय डिलीवरी क्षेत्र | needs native-speaker review |
| `header.deliveryWindow` | 20–30 min | 20–30 मिनट | needs native-speaker review |
| `header.dutyOnline` | Duty Online | ड्यूटी ऑनलाइन | needs native-speaker review |
| `header.dutyOffline` | Offline | ऑफ़लाइन | needs native-speaker review |
| `header.searchPlaceholder` | Search for milk, atta, your local shop… | दूध, आटा या अपनी नज़दीकी दुकान खोजें… | needs native-speaker review |
| `header.searchDriverPlaceholder` | Search pickup shop, route or order… | पिकअप दुकान, रूट या ऑर्डर खोजें… | needs native-speaker review |
| `header.enableGps` | Enable Live GPS Location | लाइव GPS लोकेशन चालू करें | needs native-speaker review |
| `header.recommended` | RECOMMENDED | सुझावित | needs native-speaker review |
| `header.gpsPrompt` | Currently showing {{address}}. Tap to grant GPS permission for live distance & route. | अभी {{address}} दिख रहा है। लाइव दूरी और रूट के लिए GPS अनुमति दें। | needs native-speaker review |
| `header.startGps` | START GPS | GPS चालू करें | needs native-speaker review |
| `header.detecting` | Detecting... | पता लग रहा है... | needs native-speaker review |
| `header.liveGpsActive` | Live GPS Active: | लाइव GPS सक्रिय: | needs native-speaker review |
| `header.precision` | ±{{meters}}m precision | ±{{meters}}मी सटीकता | needs native-speaker review |
| `header.calculate` | CALCULATE | दूरी देखें | needs native-speaker review |
| `shell.breadcrumbRoot` | Your neighbourhood | आपका मोहल्ला | needs native-speaker review |
| `shell.footerLocal` | A little local makes a big difference. | थोड़ा सा लोकल, बहुत बड़ा फ़र्क। | needs native-speaker review |
| `shell.footerMade` | Made for your neighbourhood. Made for you. | आपके मोहल्ले के लिए। आपके लिए। | needs native-speaker review |
| `shell.footerSecure` | Secure & trusted | सुरक्षित और विश्वसनीय | needs native-speaker review |
| `shell.basketOne` | {{count}} item in your basket | टोकरी में {{count}} सामान | needs native-speaker review |
| `shell.basketMany` | {{count}} items in your basket | टोकरी में {{count}} सामान | needs native-speaker review |
| `shell.freeUnlocked` | Free delivery unlocked | मुफ़्त डिलीवरी उपलब्ध | needs native-speaker review |
| `shell.freshFromLocal` | Fresh from your local shop | आपकी नज़दीकी दुकान से ताज़ा | needs native-speaker review |
| `shell.viewBasket` | View basket | टोकरी देखें | needs native-speaker review |
| `shell.askOokAi` | Ask Ook AI | Ook AI से पूछें | needs native-speaker review |
| `landing.browseGuest` | Browse as Guest → | अतिथि के रूप में देखें → | needs native-speaker review |
| `landing.kicker` | YOUR NEIGHBOURHOOD, CONNECTED | आपका मोहल्ला, जुड़ा हुआ | needs native-speaker review |
| `landing.heroTitlePrefix` | A little more local. | थोड़ा और लोकल। | needs native-speaker review |
| `landing.heroTitleLine2` | A lot more | बहुत अधिक | needs native-speaker review |
| `landing.heroTitleEm` | savings. | बचत। | needs native-speaker review |
| `landing.heroSubtitle` | Fresh groceries, familiar shops, Smart Cart AI comparison, and real-time live GPS distance in Panipat. | ताज़ा किराना, जानी-पहचानी दुकानें, Smart Cart AI तुलना और पानीपत में रीयल-टाइम GPS दूरी। | needs native-speaker review |
| `landing.perkLocalTitle` | Local Shops | नज़दीकी दुकानें | needs native-speaker review |
| `landing.perkLocalDesc` | Direct access to trusted stores around your corner | आपके कोने की भरोसेमंद दुकानों तक सीधी पहुंच | needs native-speaker review |
| `landing.perkAiTitle` | Smart Cart AI | Smart Cart AI | needs native-speaker review |
| `landing.perkAiDesc` | Compare complete basket totals across shops | दुकानों के बीच पूरी टोकरी की कीमत तुलना करें | needs native-speaker review |
| `landing.perkDistTitle` | Live Distance | लाइव दूरी | needs native-speaker review |
| `landing.perkDistDesc` | Accurate road distance & delivery times in Panipat | पानीपत में सटीक सड़क दूरी और डिलीवरी समय | needs native-speaker review |
| `landing.perkFastTitle` | Fast Delivery | तेज़ डिलीवरी | needs native-speaker review |
| `landing.perkFastDesc` | Neighbourhood delivery right to your doorstep in 20-30m | 20-30 मिनट में आपके दरवाज़े पर मोहल्ले की डिलीवरी | needs native-speaker review |
| `landing.loginBtn` | Log In to Ook Mart | Ook Mart में लॉग इन करें | needs native-speaker review |
| `landing.signupBtn` | Create Account / Sign Up | नया खाता बनाएं / साइन अप | needs native-speaker review |
| `landing.exploreGuestBtn` | Explore Marketplace as Guest | अतिथि के रूप में बाज़ार देखें | needs native-speaker review |
| `landing.rolePortalHeader` | Log in directly by role: | भूमिका से सीधे लॉग इन करें: | needs native-speaker review |
| `landing.rolePortalSub` | 1-tap demo sign in | 1-टैप डेमो साइन इन | needs native-speaker review |
| `role.customer` | Customer | ग्राहक | needs native-speaker review |
| `role.shopkeeper` | Shopkeeper | दुकानदार | needs native-speaker review |
| `role.driver` | Delivery Partner | डिलीवरी पार्टनर | needs native-speaker review |
| `role.wholesaler` | Wholesaler | थोक विक्रेता | needs native-speaker review |
| `role.admin` | Admin | एडमिन | needs native-speaker review |
| `auth.loginTab` | Log In | लॉग इन | needs native-speaker review |
| `auth.signupTab` | Sign Up | साइन अप | needs native-speaker review |
| `auth.selectRoleTitle` | Select Account Role | खाते की भूमिका चुनें | needs native-speaker review |
| `auth.selectRoleLoginSub` | Choose the role you are logging in for | लॉग इन के लिए अपनी भूमिका चुनें | needs native-speaker review |
| `auth.selectRoleSignupSub` | Choose the role you are signing up for | साइन अप के लिए अपनी भूमिका चुनें | needs native-speaker review |
| `auth.roleBadge` | {{role}} ROLE | {{role}} भूमिका | needs native-speaker review |
| `auth.roleDescCustomer` | Shop fresh daily essentials, compare prices with Smart Cart AI, and track live deliveries. | ताज़ा रोज़मर्रा का सामान खरीदें, Smart Cart AI से दाम मिलाएं और लाइव डिलीवरी ट्रैक करें। | needs native-speaker review |
| `auth.roleDescShopkeeper` | Manage your store inventory, accept customer orders, and set live delivery radius. | दुकान का स्टॉक संभालें, ग्राहक ऑर्डर स्वीकार करें और लाइव डिलीवरी दायरा तय करें। | needs native-speaker review |
| `auth.roleDescDriver` | Receive delivery pickup requests, view distance & navigation route to shops, and earn per drop. | डिलीवरी पिकअप अनुरोध पाएं, दुकान का रास्ता देखें और हर डिलीवरी पर कमाएं। | needs native-speaker review |
| `auth.roleDescWholesaler` | Supply bulk inventory to retail stores, manage B2B trade orders, and issue GST invoices. | रिटेल दुकानों को थोक सामान सप्लाई करें, B2B ऑर्डर संभालें और GST बिल जारी करें। | needs native-speaker review |
| `auth.roleDescAdmin` | Platform operations, catalog review, and merchant verification. | प्लेटफ़ॉर्म संचालन, कैटलॉग समीक्षा और व्यापारी सत्यापन। | needs native-speaker review |
| `auth.mobileLabel` | Mobile Phone Number | मोबाइल फ़ोन नंबर | needs native-speaker review |
| `auth.sendOtpBtn` | Send OTP Verification Code | OTP सत्यापन कोड भेजें | needs native-speaker review |
| `auth.sendingOtpBtn` | Sending OTP… | OTP भेजा जा रहा है… | needs native-speaker review |
| `auth.enterOtpLabel` | Enter 6-Digit OTP | 6-अंकों का OTP दर्ज करें | needs native-speaker review |
| `auth.sentToPhone` | Sent to +91 {{digits}} | +91 {{digits}} पर भेजा गया | needs native-speaker review |
| `auth.verifyOtpBtn` | Verify & Continue | सत्यापित करें और आगे बढ़ें | needs native-speaker review |
| `auth.verifyingBtn` | Verifying… | सत्यापन हो रहा है… | needs native-speaker review |
| `auth.changePhone` | Change mobile number | मोबाइल नंबर बदलें | needs native-speaker review |
| `auth.completeProfileLabel` | Complete Your Profile | अपनी प्रोफ़ाइल पूरी करें | needs native-speaker review |
| `auth.completeProfileSub` | Enter your name to activate your Ook Mart account | अपना Ook Mart खाता सक्रिय करने के लिए नाम दर्ज करें | needs native-speaker review |
| `auth.saveNameBtn` | Save Name & Enter App | नाम सहेजें और ऐप में जाएं | needs native-speaker review |
| `auth.savingBtn` | Saving… | सहेजा जा रहा है… | needs native-speaker review |
| `auth.demoDivider` | OR 1-CLICK DEMO ACCESS | या 1-क्लिक डेमो प्रवेश | needs native-speaker review |
| `auth.errInvalidPhone` | Enter a valid 10-digit Indian mobile number. | मान्य 10-अंकों का भारतीय मोबाइल नंबर दर्ज करें। | needs native-speaker review |
| `auth.errSendOtp` | Unable to send OTP. | OTP भेजने में असमर्थ। | needs native-speaker review |
| `auth.errInvalidOtpFormat` | Enter the 6-digit OTP code. | 6-अंकों का OTP कोड दर्ज करें। | needs native-speaker review |
| `auth.errVerifyOtp` | Invalid or expired OTP. | अमान्य या समय-समाप्त OTP। | needs native-speaker review |
| `auth.errShortName` | Enter your full name (at least 2 characters). | अपना पूरा नाम दर्ज करें (कम से कम 2 अक्षर)। | needs native-speaker review |
| `auth.errSaveName` | Unable to save profile name. | प्रोफ़ाइल नाम सहेजने में असमर्थ। | needs native-speaker review |
| `auth.toastOtpSent` | OTP sent. Enter 6-digit verification code. | OTP भेजा गया। 6-अंकों का सत्यापन कोड दर्ज करें। | needs native-speaker review |
| `auth.toastVerifiedNeedName` | Mobile verified! Tell us your name to finish setup. | मोबाइल सत्यापित! सेटअप पूरा करने के लिए अपना नाम बताएं। | needs native-speaker review |
| `auth.toastWelcomeBack` | Welcome back, {{name}}! | वापसी पर स्वागत है, {{name}}! | needs native-speaker review |
| `auth.toastAccountReady` | Account ready! Signed in as {{name}}. | खाता तैयार है! {{name}} के रूप में लॉग इन। | needs native-speaker review |
| `auth.signedInToast` | Signed in as {{name}} ({{role}}). | {{name}} ({{role}}) के रूप में लॉग इन किया गया। | needs native-speaker review |
| `auth.switchedRoleToast` | Switched active role to {{role}}. | सक्रिय भूमिका बदलकर {{role}} की गई। | needs native-speaker review |
| `auth.loggedOutToast` | Logged out. Welcome to Ook Mart! | लॉग आउट हो गया। Ook Mart में आपका स्वागत है! | needs native-speaker review |
| `auth.quickLoginUnavailable` | Quick login unavailable. | त्वरित लॉग इन उपलब्ध नहीं है। | needs native-speaker review |
| `auth.unableSwitchRole` | Unable to switch role. | भूमिका बदलने में असमर्थ। | needs native-speaker review |
| `modal.switchTitle` | Switch account | खाता बदलें | needs native-speaker review |
| `modal.switchSub` | One neighbourhood. Many ways to belong. | एक मोहल्ला। जुड़ने के कई तरीके। | needs native-speaker review |
| `modal.switchCustomerSub` | Personal account | व्यक्तिगत खाता | needs native-speaker review |
| `modal.switchCustomerDesc` | Shop local with Smart Cart AI | Smart Cart AI के साथ लोकल खरीदारी करें | needs native-speaker review |
| `modal.switchShopkeeperSub` | Sharma General Store | शर्मा जनरल स्टोर | needs native-speaker review |
| `modal.switchShopkeeperDesc` | Manage store inventory & orders | दुकान का स्टॉक और ऑर्डर संभालें | needs native-speaker review |
| `modal.switchDriverSub` | Panipat Fleet Partner | पानीपत फ़्लीट पार्टनर | needs native-speaker review |
| `modal.switchDriverDesc` | Pick up orders & deliver to neighbours | ऑर्डर उठाएं और पड़ोसियों तक पहुंचाएं | needs native-speaker review |
| `modal.switchWholesalerSub` | Bharat Wholesale Traders | भारत होलसेल ट्रेडर्स | needs native-speaker review |
| `modal.switchWholesalerDesc` | Supply bulk goods to retail shops | रिटेल दुकानों को थोक माल सप्लाई करें | needs native-speaker review |
| `modal.goLandingBtn` | Go to Welcome & Login Page | स्वागत और लॉग इन पृष्ठ पर जाएं | needs native-speaker review |
| `modal.switchFootDev` | 1-tap switch across your roles or dev test accounts. | अपनी भूमिकाओं या डेमो खातों के बीच 1-टैप बदलाव। | needs native-speaker review |
| `modal.switchFootProd` | Switch between your held account roles. | अपने सक्रिय खाता भूमिकाओं के बीच बदलें। | needs native-speaker review |
| `discover.greeting` | Good morning, Ananya | सुप्रभात, अनन्या | needs native-speaker review |
| `discover.nearbyTitle` | Discover your neighbourhood | अपना मोहल्ला खोजें | needs native-speaker review |
| `discover.subtitle` | Your favourite local shops. A smarter way to shop. | आपकी पसंदीदा स्थानीय दुकानें। खरीदारी का स्मार्ट तरीका। | needs native-speaker review |
| `discover.modeDelivery` | Delivery | डिलीवरी | needs native-speaker review |
| `discover.modeVisit` | Visit store | दुकान पर जाएं | needs native-speaker review |
| `discover.pantryAlertTitle` | Household Pantry Alert: Vita Full Cream Milk runs out tomorrow | घरेलू पेंट्री अलर्ट: वीटा फुल क्रीम दूध कल खत्म होगा | needs native-speaker review |
| `discover.pantryAlertSub` | Estimated based on your family pace · In stock at Verma Kirana | आपके परिवार की खपत के अनुमान पर आधारित · वर्मा किराना में उपलब्ध | needs native-speaker review |
| `discover.reorderBtn` | ⚡ 1-Tap Reorder ({{price}}) | ⚡ 1-टैप रीऑर्डर ({{price}}) | needs native-speaker review |
| `discover.qrPassBtn` | 📱 In-Store QR Pass | 📱 इन-स्टोर QR पास | needs native-speaker review |
| `discover.toastAddedMilk` | Added Vita Milk to basket! | वीटा दूध टोकरी में जोड़ा गया! | needs native-speaker review |
| `discover.heroKicker` | GOOD FOR YOU. GREAT FOR YOUR NEIGHBOURHOOD. | आपके लिए अच्छा। आपके मोहल्ले के लिए बेहतरीन। | needs native-speaker review |
| `discover.heroTitle1` | A little more local. | थोड़ा और लोकल। | needs native-speaker review |
| `discover.heroTitle2` | A lot more | बहुत अधिक | needs native-speaker review |
| `discover.heroTitleEm` | caring. | अपनापन। | needs native-speaker review |
| `discover.heroDesc1` | Fresh essentials, familiar faces, and better value. | ताज़ा ज़रूरी सामान, जाने-पहचाने चेहरे और बेहतर कीमत। | needs native-speaker review |
| `discover.heroDesc2` | Discover the best of your neighbourhood, all in one place with Ook Mart. | Ook Mart के साथ एक ही जगह अपने मोहल्ले की सबसे अच्छी दुकानें खोजें। | needs native-speaker review |
| `discover.heroCta` | Explore nearby shops | नज़दीकी दुकानें देखें | needs native-speaker review |
| `discover.joinPrefix` | Join | जुड़ें | needs native-speaker review |
| `discover.joinCount` | 2,400+ | 2,400+ | needs native-speaker review |
| `discover.joinSuffix` | neighbours shopping local | लोकल खरीदारी करने वाले पड़ोसी | needs native-speaker review |
| `discover.photoTitle` | Fresh from your neighbourhood | सीधे आपके मोहल्ले से ताज़ा | needs native-speaker review |
| `discover.photoSub` | Not a warehouse miles away. | मीलों दूर किसी गोदाम से नहीं। | needs native-speaker review |
| `discover.smartTitle` | Your list. The best local deal. | आपकी सूची। सबसे बेहतर लोकल डील। | needs native-speaker review |
| `discover.smartBadge` | SMART CART AI | SMART CART AI | needs native-speaker review |
| `discover.smartDesc` | Compare your entire shopping list across nearby shops. Save money, not just time. | नज़दीकी दुकानों में अपनी पूरी खरीदारी सूची की तुलना करें। समय और पैसा दोनों बचाएं। | needs native-speaker review |
| `discover.smartCta` | Build my smart cart | स्मार्ट कार्ट बनाएं | needs native-speaker review |
| `discover.catHeading` | What’s on your list? | आपकी सूची में क्या है? | needs native-speaker review |
| `discover.catSub` | Everyday essentials, just around the corner. | रोज़मर्रा की ज़रूरतें, बस आपके कोने पर। | needs native-speaker review |
| `discover.shopsHeading` | Good shops. Great neighbours. | अच्छी दुकानें। बढ़िया पड़ोसी। | needs native-speaker review |
| `discover.shopsSub` | Trusted local shops, ready to serve you. | विश्वसनीय स्थानीय दुकानें, आपकी सेवा के लिए तैयार। | needs native-speaker review |
| `discover.viewAllShops` | View all shops | सभी दुकानें देखें | needs native-speaker review |
| `discover.showingTwoOf` | Showing 2 of {{count}} shops | {{count}} में से 2 दुकानें दिख रही हैं | needs native-speaker review |
| `discover.shopsNearYou` | {{count}} shops near you | आपके पास {{count}} दुकानें | needs native-speaker review |
| `discover.showAllShops` | Show all {{count}} shops nearby | पास की सभी {{count}} दुकानें देखें | needs native-speaker review |
| `discover.filterAll` | All shops | सभी दुकानें | needs native-speaker review |
| `discover.filterFree` | Free delivery | मुफ़्त डिलीवरी | needs native-speaker review |
| `discover.filterRated` | Top rated | शीर्ष रेटेड | needs native-speaker review |
| `discover.filterOpen` | Open now | अभी खुली | needs native-speaker review |
| `discover.rewardEyebrow` | A LITTLE THANK YOU FOR SHOPPING LOCAL | लोकल खरीदारी के लिए छोटा सा धन्यवाद | needs native-speaker review |
| `discover.rewardTitle` | Your neighbourhood gives back. | आपका मोहल्ला आपको इनाम देता है। | needs native-speaker review |
| `discover.rewardDesc` | You’ve earned 240 Ook Points. There’s more in store. | आपने 240 Ook पॉइंट्स कमाए हैं। अभी और भी बाकी है। | needs native-speaker review |
| `discover.rewardCta` | Explore your rewards | अपने इनाम देखें | needs native-speaker review |
| `discover.ookPoints` | OOK POINTS | OOK पॉइंट्स | needs native-speaker review |
| `discover.listTitle` | Forgot something? Not anymore. | कुछ भूल गए? अब नहीं। | needs native-speaker review |
| `discover.listDesc` | Make a list. Leave the remembering to us. | सूची बनाएं। याद रखने की चिंता हम पर छोड़ें। | needs native-speaker review |
| `discover.listCta` | Create a shopping list | खरीदारी सूची बनाएं | needs native-speaker review |
| `discover.favHeading` | Your everyday favourites | आपकी रोज़ाना की पसंद | needs native-speaker review |
| `discover.favSub` | A little less searching. A little more living. | कम खोजबीन। ज़्यादा सुकून। | needs native-speaker review |
| `discover.exploreProducts` | Explore all products | सभी उत्पाद देखें | needs native-speaker review |
| `discover.findMoreProducts` | Find more products ({{extra}} more essentials) | और उत्पाद खोजें ({{extra}} और सामान) | needs native-speaker review |
| `shopCard.openBadge` | ● Open now | ● अभी खुला | needs native-speaker review |
| `shopCard.freeDelivery` | Free delivery | मुफ़्त डिलीवरी | needs native-speaker review |
| `shopCard.paidDelivery` | {{fee}} delivery | {{fee}} डिलीवरी | needs native-speaker review |
| `shopCard.minOrder` | Min. ₹{{min}} | न्यूनतम ₹{{min}} | needs native-speaker review |
| `shopCard.ownerPrefix` | Owner: | मालिक: | needs native-speaker review |
| `shopCard.inventoryFresh` | Inventory updated 5 min ago | स्टॉक 5 मिनट पहले अपडेट | needs native-speaker review |
| `shopDetail.pill` | Open now · Closes at 10 pm | अभी खुला · रात 10 बजे बंद | needs native-speaker review |
| `shopDetail.distanceFromLive` | {{distance}} km from your live location | आपकी लाइव लोकेशन से {{distance}} किमी दूर | needs native-speaker review |
| `shopDetail.reviews` | 128 reviews | 128 समीक्षाएं | needs native-speaker review |
| `shopDetail.deliveryTime` | {{time}} min delivery | {{time}} मिनट डिलीवरी | needs native-speaker review |
| `shopDetail.minOrder` | Min. order {{min}} | न्यूनतम ऑर्डर {{min}} | needs native-speaker review |
| `shopDetail.stripSub` | Fresh stock updated 5 minutes ago · Delivery and pickup available | स्टॉक 5 मिनट पहले अपडेट · डिलीवरी और पिकअप उपलब्ध | needs native-speaker review |
| `shopDetail.shopDetails` | Shop details | दुकान विवरण | needs native-speaker review |
| `shopDetail.calcRouteBtn` | Calculate Route & Delivery Time ({{distance}} km) | रूट और डिलीवरी समय निकालें ({{distance}} किमी) | needs native-speaker review |
| `shopDetail.itemsHeading` | Shop everyday essentials | रोज़मर्रा के ज़रूरी सामान खरीदें | needs native-speaker review |
| `shopDetail.itemsSub` | Current listed prices. Subject to availability. | वर्तमान सूचीबद्ध मूल्य। उपलब्धता के अधीन। | needs native-speaker review |
| `shopkeeper.eyebrow` | OOK MART FOR BUSINESS | OOK MART व्यापार के लिए | needs native-speaker review |
| `shopkeeper.dashTitle` | Your business, at a glance. | आपका व्यापार, एक नज़र में। | needs native-speaker review |
| `shopkeeper.dashWelcome` | Welcome back. Here’s what’s happening at {{store}}. | वापसी पर स्वागत है। {{store}} की ताज़ा गतिविधि देखें। | needs native-speaker review |
| `shopkeeper.addProduct` | Add product | उत्पाद जोड़ें | needs native-speaker review |
| `shopkeeper.metricRevenue` | Revenue today | आज की कमाई | needs native-speaker review |
| `shopkeeper.metricRevenueSub` | 12.8% from yesterday | कल से 12.8% अधिक | needs native-speaker review |
| `shopkeeper.metricActiveOrders` | Active orders | सक्रिय ऑर्डर | needs native-speaker review |
| `shopkeeper.metricActiveOrdersSub` | 8 awaiting fulfilment | 8 तैयार किए जा रहे हैं | needs native-speaker review |
| `shopkeeper.metricInStock` | Products in stock | स्टॉक में उत्पाद | needs native-speaker review |
| `shopkeeper.metricInStockSub` | 12 running low | 12 कम हो रहे हैं | needs native-speaker review |
| `shopkeeper.metricCustomers` | Business customers | व्यापारिक ग्राहक | needs native-speaker review |
| `shopkeeper.metricCustomersSub` | 6 new this week | इस सप्ताह 6 नए | needs native-speaker review |
| `shopkeeper.recentOrdersHeading` | Recent orders | हालिया ऑर्डर | needs native-speaker review |
| `shopkeeper.recentOrdersSub` | Manage your latest customer orders | अपने ताज़ा ग्राहक ऑर्डर संभालें | needs native-speaker review |
| `shopkeeper.colOrderCustomer` | Order / Customer | ऑर्डर / ग्राहक | needs native-speaker review |
| `shopkeeper.colAmount` | Amount | राशि | needs native-speaker review |
| `shopkeeper.colStatus` | Status | स्थिति | needs native-speaker review |
| `shopkeeper.colAction` | Action | कार्रवाई | needs native-speaker review |
| `shopkeeper.statusNew` | New order | नया ऑर्डर | needs native-speaker review |
| `shopkeeper.statusProcessing` | Processing | तैयार हो रहा | needs native-speaker review |
| `shopkeeper.markReady` | Mark ready | तैयार चिह्नित करें | needs native-speaker review |
| `shopkeeper.markedReadyToast` | Order marked ready for fulfilment | ऑर्डर डिलीवरी के लिए तैयार चिह्नित | needs native-speaker review |
| `shopkeeper.catHeading` | Your product catalogue | आपका उत्पाद कैटलॉग | needs native-speaker review |
| `shopkeeper.catSub` | Keep your inventory fresh and up to date | अपनी इन्वेंटरी ताज़ा और अपडेट रखें | needs native-speaker review |
| `shopProfile.verified` | Business Verified | सत्यापित व्यापार | needs native-speaker review |
| `shopProfile.todaySales` | Today's Sales | आज की बिक्री | needs native-speaker review |
| `shopProfile.activeOrders` | Active Orders | सक्रिय ऑर्डर | needs native-speaker review |
| `shopProfile.products` | Products | उत्पाद | needs native-speaker review |
| `shopProfile.rating` | Rating | रेटिंग | needs native-speaker review |
| `shopProfile.menuDashTitle` | Store Dashboard & Orders | स्टोर डैशबोर्ड और ऑर्डर | needs native-speaker review |
| `shopProfile.menuDashSub` | Manage inventory, orders and store revenue | इन्वेंटरी, ऑर्डर और कमाई संभालें | needs native-speaker review |
| `shopProfile.menuAddTitle` | Add New Product to Catalogue | कैटलॉग में नया उत्पाद जोड़ें | needs native-speaker review |
| `shopProfile.menuAddSub` | Upload items, update prices & stock | सामान अपलोड करें, दाम और स्टॉक बदलें | needs native-speaker review |
| `shopProfile.menuSwitchTitle` | Switch Business Role / Account | व्यापार भूमिका / खाता बदलें | needs native-speaker review |
| `shopProfile.menuSwitchSub` | Customer, Shopkeeper, Delivery Partner | ग्राहक, दुकानदार, डिलीवरी पार्टनर | needs native-speaker review |
| `shopProfile.menuHomeTitle` | Welcome & Login Portal | स्वागत और लॉग इन पोर्टल | needs native-speaker review |
| `shopProfile.menuHomeSub` | Return to front gateway | मुख्य पृष्ठ पर वापस जाएं | needs native-speaker review |
| `shopProfile.menuLangTitle` | App Language / ऐप की भाषा | ऐप की भाषा / App Language | needs native-speaker review |
| `shopProfile.menuLangSub` | Current: {{langName}} — tap to switch | वर्तमान: {{langName}} — बदलने के लिए टैप करें | needs native-speaker review |
| `shopProfile.menuLogoutTitle` | Log out of Store Account | स्टोर खाते से लॉग आउट करें | needs native-speaker review |
| `shopProfile.menuLogoutSub` | End session and return to guest mode | सत्र समाप्त करें और अतिथि मोड में लौटें | needs native-speaker review |
| `shopProfile.logoutToast` | Logged out of merchant account. | व्यापारी खाते से लॉग आउट हो गया। | needs native-speaker review |
| `shopProfile.footerTag` | Ook Mart Merchant Portal · Panipat v2.4 | Ook Mart व्यापारी पोर्टल · पानीपत v2.4 | needs native-speaker review |
| `addProduct.badge` | 🏪 SHOPKEEPER INVENTORY PORTAL | 🏪 दुकानदार इन्वेंटरी पोर्टल | needs native-speaker review |
| `addProduct.title` | Add New Product | नया उत्पाद जोड़ें | needs native-speaker review |
| `addProduct.subtitle` | Enter only the basic pack details. Full ingredients, FSSAI licenses, and lab purity evidence will be automatically resolved and cached in the internal Global Catalog. | केवल बुनियादी पैक विवरण दर्ज करें। सामग्री, FSSAI लाइसेंस और शुद्धता जानकारी ग्लोबल कैटलॉग में स्वतः जुड़ जाएगी। | needs native-speaker review |
| `addProduct.noticeTitle` | ⚡ Automated Quality Intelligence | ⚡ स्वचालित गुणवत्ता जानकारी | needs native-speaker review |
| `addProduct.noticeBody` | If this item is already in our internal Global Catalog, quality details attach instantly. Otherwise, Gemini AI researches online specs and caches them for future lookups. | यदि यह उत्पाद पहले से हमारे ग्लोबल कैटलॉग में है, तो विवरण तुरंत जुड़ जाते हैं। अन्यथा Gemini AI ऑनलाइन विवरण लाकर सहेजता है। | needs native-speaker review |
| `addProduct.nameLabel` | Product Name * | उत्पाद का नाम * | needs native-speaker review |
| `addProduct.namePlaceholder` | e.g. Vita Pure Desi Cow Ghee | उदा. वीटा शुद्ध देसी गाय का घी | needs native-speaker review |
| `addProduct.brandLabel` | Brand / Company * | ब्रांड / कंपनी * | needs native-speaker review |
| `addProduct.brandPlaceholder` | e.g. Vita Haryana / Amul | उदा. वीटा हरियाणा / अमूल | needs native-speaker review |
| `addProduct.sizeLabel` | Package Size / Weight * | पैक आकार / वज़न * | needs native-speaker review |
| `addProduct.sizePlaceholder` | e.g. 1 L, 500 g, 5 kg | उदा. 1 लीटर, 500 ग्राम, 5 किग्रा | needs native-speaker review |
| `addProduct.mrpLabel` | MRP (Printed on Pack) ₹ * | MRP (पैक पर छपा दाम) ₹ * | needs native-speaker review |
| `addProduct.priceLabel` | Store Selling Price ₹ * | दुकान बिक्री मूल्य ₹ * | needs native-speaker review |
| `addProduct.mfgLabel` | Manufacturing Date (MFG) | निर्माण तिथि (MFG) | needs native-speaker review |
| `addProduct.catLabel` | Category | श्रेणी | needs native-speaker review |
| `addProduct.submitBtn` | ⚡ Submit & Auto-Enrich Product | ⚡ जमा करें और ऑटो-संपूर्ण करें | needs native-speaker review |
| `addProduct.submittingBtn` | ⏳ Enriching via Global Catalog / Gemini... | ⏳ ग्लोबल कैटलॉग / Gemini से विवरण ला रहे हैं... | needs native-speaker review |
| `addProduct.toastSuccess` | ✨ "{{name}}" added to store! Quality enriched & cached in Global Catalog. | ✨ "{{name}}" दुकान में जोड़ा गया! गुणवत्ता विवरण ग्लोबल कैटलॉग में सहेजे गए। | needs native-speaker review |
| `addProduct.toastFallback` | Product added with local standard catalog. | उत्पाद स्थानीय मानक कैटलॉग के साथ जोड़ा गया। | needs native-speaker review |
| `addProduct.toastOffline` | ✓ "{{name}}" added with offline standard catalog. | ✓ "{{name}}" ऑफ़लाइन मानक कैटलॉग के साथ जोड़ा गया। | needs native-speaker review |
| `customerPrefs.languageHeading` | App Language | ऐप की भाषा | needs native-speaker review |
| `customerPrefs.languageSub` | Choose your preferred display language | अपनी पसंदीदा प्रदर्शन भाषा चुनें | needs native-speaker review |
| `customerPrefs.languageSavedToast` | Language switched to {{langName}}. | भाषा बदलकर {{langName}} कर दी गई। | needs native-speaker review |

> **Phase B Additions (`274` keys added in `WP-7b..WP-7d`, bringing total to `536` keys)**: All `customerQr.*`, `scanner.*`, `pos.*`, `shopDetail.closedBanner`, `cart.*`, `orders.*`, `payment.*`, `receipt.*`, `bills.*`, and `ledger.*` keys in `src/i18n/en.json` and `src/i18n/hi.json` are parity-tested by `tests/i18n/i18n.test.ts` (`4/4` pass) and **require native Hindi merchant/kirana copy review** before launch.

### Customer banners

Carousel labels, navigation, sponsorship disclosure and external-link confirmation have English and Hindi translations. Admin controls are English.
