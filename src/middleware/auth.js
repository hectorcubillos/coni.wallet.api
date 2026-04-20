"use strict";

const config = require("../config");

/** API key authentication for internal endpoints (pass generation). */
function requireApiKey(req, res, next) {
  if (!config.apiKey) return next(); // no key configured → open in dev

  const provided =
    req.headers["x-api-key"] ||
    (req.headers["authorization"] || "").replace(/^Bearer\s+/i, "");

  if (provided !== config.apiKey) {
    return res.status(401).json({ error: "Invalid or missing API key" });
  }

  next();
}

/**
 * Apple Wallet Web Service authentication.
 * The pass must have an authenticationToken and the device sends:
 *   Authorization: ApplePass <authenticationToken>
 */
function requireApplePassAuth(req, res, next) {
  const header = req.headers["authorization"] || "";
  const token = header.replace(/^ApplePass\s+/i, "").trim();

  if (!token) {
    return res.status(401).json({ error: "Missing ApplePass authorization" });
  }

  // Validate the token against the stored pass record
  const storage = require("../services/storageService");
  const { passTypeIdentifier, serialNumber } = req.params;
  const entry = storage.getPass(passTypeIdentifier, serialNumber);

  if (!entry || entry.passData.authenticationToken !== token) {
    return res.status(401).json({ error: "Invalid authentication token" });
  }

  next();
}

module.exports = { requireApiKey, requireApplePassAuth };
