# Moon Coffee Docker

This Compose stack contains MySQL, the Spring Boot API, the React website, and Expo development servers for MoonCoffee, MoonStaff, and MoonManager.

## Start locally

1. Copy `.env.example` to `.env`.
2. Set `LAN_HOST` to this computer's Wi-Fi IPv4 address and replace both MySQL passwords. The backend callback URLs and mobile API URLs use this value, so update only `LAN_HOST` if the Wi-Fi IP changes.
3. Stop any local processes using ports 8080, 5173, 8081–8083. MySQL is published on host port 3307 by default so it can coexist with a local MySQL on 3306; change `MYSQL_HOST_PORT` if needed.
4. From the project root, run `docker compose up --build`.
5. Open the website at `http://localhost:5173`. On a phone using the same Wi-Fi, use the Expo QR/link printed by the matching mobile service:
   - MoonCoffee: port `8081`
   - MoonStaff: port `8082`
   - MoonManager: port `8083`

The mobile containers run Expo/Metro for development. A native Android/iOS app is an APK/AAB or signed iOS build; it is not itself a Docker container. Build and distribute those separately when preparing a release.

## Database and existing data

MySQL data is persisted in the `mooncoffee_mysql` Docker volume. The first start creates an empty `danang_coffee_db`; the backend applies its existing Hibernate schema update. It does not import a database from the host automatically. Back up the host database first, then import a full SQL dump into the new container if the current records are needed.

To stop the stack without deleting data, run `docker compose down`. Do not use `docker compose down -v` unless the MySQL volume and its data should be deleted.

## Services

- Website: `http://localhost:5173` (Nginx serves the SPA and proxies `/api` and `/ws` to the API).
- API: `http://localhost:8080`.
- MySQL: `localhost:3307` by default (`MYSQL_HOST_PORT`).
- Expo/Metro: ports `8081`, `8082`, and `8083`.
