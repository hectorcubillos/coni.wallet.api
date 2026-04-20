"use strict";

require("dotenv").config();

const config = {
  port: parseInt(process.env.PORT || "3000", 10),
  nodeEnv: process.env.NODE_ENV || "development",

  apiKey: process.env.API_KEY || "",

  apple: {
    teamIdentifier: process.env.APPLE_TEAM_IDENTIFIER || "",
    passTypeIdentifier: process.env.APPLE_PASS_TYPE_IDENTIFIER || "",
    webServiceUrl: process.env.WEB_SERVICE_URL || "",
  },

  certificates: {
    wwdrPath: process.env.APPLE_WWDR_CERT_PATH || "./certificates/wwdr.pem",
    signerCertPath: process.env.APPLE_SIGNER_CERT_PATH || "./certificates/signerCert.pem",
    signerKeyPath: process.env.APPLE_SIGNER_KEY_PATH || "./certificates/signerKey.pem",
    signerKeyPassphrase: process.env.APPLE_SIGNER_KEY_PASSPHRASE || "",
  },
};

function validate() {
  const missing = [];

  if (!config.apple.teamIdentifier) missing.push("APPLE_TEAM_IDENTIFIER");
  if (!config.apple.passTypeIdentifier) missing.push("APPLE_PASS_TYPE_IDENTIFIER");

  if (missing.length > 0) {
    console.warn(`[config] Missing env vars: ${missing.join(", ")}. Pass generation may fail.`);
  }
}

validate();

module.exports = config;
