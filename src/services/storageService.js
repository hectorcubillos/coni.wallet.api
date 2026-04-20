"use strict";

/**
 * In-memory storage for the Apple Wallet Web Service protocol.
 * Replace with a persistent store (Redis, PostgreSQL, etc.) for production.
 */

// Map<passTypeIdentifier, Map<serialNumber, { passData, updatedAt }>>
const passes = new Map();

// Map<deviceLibraryIdentifier, Set<passTypeIdentifier:serialNumber>>
const deviceRegistrations = new Map();

// Map<passTypeIdentifier:serialNumber, Set<deviceLibraryIdentifier>>
const passDevices = new Map();

const storage = {
  // --- Passes ---

  savePass(passTypeIdentifier, serialNumber, passData) {
    if (!passes.has(passTypeIdentifier)) {
      passes.set(passTypeIdentifier, new Map());
    }
    passes.get(passTypeIdentifier).set(serialNumber, {
      passData,
      updatedAt: new Date().toISOString(),
    });
  },

  getPass(passTypeIdentifier, serialNumber) {
    return passes.get(passTypeIdentifier)?.get(serialNumber) || null;
  },

  touchPass(passTypeIdentifier, serialNumber) {
    const entry = storage.getPass(passTypeIdentifier, serialNumber);
    if (entry) entry.updatedAt = new Date().toISOString();
  },

  // --- Device registrations ---

  registerDevice(deviceLibraryIdentifier, passTypeIdentifier, serialNumber, pushToken) {
    // Device → passes index
    if (!deviceRegistrations.has(deviceLibraryIdentifier)) {
      deviceRegistrations.set(deviceLibraryIdentifier, new Map());
    }
    deviceRegistrations
      .get(deviceLibraryIdentifier)
      .set(`${passTypeIdentifier}:${serialNumber}`, { pushToken, registeredAt: new Date().toISOString() });

    // Pass → devices index
    const passKey = `${passTypeIdentifier}:${serialNumber}`;
    if (!passDevices.has(passKey)) {
      passDevices.set(passKey, new Set());
    }
    passDevices.get(passKey).add(deviceLibraryIdentifier);
  },

  unregisterDevice(deviceLibraryIdentifier, passTypeIdentifier, serialNumber) {
    const passKey = `${passTypeIdentifier}:${serialNumber}`;

    deviceRegistrations.get(deviceLibraryIdentifier)?.delete(passKey);
    passDevices.get(passKey)?.delete(deviceLibraryIdentifier);
  },

  isDeviceRegistered(deviceLibraryIdentifier, passTypeIdentifier, serialNumber) {
    return (
      deviceRegistrations
        .get(deviceLibraryIdentifier)
        ?.has(`${passTypeIdentifier}:${serialNumber}`) || false
    );
  },

  // Returns serial numbers updated after `passesUpdatedSince` for a device
  getUpdatedSerialNumbers(deviceLibraryIdentifier, passTypeIdentifier, passesUpdatedSince) {
    const registrations = deviceRegistrations.get(deviceLibraryIdentifier);
    if (!registrations) return { serialNumbers: [], lastUpdated: null };

    const cutoff = passesUpdatedSince ? new Date(passesUpdatedSince) : null;
    const serialNumbers = [];
    let latestUpdate = null;

    for (const [key] of registrations) {
      const [ptid, serial] = key.split(":");
      if (ptid !== passTypeIdentifier) continue;

      const entry = storage.getPass(passTypeIdentifier, serial);
      if (!entry) continue;

      const updatedAt = new Date(entry.updatedAt);
      if (!cutoff || updatedAt > cutoff) {
        serialNumbers.push(serial);
      }
      if (!latestUpdate || updatedAt > latestUpdate) {
        latestUpdate = updatedAt;
      }
    }

    return {
      serialNumbers,
      lastUpdated: latestUpdate ? latestUpdate.toISOString() : null,
    };
  },

  // Returns device push tokens registered for a pass
  getDevicesForPass(passTypeIdentifier, serialNumber) {
    const passKey = `${passTypeIdentifier}:${serialNumber}`;
    const deviceIds = passDevices.get(passKey) || new Set();
    const tokens = [];

    for (const deviceId of deviceIds) {
      const reg = deviceRegistrations.get(deviceId)?.get(passKey);
      if (reg?.pushToken) tokens.push(reg.pushToken);
    }

    return tokens;
  },
};

module.exports = storage;
