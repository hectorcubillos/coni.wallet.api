"use strict";

const { PKPass } = require("passkit-generator");
const fs = require("fs");
const fsp = require("fs").promises;
const path = require("path");
const { v4: uuidv4 } = require("uuid");
const config = require("../config");

const TEMPLATES_DIR = path.resolve(__dirname, "../../templates");

// Minimal 1×1 white PNG used as placeholder when no icon is provided
const PLACEHOLDER_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADklEQVQI12P4z8BQDwADhQGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const PASS_TYPES = ["generic", "eventTicket", "boardingPass", "coupon", "storeCard"];

class PassService {
  constructor() {
    this._certCache = null;
  }

  _loadCertificates() {
    if (this._certCache) return this._certCache;

    try {
      this._certCache = {
        wwdr: fs.readFileSync(path.resolve(config.certificates.wwdrPath)),
        signerCert: fs.readFileSync(path.resolve(config.certificates.signerCertPath)),
        signerKey: fs.readFileSync(path.resolve(config.certificates.signerKeyPath)),
        signerKeyPassphrase: config.certificates.signerKeyPassphrase || undefined,
      };
      return this._certCache;
    } catch (err) {
      throw Object.assign(
        new Error(`Failed to load Apple certificates: ${err.message}. See certificates/README.md.`),
        { code: "CERT_LOAD_ERROR", status: 500 }
      );
    }
  }

  async _buildModel(type, customImages = {}) {
    const templateDir = path.join(TEMPLATES_DIR, `${type}.pass`);

    try {
      await fsp.access(templateDir);
    } catch {
      throw Object.assign(
        new Error(`Unknown pass type: '${type}'. Valid types: ${PASS_TYPES.join(", ")}`),
        { code: "INVALID_PASS_TYPE", status: 400 }
      );
    }

    const entries = await fsp.readdir(templateDir);
    const model = {};

    for (const entry of entries) {
      const fullPath = path.join(templateDir, entry);
      const stat = await fsp.stat(fullPath);
      if (stat.isFile()) {
        model[entry] = await fsp.readFile(fullPath);
      }
    }

    // Ensure icon.png is always present (required by Apple)
    if (!model["icon.png"] && !customImages["icon.png"]) {
      model["icon.png"] = PLACEHOLDER_PNG;
      model["icon@2x.png"] = PLACEHOLDER_PNG;
      model["icon@3x.png"] = PLACEHOLDER_PNG;
    }

    // Merge custom images (base64 decoded from request body)
    for (const [name, data] of Object.entries(customImages)) {
      model[name] = Buffer.isBuffer(data) ? data : Buffer.from(data, "base64");
    }

    return model;
  }

  async generate(type, passData, customImages = {}) {
    const serialNumber = passData.serialNumber || uuidv4();

    const teamIdentifier =
      passData.teamIdentifier || config.apple.teamIdentifier;
    const passTypeIdentifier =
      passData.passTypeIdentifier || config.apple.passTypeIdentifier;

    if (!teamIdentifier || !passTypeIdentifier) {
      throw Object.assign(
        new Error(
          "teamIdentifier and passTypeIdentifier are required (set via env vars or request body)"
        ),
        { code: "MISSING_IDENTIFIERS", status: 400 }
      );
    }

    const model = await this._buildModel(type, customImages);
    const certificates = this._loadCertificates();

    // Build overrides: merge template pass.json values with request body values
    const { teamIdentifier: _t, passTypeIdentifier: _p, type: _type, serialNumber: _s, ...rest } =
      passData;

    const overrides = {
      serialNumber,
      teamIdentifier,
      passTypeIdentifier,
      ...rest,
    };

    // Inject webServiceURL if configured and an authenticationToken is provided
    if (config.apple.webServiceUrl && overrides.authenticationToken) {
      overrides.webServiceURL = config.apple.webServiceUrl;
    }

    const pass = await PKPass.from({ model, certificates }, overrides);

    return { buffer: pass.getAsBuffer(), serialNumber };
  }
}

module.exports = new PassService();
