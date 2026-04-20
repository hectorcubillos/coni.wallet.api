"use strict";

/**
 * Apple Wallet Web Service Protocol endpoints (all under /v1/).
 * Reference: https://developer.apple.com/documentation/walletpasses/adding_a_web_service_to_update_passes
 *
 * These routes are invoked automatically by the iOS Wallet app — not by your own clients.
 * The pass must include both `webServiceURL` and `authenticationToken` in its pass.json.
 */

const express = require("express");
const router = express.Router();
const passService = require("../services/passService");
const storage = require("../services/storageService");

function applePassAuth(req, res, next) {
  const { passTypeIdentifier, serialNumber } = req.params;
  const token = (req.headers["authorization"] || "").replace(/^ApplePass\s+/i, "").trim();
  const entry = storage.getPass(passTypeIdentifier, serialNumber);

  if (!entry || entry.passData.authenticationToken !== token) {
    return res.status(401).send();
  }
  req.passEntry = entry;
  next();
}

// ─── Pass fetch ─────────────────────────────────────────────────────────────

/**
 * GET /v1/passes/:passTypeIdentifier/:serialNumber
 * Apple Wallet fetches the latest version of a pass.
 * Headers: Authorization: ApplePass <authenticationToken>
 */
router.get("/passes/:passTypeIdentifier/:serialNumber", applePassAuth, async (req, res, next) => {
  try {
    const { passTypeIdentifier, serialNumber } = req.params;
    const entry = req.passEntry;

    const ifModifiedSince = req.headers["if-modified-since"];
    if (ifModifiedSince && new Date(entry.updatedAt) <= new Date(ifModifiedSince)) {
      return res.status(304).send();
    }

    const { buffer } = await passService.generate(entry.passData.type, entry.passData, {});

    res
      .set("Content-Type", "application/vnd.apple.pkpass")
      .set("Last-Modified", new Date(entry.updatedAt).toUTCString())
      .send(buffer);
  } catch (err) {
    next(err);
  }
});

// ─── Device registration ─────────────────────────────────────────────────────

/**
 * POST /v1/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier/:serialNumber
 * Apple Wallet registers a device to receive push notifications for this pass.
 * Body: { "pushToken": "<APNs device push token>" }
 */
router.post(
  "/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier/:serialNumber",
  applePassAuth,
  (req, res) => {
    const { deviceLibraryIdentifier, passTypeIdentifier, serialNumber } = req.params;
    const { pushToken } = req.body;

    if (!pushToken) return res.status(400).send();

    const alreadyRegistered = storage.isDeviceRegistered(
      deviceLibraryIdentifier,
      passTypeIdentifier,
      serialNumber
    );

    storage.registerDevice(deviceLibraryIdentifier, passTypeIdentifier, serialNumber, pushToken);

    res.status(alreadyRegistered ? 200 : 201).send();
  }
);

/**
 * DELETE /v1/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier/:serialNumber
 * Apple Wallet unregisters a device (pass removed from wallet).
 */
router.delete(
  "/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier/:serialNumber",
  applePassAuth,
  (req, res) => {
    const { deviceLibraryIdentifier, passTypeIdentifier, serialNumber } = req.params;

    storage.unregisterDevice(deviceLibraryIdentifier, passTypeIdentifier, serialNumber);
    res.status(200).send();
  }
);

/**
 * GET /v1/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier
 * Apple Wallet queries which serial numbers have been updated since the last check.
 * Query: ?passesUpdatedSince=<ISO8601>
 * Response: { "serialNumbers": [...], "lastUpdated": "<ISO8601>" }
 */
router.get(
  "/devices/:deviceLibraryIdentifier/registrations/:passTypeIdentifier",
  (req, res) => {
    const { deviceLibraryIdentifier, passTypeIdentifier } = req.params;
    const { passesUpdatedSince } = req.query;

    const { serialNumbers, lastUpdated } = storage.getUpdatedSerialNumbers(
      deviceLibraryIdentifier,
      passTypeIdentifier,
      passesUpdatedSince || null
    );

    if (serialNumbers.length === 0) return res.status(204).send();

    res.json({ serialNumbers, lastUpdated });
  }
);

/**
 * POST /v1/log
 * Apple Wallet sends error logs here.
 */
router.post("/log", (req, res) => {
  const { logs } = req.body || {};
  if (Array.isArray(logs)) {
    logs.forEach((msg) => console.warn("[apple-wallet]", msg));
  }
  res.status(200).send();
});

module.exports = router;
