const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/auth");
const {
  createRequest,
  getIncomingRequests,
  getOutgoingRequests,
  getMyBorrowings,
  getCompletedBorrowings,
  acceptRequest,
  rejectRequest,
  confirmReceived,
  requestReturn,
  confirmReturn
} = require("../controllers/borrowRequestController");

router.use(protect);

router.post("/", createRequest);
router.get("/incoming", getIncomingRequests);
router.get("/outgoing", getOutgoingRequests);
router.get("/borrowings", getMyBorrowings);
router.get("/completed", getCompletedBorrowings);
router.patch("/:id/accept", acceptRequest);
router.patch("/:id/reject", rejectRequest);
router.patch("/:id/confirm-received", confirmReceived);
router.patch("/:id/request-return", requestReturn);
router.patch("/:id/confirm-return", confirmReturn);

module.exports = router;
