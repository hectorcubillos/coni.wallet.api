"use strict";

const express = require("express");
const router = express.Router();
const passService = require("../services/passService");
const storage = require("../services/storageService");
const config = require("../config");
const { requireApiKey } = require("../middleware/auth");

/**
 * POST /api/passes
 * Generate a signed .pkpass file and return it as a binary download.
 *
 * Body (JSON):
 * {
 *   "type": "generic" | "eventTicket" | "boardingPass" | "coupon" | "storeCard",
 *   "passTypeIdentifier": "pass.com.example.pass",  // or set APPLE_PASS_TYPE_IDENTIFIER env
 *   "teamIdentifier":     "ABCDE12345",              // or set APPLE_TEAM_IDENTIFIER env
 *   "organizationName":   "My Company",
 *   "description":        "My Pass",
 *   "serialNumber":       "optional-custom-serial",
 *   "backgroundColor":    "rgb(255,255,255)",
 *   "foregroundColor":    "rgb(0,0,0)",
 *   "labelColor":         "rgb(128,128,128)",
 *   "logoText":           "My Company",
 *   "authenticationToken": "secret-token",  // required for push-update support
 *   // Pass-type specific structure (see Apple Wallet Pass Design guidelines):
 *   "generic":      { "primaryFields": [], "secondaryFields": [], "auxiliaryFields": [], "backFields": [] },
 *   "eventTicket":  { "primaryFields": [], ... },
 *   "boardingPass": { "transitType": "PKTransitTypeAir", "primaryFields": [], "headerFields": [], ... },
 *   "coupon":       { "primaryFields": [], ... },
 *   "storeCard":    { "primaryFields": [], ... },
 *   // Barcode (optional)
 *   "barcodes": [{ "message": "value", "format": "PKBarcodeFormatQR", "messageEncoding": "iso-8859-1" }],
 *   // Images as base64-encoded PNGs (optional, override template defaults)
 *   "images": {
 *     "icon.png":        "<base64>",
 *     "icon@2x.png":     "<base64>",
 *     "icon@3x.png":     "<base64>",
 *     "logo.png":        "<base64>",
 *     "logo@2x.png":     "<base64>",
 *     "strip.png":       "<base64>",
 *     "background.png":  "<base64>",
 *     "thumbnail.png":   "<base64>"
 *   }
 * }
 */
router.post("/", requireApiKey, async (req, res, next) => {
  try {
    const { type, images, ...passData } = req.body;

    if (!type) {
      return res.status(400).json({ error: "'type' is required" });
    }

    const { buffer, serialNumber } = await passService.generate(type, passData, images || {});

    const passTypeIdentifier =
      passData.passTypeIdentifier || config.apple.passTypeIdentifier;
    storage.savePass(passTypeIdentifier, serialNumber, { ...passData, type });

    res
      .set("Content-Type", "application/vnd.apple.pkpass")
      .set("Content-Disposition", `attachment; filename="${serialNumber}.pkpass"`)
      .send(buffer);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/passes/:passTypeIdentifier/:serialNumber/info
 * Return stored pass metadata (internal use only).
 */
router.get("/:passTypeIdentifier/:serialNumber/info", requireApiKey, (req, res, next) => {
  try {
    const { passTypeIdentifier, serialNumber } = req.params;
    const entry = storage.getPass(passTypeIdentifier, serialNumber);

    if (!entry) return res.status(404).json({ error: "Pass not found" });

    res.json({ serialNumber, passTypeIdentifier, ...entry });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/passes/:passTypeIdentifier/:serialNumber
 * Update stored pass data and notify registered devices via APNs.
 */
router.post("/:passTypeIdentifier/:serialNumber", requireApiKey, async (req, res, next) => {
  try {
    const { passTypeIdentifier, serialNumber } = req.params;
    const entry = storage.getPass(passTypeIdentifier, serialNumber);

    if (!entry) return res.status(404).json({ error: "Pass not found" });

    const updated = { ...entry.passData, ...req.body };
    storage.savePass(passTypeIdentifier, serialNumber, updated);

    _notifyDevices(passTypeIdentifier, serialNumber).catch((e) =>
      console.error("[push] notification error:", e.message)
    );

    res.json({ message: "Pass updated", serialNumber });
  } catch (err) {
    next(err);
  }
});

async function _notifyDevices(passTypeIdentifier, serialNumber) {
  const pushTokens = storage.getDevicesForPass(passTypeIdentifier, serialNumber);
  if (pushTokens.length === 0) return;

  // Wire up APNs here using the `apn` npm package and your APNs key.
  // See: https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
  console.info(
    `[push] Notify ${pushTokens.length} device(s) for ${passTypeIdentifier}/${serialNumber}`
  );
}

module.exports = router;
