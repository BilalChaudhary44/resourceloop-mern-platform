const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const {
  getResources,
  getMyResources,
  getResourceById,
  createResource,
  updateResource,
  deleteResource
} = require("../controllers/resourceController");

router.get("/", getResources);
router.get("/mine", protect, getMyResources);
router.get("/:id", getResourceById);
router.post("/", protect, createResource);
router.put("/:id", protect, updateResource);
router.delete("/:id", protect, deleteResource);

module.exports = router;
