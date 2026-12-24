const core = require("./core");
const commerce = require("./commerce");
const operations = require("./operations");
const otp = require("./otp");
const cms = require("./cms");
const business = require("./business");
const invoice = require("./invoice");
const integration = require("./integration");
const shadowfax = require("./shadowfax");
const push = require("./push");
const customerPush = require("./customerPush");
const notificationAction = require("./notificationAction");
const donation = require("./donation");
const finance = require("./finance");

module.exports = {
  ...core,
  ...commerce,
  ...operations,
  ...otp,
  ...cms,
  ...business,
  ...invoice,
  ...integration,
  ...shadowfax,
  ...push,
  ...customerPush,
  ...notificationAction,
  ...donation,
  ...finance,
};
