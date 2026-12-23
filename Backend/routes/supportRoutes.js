const express = require("express");
const { authMiddleware, authorize } = require("../middleware/authMiddleware");
const {
  createTicket,
  getMyTickets,
  getTicketById,
  replyToTicket,
  adminListTickets,
  adminUpdateTicket,
} = require("../controllers/supportController");

const router = express.Router();

router.use(authMiddleware);

router.post("/tickets", createTicket);
router.get("/tickets/my", getMyTickets);
router.get(
  "/admin/tickets",
  authorize("support_staff", "admin", "super_admin"),
  adminListTickets
);
router.patch(
  "/admin/tickets/:id",
  authorize("support_staff", "admin", "super_admin"),
  adminUpdateTicket
);
router.get("/tickets/:id", getTicketById);
router.post("/tickets/:id/reply", replyToTicket);

module.exports = router;
