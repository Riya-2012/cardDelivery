import {
    createSale,
    getAllSales,
    getSale,
    updateSale,
    deleteSale,
    repeatSale,
    commentOnSale
} from "../controllers/orderController.js";
import { isAuth } from "../middlewares/isAuth.js";
import { allowRoles } from "../middlewares/allowRoles.js";

export default async function salesRoute(fastify) {
    fastify.get("/", { preHandler: [isAuth] }, getAllSales);

    // both sale and customer can create orders (ownership will be enforced)
    fastify.post("/", { preHandler: [isAuth, allowRoles("sale", "customer", "admin", "account")] }, createSale);
    fastify.get("/:id", { preHandler: [isAuth] }, getSale);

    // allow owner (sale/customer) or admin to update
    fastify.put("/:id", { preHandler: [isAuth, allowRoles("admin", "sale", "customer", "account")] }, updateSale);
    fastify.post("/:id/repeat", { preHandler: [isAuth, allowRoles("admin", "sale", "customer")] }, repeatSale);

    // Add comment from Not Approve modal (accepts multipart/form-data)
    fastify.post("/:id/comment", { preHandler: [isAuth, allowRoles("admin", "sale", "customer")] }, commentOnSale);
    fastify.delete("/:id", { preHandler: [isAuth, allowRoles("admin")] }, deleteSale);
}
