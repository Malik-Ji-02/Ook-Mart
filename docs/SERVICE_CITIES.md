# Service cities

Open Admin → Service cities to add or edit a city, set its centre coordinates and service radius, and enable or disable it. The initial city is taken from the service environment settings when migration 025 runs.

Customers and shopkeepers select an enabled city during initial setup or use the location permission button to match their coordinates against an enabled radius. The location can be changed from the location menu. Manual selection records the city centre as an approximate location. GPS is requested when the user chooses the button. Coordinates are supplied by the device and are not proof of physical presence.

Admin → Advertising banners includes a target city selector. All-city banners appear alongside the selected city's banners. When no matching live banners exist the existing welcome banner remains.

Run `npm run db:migrate` and `npm run dev` for another environment. The configured project database has migration 025 applied. Existing accounts without a city must select one on their next sign-in.

Verification passed for the city admin browser flow, GPS resolution, city-targeted banner visibility and disabled-city access. Native device permission behavior and production deployment remain unverified.
