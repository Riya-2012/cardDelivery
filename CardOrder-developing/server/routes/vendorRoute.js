import {
    registerVendor,
    getVendors,
    getVendor,
    getVendorPricing,
    addPricing,
    updatePricing,
    deletePricing,
} from "../controllers/vendorController.js";

import { isAuth } from "../middlewares/isAuth.js";
import { allowRoles } from "../middlewares/allowRoles.js";

async function vendorRoute(fastify) {
    // 🔐 ADMIN ONLY - register vendor
    fastify.post("/vendor", { preHandler: [isAuth, allowRoles("admin")] }, registerVendor);

    // 🔐 ADMIN ONLY - list/search vendors
    fastify.get("/vendors", { preHandler: [isAuth, allowRoles("admin")] }, getVendors);

    // 🔐 ADMIN ONLY - get pricing for a vendor
    fastify.get("/vendor/:id/pricing", { preHandler: [isAuth, allowRoles("admin")] }, getVendorPricing);

    // 🔐 ADMIN ONLY - get single vendor
    fastify.get("/vendor/:id", { preHandler: [isAuth, allowRoles("admin")] }, getVendor);

    // 🔐 ADMIN ONLY - add pricing for vendor
    fastify.post("/vendor/:id/pricing", { preHandler: [isAuth, allowRoles("admin")] }, addPricing);

    // 🔐 ADMIN ONLY - update pricing
    fastify.put("/pricing/:pricingId", { preHandler: [isAuth, allowRoles("admin")] }, updatePricing);

    // 🔐 ADMIN ONLY - delete pricing
    fastify.delete("/pricing/:pricingId", { preHandler: [isAuth, allowRoles("admin")] }, deletePricing);
}

export default vendorRoute;