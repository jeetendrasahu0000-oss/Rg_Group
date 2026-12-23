const crypto = require("crypto");
const { SupportTicket, Notification } = require("../models/mongo");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const { getIO } = require("../sockets");

const generateTicketNumber = () => {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(
    d.getDate()
  ).padStart(2, "0")}`;
  return `RGT-${ymd}-${crypto.randomInt(1000, 9999)}`;
};

const createTicket = async (req, res, next) => {
  try {
    const { subject, description, category = "GENERAL", orderId = null, priority = "MEDIUM" } =
      req.body || {};
    if (!subject || !description) {
      return sendError(res, "Subject and description are required.", 400);
    }

    const ticket = await SupportTicket.create({
      ticketNumber: generateTicketNumber(),
      userId: req.user.id,
      orderId: orderId || null,
      category,
      subject: String(subject).trim().slice(0, 120),
      description: String(description).trim().slice(0, 2000),
      priority,
      status: "OPEN",
      messages: [
        {
          senderId: req.user.id,
          senderRole: req.user.role,
          text: String(description).trim().slice(0, 2000),
        },
      ],
    });

    const io = getIO();
    if (io) {
      io.to("admins").emit("admin:alert", {
        type: "SUPPORT_TICKET",
        title: `New Ticket #${ticket.ticketNumber}`,
        body: ticket.subject,
        createdAt: new Date().toISOString(),
      });
    }

    return sendSuccess(res, { ticket }, "Support ticket created.", 201);
  } catch (err) {
    next(err);
  }
};

const getMyTickets = async (req, res, next) => {
  try {
    const tickets = await SupportTicket.find({ userId: req.user.id })
      .sort({ updatedAt: -1 })
      .limit(30)
      .lean();
    return sendSuccess(res, { tickets });
  } catch (err) {
    next(err);
  }
};

const getTicketById = async (req, res, next) => {
  try {
    const ticket = await SupportTicket.findById(req.params.id)
      .populate("userId", "name mobile email")
      .populate("orderId", "orderNumber status")
      .lean();
    if (!ticket) return sendError(res, "Ticket not found.", 404);

    const isOwner = String(ticket.userId?._id || ticket.userId) === String(req.user.id);
    const isStaff = ["support_staff", "admin", "super_admin"].includes(req.user.role);
    if (!isOwner && !isStaff) {
      return sendError(res, "Access denied to this support ticket.", 403);
    }

    // Hide internal notes from customers
    const safeTicket = isStaff ? ticket : { ...ticket, internalNotes: [] };
    return sendSuccess(res, { ticket: safeTicket });
  } catch (err) {
    next(err);
  }
};

const replyToTicket = async (req, res, next) => {
  try {
    const text = String(req.body?.text || "").trim();
    if (!text) return sendError(res, "Reply text is required.", 400);

    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return sendError(res, "Ticket not found.", 404);

    const isOwner = String(ticket.userId) === String(req.user.id);
    const isStaff = ["support_staff", "admin", "super_admin"].includes(req.user.role);
    if (!isOwner && !isStaff) {
      return sendError(res, "Access denied to reply on this ticket.", 403);
    }

    ticket.messages.push({
      senderId: req.user.id,
      senderRole: req.user.role,
      text: text.slice(0, 2000),
    });

    if (isStaff && ticket.status === "OPEN") {
      ticket.status = "IN_PROGRESS";
    }
    await ticket.save();

    if (isStaff) {
      const notif = await Notification.create({
        userId: ticket.userId,
        type: "SUPPORT_REPLY",
        title: `Support Reply #${ticket.ticketNumber}`,
        body: text.slice(0, 120),
      });
      const io = getIO();
      if (io) io.to(`user:${String(ticket.userId)}`).emit("notification:new", notif);
    }

    return sendSuccess(res, { ticket }, "Reply sent.");
  } catch (err) {
    next(err);
  }
};

const adminListTickets = async (req, res, next) => {
  try {
    const { status, priority, category } = req.query;
    const filter = {};
    if (status && status !== "all") filter.status = status;
    if (priority && priority !== "all") filter.priority = priority;
    if (category && category !== "all") filter.category = category;

    const tickets = await SupportTicket.find(filter)
      .populate("userId", "name mobile email")
      .populate("orderId", "orderNumber status")
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();
    return sendSuccess(res, { tickets });
  } catch (err) {
    next(err);
  }
};

const adminUpdateTicket = async (req, res, next) => {
  try {
    const { status, priority, assignedTo, internalNote } = req.body || {};
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return sendError(res, "Ticket not found.", 404);

    if (status) {
      ticket.status = status;
      if (status === "RESOLVED" || status === "CLOSED") {
        ticket.resolvedAt = new Date();
      }
    }
    if (priority) ticket.priority = priority;
    if (assignedTo !== undefined) ticket.assignedTo = assignedTo || null;
    if (internalNote && String(internalNote).trim()) {
      ticket.internalNotes.push({
        text: String(internalNote).trim().slice(0, 1000),
        authorId: req.user.id,
      });
    }
    await ticket.save();

    if (status) {
      const notif = await Notification.create({
        userId: ticket.userId,
        type: "SUPPORT_STATUS",
        title: `Ticket #${ticket.ticketNumber}`,
        body: `Status updated to ${status.replace(/_/g, " ")}`,
      });
      const io = getIO();
      if (io) io.to(`user:${String(ticket.userId)}`).emit("notification:new", notif);
    }

    return sendSuccess(res, { ticket }, "Ticket updated.");
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createTicket,
  getMyTickets,
  getTicketById,
  replyToTicket,
  adminListTickets,
  adminUpdateTicket,
};
