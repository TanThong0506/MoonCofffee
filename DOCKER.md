# Moon Coffee Docker

This Compose stack contains MySQL, the Spring Boot API, the React website, and Expo development servers for MoonCoffee, MoonStaff, and MoonManager.

## Start locally

1. Copy `.env.example` to `.env`.
2. Set `LAN_HOST` to this computer's Wi-Fi IPv4 address and replace both MySQL passwords. The backend callback URLs and mobile API URLs use this value, so update only `LAN_HOST` if the Wi-Fi IP changes.
3. Stop any local processes using ports 8080, 5173, 8081–8083. MySQL is published on host port 3307 by default so it can coexist with a local MySQL on 3306; change `MYSQL_HOST_PORT` if needed. The API and website bind addresses are configurable for a cloud deployment.
4. From the project root, run `docker compose up --build`.
5. Open the website at `http://localhost:5173`. On a phone using the same Wi-Fi, use the Expo QR/link printed by the matching mobile service:
   - MoonCoffee: port `8081`
   - MoonStaff: port `8082`
   - MoonManager: port `8083`

The mobile containers run Expo/Metro for development. A native Android/iOS app is an APK/AAB or signed iOS build; it is not itself a Docker container. Build and distribute those separately when preparing a release.

## Small EC2 deployment

Use a separate `.env` on the server and keep the database and API bound to loopback. Set `LAN_HOST` to the instance's public IP, set `WEB_HOST_PORT=80`, set `MYSQL_BIND_ADDRESS=127.0.0.1` and `API_BIND_ADDRESS=127.0.0.1`, and set both `SMARTCOFFEE_BACKEND_URL` and `SMARTCOFFEE_FRONTEND_URL` to `http://<public-ip>`. Replace the MySQL passwords with strong unique values. Add external service credentials only when those features are needed.

Build sequentially on a small instance, then start only the production services:

```bash
docker compose --parallel 1 build server web
docker compose up -d mysql server web
```

This does not start the Expo development servers. Use EAS to build installable mobile apps and point their API URL at the public HTTPS site before distributing them. Do not expose MySQL or the API ports in the EC2 security group.

## Database and existing data

MySQL data is persisted in the `mooncoffee_mysql` Docker volume. The first start creates an empty `danang_coffee_db`; the backend applies its existing Hibernate schema update. It does not import a database from the host automatically. Back up the host database first, then import a full SQL dump into the new container if the current records are needed.

To stop the stack without deleting data, run `docker compose down`. Do not use `docker compose down -v` unless the MySQL volume and its data should be deleted.

## Services

- Website: `http://localhost:5173` (Nginx serves the SPA and proxies `/api` and `/ws` to the API).
- API: `http://localhost:8080`.
- MySQL: `localhost:3307` by default (`MYSQL_HOST_PORT`).
- Expo/Metro: ports `8081`, `8082`, and `8083`.
