# Coni Wallet API

REST API for generating and managing **iOS Wallet Passes** (`.pkpass`) using Apple's PassKit framework.

Built with Node.js + Express and the [`passkit-generator`](https://github.com/alexandercerutti/passkit-generator) library, which implements the [Apple Wallet Pass Format Specification](https://developer.apple.com/documentation/walletpasses).

---

## Features

- Generate signed `.pkpass` files for all 5 Apple Wallet pass types
- Full **Apple Wallet Web Service** protocol support (device registration, pass updates, push notifications)
- API key authentication for internal endpoints
- Per-request image overrides (base64 PNG)

## Pass types supported

| Type          | Use case                               |
|---------------|----------------------------------------|
| `generic`     | Membership cards, ID cards             |
| `eventTicket` | Concerts, sports, cinema               |
| `boardingPass`| Flights, trains, buses                 |
| `coupon`      | Discounts, promotional offers          |
| `storeCard`   | Loyalty cards, gift cards              |

---

## Prerequisites

- **Node.js** >= 18
- An **Apple Developer** account
- A registered **Pass Type ID** (`pass.com.yourcompany.*`)
- Signing certificates in PEM format (see [`certificates/README.md`](certificates/README.md))

---

## Quick start

```bash
# 1. Install dependencies
npm install

# 2. Set up environment
cp .env.example .env
# Edit .env with your Apple credentials

# 3. Add certificates (see certificates/README.md)

# 4. Start the server
npm start          # production
npm run dev        # development (auto-reload)
```

---

## API Reference

### Authentication

Protected endpoints require the `X-API-Key` header (or `Authorization: Bearer <key>`).
Set `API_KEY` in `.env`. Leave it empty to disable auth during local development.

---

### `POST /api/passes` — Generate a pass

Returns a signed `.pkpass` binary file.

**Headers:** `X-API-Key: <key>`, `Content-Type: application/json`

**Body:**

```json
{
  "type": "eventTicket",
  "passTypeIdentifier": "pass.com.example.wallet",
  "teamIdentifier": "ABCDE12345",
  "organizationName": "Coni",
  "description": "Concert Ticket",
  "serialNumber": "ticket-2025-001",
  "backgroundColor": "rgb(30,30,40)",
  "foregroundColor": "rgb(255,255,255)",
  "labelColor": "rgb(180,180,180)",
  "logoText": "Coni Events",
  "authenticationToken": "secret-token-for-updates",
  "eventTicket": {
    "primaryFields": [
      { "key": "event", "label": "EVENT", "value": "Jazz Night" }
    ],
    "secondaryFields": [
      { "key": "location", "label": "VENUE", "value": "Blue Note, NYC" },
      { "key": "date",     "label": "DATE",  "value": "Fri 25 Apr 2025" }
    ],
    "auxiliaryFields": [
      { "key": "seat", "label": "SEAT", "value": "Row C - 12" }
    ],
    "backFields": [
      { "key": "terms", "label": "Terms", "value": "Non-transferable. No refunds." }
    ]
  },
  "barcodes": [
    {
      "message": "ticket-2025-001",
      "format": "PKBarcodeFormatQR",
      "messageEncoding": "iso-8859-1"
    }
  ],
  "images": {
    "icon.png":    "<base64-encoded PNG>",
    "icon@2x.png": "<base64-encoded PNG>",
    "logo.png":    "<base64-encoded PNG>"
  }
}
```

**Response:** `application/vnd.apple.pkpass` binary

---

### `GET /api/passes/:passTypeIdentifier/:serialNumber/info` — Pass metadata

Returns the stored pass data (internal use).

---

### `POST /api/passes/:passTypeIdentifier/:serialNumber` — Update a pass

Merges the body with the stored pass data and notifies registered devices.

---

### Apple Wallet Web Service endpoints

These are called automatically by the iOS Wallet app when a pass has `webServiceURL` and `authenticationToken` set.

| Method   | Path                                                                                       | Description            |
|----------|--------------------------------------------------------------------------------------------|------------------------|
| `GET`    | `/v1/passes/:passTypeIdentifier/:serialNumber`                                             | Fetch latest pass      |
| `POST`   | `/v1/devices/:deviceId/registrations/:passTypeIdentifier/:serialNumber`                    | Register device        |
| `DELETE` | `/v1/devices/:deviceId/registrations/:passTypeIdentifier/:serialNumber`                    | Unregister device      |
| `GET`    | `/v1/devices/:deviceId/registrations/:passTypeIdentifier?passesUpdatedSince=<ISO8601>`     | Get updated serials    |
| `POST`   | `/v1/log`                                                                                  | Receive Wallet logs    |

---

## Pass images

Each pass type uses these images (PNG, all must be provided at multiple resolutions):

| File             | Size (1×) | Required for                      |
|------------------|-----------|-----------------------------------|
| `icon.png`       | 29×29     | All (required)                    |
| `logo.png`       | 160×50    | All (recommended)                 |
| `background.png` | 180×220   | `boardingPass`, `eventTicket`     |
| `strip.png`      | 375×98    | `coupon`, `storeCard`             |
| `thumbnail.png`  | 90×90     | `generic`, `eventTicket`          |

Provide `@2x` (double) and `@3x` (triple) variants for retina displays.
Use the `images` field in the request body to supply them as base64 PNGs.
A 1×1 white placeholder `icon.png` is used automatically when none is provided.

---

## Push updates

To push pass updates to devices:

1. Set `authenticationToken` when generating the pass
2. Set `WEB_SERVICE_URL` in `.env` (must be HTTPS in production)
3. When the pass is added to Wallet, iOS will register the device at `POST /v1/devices/...`
4. Call `POST /api/passes/:passTypeIdentifier/:serialNumber` with updated fields
5. Wire up APNs in `src/routes/passes.js → _notifyDevices()` using the `apn` npm package

---

## Project structure

```
src/
  server.js              HTTP server entry point
  app.js                 Express app configuration
  config/index.js        Environment-based configuration
  routes/
    index.js             Route aggregator
    passes.js            Pass generation & update API
    appleWallet.js       Apple Wallet Web Service protocol (/v1/*)
  services/
    passService.js       passkit-generator integration
    storageService.js    In-memory pass & device registry
  middleware/
    auth.js              API key + ApplePass token auth
    errorHandler.js      Global error handler
templates/
  generic.pass/          Generic pass template
  eventTicket.pass/      Event ticket template
  boardingPass.pass/     Boarding pass template
  coupon.pass/           Coupon template
  storeCard.pass/        Store card template
certificates/
  README.md              Certificate setup instructions
```

---

## References

- [Apple Wallet Pass Design](https://developer.apple.com/design/human-interface-guidelines/wallet)
- [PassKit Package Format Reference](https://developer.apple.com/documentation/walletpasses/building_a_pass)
- [Adding a Web Service to Update Passes](https://developer.apple.com/documentation/walletpasses/adding_a_web_service_to_update_passes)
- [passkit-generator](https://github.com/alexandercerutti/passkit-generator)
