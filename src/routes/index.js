"use strict";

const express = require("express");
const router = express.Router();

router.use("/api/passes", require("./passes"));
router.use("/v1", require("./appleWallet"));

router.get("/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

module.exports = router;
